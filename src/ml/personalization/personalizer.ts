import type * as tfTypes from '@tensorflow/tfjs';
import { encodeBoard, encodeMove } from '../encoding';
import type { MoveStat } from '../mcts/types';
import type { PersonalizationHooks } from '../mcts/personalized';
import {
  createPlayerModel,
  deserializePlayerModel,
  predictPlayerPolicy,
  serializePlayerModel,
  trainPlayerModel,
  type PlayerModelConfig,
} from './playerModel';
import {
  BLUNDER_THRESHOLD,
  SIMILARITY_THRESHOLD,
  createEmbeddingModel,
  embedPosition,
  isBlunder,
  mostSimilar,
  moveValueLoss,
  positionHash,
} from './positionMemory';
import { PLAYER_MODEL_ID } from '@/persistence/repositories/playerModelRepository';
import { newId } from '@/persistence/device';
import type { PlayerModelRecord, PositionMemoryRecord } from '@/persistence/types';

/**
 * The personalization orchestrator — the glue the worker owns. It wires the
 * three pure pieces together:
 *   - {@link file://./playerModel.ts}     the per-user move model (opponent modeling)
 *   - {@link file://./positionMemory.ts}  recorded weaknesses (weakness bias)
 *   - {@link file://../mcts/personalized.ts}  applies both as an evaluator decorator
 *
 * After each game `learnFromGame` trains the player model on the human's moves
 * and records positions they blundered (via engine re-analysis). During the
 * bot's search `hooks()` produces the personalization callbacks — but only once
 * personalization is *active* (>= activationGames seen) and enabled in settings.
 *
 * Storage is injected as minimal interfaces so this stays decoupled from the
 * concrete repositories and is testable against the in-memory backend.
 */
type Tf = typeof tfTypes;

export interface PlayerModelStore {
  load(): Promise<PlayerModelRecord | null>;
  upsert(rec: PlayerModelRecord): Promise<void>;
}

export interface PositionMemoryStore {
  findByHash(hash: string): Promise<PositionMemoryRecord | null>;
  upsert(rec: PositionMemoryRecord): Promise<void>;
  list(filter?: (r: PositionMemoryRecord) => boolean): Promise<PositionMemoryRecord[]>;
  prune(max?: number): Promise<void>;
}

export interface PersonalizerStores {
  playerModel: PlayerModelStore;
  positionMemory: PositionMemoryStore;
}

export interface PersonalizerConfig {
  /** Games seen before personalization activates. */
  activationGames: number;
  /** Opponent-modeling blend weight, 0..1. */
  opponentWeight: number;
  /** Weakness-bias max value nudge. */
  weaknessWeight: number;
  /** Value-scale loss to count a move as a blunder. */
  blunderThreshold: number;
  /** Cosine similarity to count a position as resembling a weakness. */
  similarityThreshold: number;
  /** LRU cap on stored weaknesses. */
  maxMemories: number;
  /** Player model architecture (kept small). */
  playerConfig?: PlayerModelConfig;
}

export const DEFAULT_PERSONALIZER_CONFIG: PersonalizerConfig = {
  activationGames: 10,
  opponentWeight: 0.5,
  weaknessWeight: 0.3,
  blunderThreshold: BLUNDER_THRESHOLD,
  similarityThreshold: SIMILARITY_THRESHOLD,
  maxMemories: 1000,
};

/** One of the human's decisions: the position and the move they chose (UCI). */
export interface GameSample {
  fen: string;
  uciMove: string;
}

export interface LearnResult {
  trainedOn: number;
  loss: number;
  blundersRecorded: number;
  gamesSeen: number;
}

function parseUci(uci: string): { from: string; to: string; promotion?: string } {
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  };
}

export class Personalizer {
  private playerModel: tfTypes.LayersModel | null = null;
  private embedModel: tfTypes.LayersModel | null = null;
  private memories: PositionMemoryRecord[] = [];
  private gamesSeenCount = 0;
  readonly config: PersonalizerConfig;

  constructor(
    private readonly tf: Tf,
    private readonly mainModel: tfTypes.LayersModel,
    private readonly stores: PersonalizerStores,
    config: Partial<PersonalizerConfig> = {},
  ) {
    this.config = { ...DEFAULT_PERSONALIZER_CONFIG, ...config };
  }

  /** Load the player model + weaknesses from storage (or start fresh). */
  async init(): Promise<void> {
    this.embedModel = createEmbeddingModel(this.tf, this.mainModel);
    const rec = await this.stores.playerModel.load();
    if (rec) {
      this.playerModel = await deserializePlayerModel(this.tf, rec);
      this.gamesSeenCount = rec.gamesSeen;
    } else {
      this.playerModel = createPlayerModel(this.tf, this.config.playerConfig);
      this.gamesSeenCount = 0;
    }
    this.memories = await this.stores.positionMemory.list();
  }

  get gamesSeen(): number {
    return this.gamesSeenCount;
  }

  get weaknessCount(): number {
    return this.memories.length;
  }

  isActive(enabled: boolean): boolean {
    return enabled && this.gamesSeenCount >= this.config.activationGames;
  }

  /** Personalization callbacks for a search, or null if inactive/disabled. */
  hooks(botColor: 'w' | 'b', enabled: boolean): PersonalizationHooks | null {
    if (!this.isActive(enabled) || !this.playerModel || !this.embedModel) return null;
    const { tf } = this;
    const playerModel = this.playerModel;
    const embedModel = this.embedModel;
    const memories = this.memories;
    const simThreshold = this.config.similarityThreshold;

    return {
      botColor,
      opponentWeight: this.config.opponentWeight,
      weaknessWeight: this.config.weaknessWeight,
      predictOpponent: (fen) => {
        try {
          return predictPlayerPolicy(tf, playerModel, encodeBoard(fen));
        } catch {
          return null;
        }
      },
      weaknessResemblance: (fen) => {
        if (memories.length === 0) return 0;
        try {
          const emb = embedPosition(tf, embedModel, encodeBoard(fen));
          const hit = mostSimilar(emb, memories);
          return hit && hit.similarity >= simThreshold ? hit.similarity : 0;
        } catch {
          return 0;
        }
      },
    };
  }

  /**
   * Learn from one finished game: train the player model on the human's moves,
   * then re-analyze each position and record the blunders. `analyze` runs the
   * engine on a fen and returns its per-move stats (the worker supplies MCTS).
   */
  async learnFromGame(
    samples: GameSample[],
    gameId: string,
    analyze: (fen: string) => Promise<MoveStat[]>,
  ): Promise<LearnResult> {
    if (!this.playerModel || !this.embedModel) await this.init();
    const model = this.playerModel!;
    const embedModel = this.embedModel!;

    // 1. Train the player model on the human's (position -> move) pairs.
    const valid: { planes: Float32Array; index: number }[] = [];
    for (const s of samples) {
      try {
        valid.push({ planes: encodeBoard(s.fen), index: encodeMove(parseUci(s.uciMove)) });
      } catch {
        /* move not representable in the policy space — skip */
      }
    }
    let loss = 0;
    if (valid.length > 0) {
      const planeLen = valid[0]!.planes.length;
      const stack = new Float32Array(planeLen * valid.length);
      const labels = new Int32Array(valid.length);
      valid.forEach((v, i) => {
        stack.set(v.planes, i * planeLen);
        labels[i] = v.index;
      });
      loss = await trainPlayerModel(this.tf, model, stack, labels);
    }

    // 2. Detect & record blunders via engine re-analysis.
    let blunders = 0;
    for (const s of samples) {
      const stats = await analyze(s.fen);
      const vl = moveValueLoss(stats, s.uciMove);
      if (vl == null || !isBlunder(vl, this.config.blunderThreshold)) continue;
      const hash = positionHash(s.fen, s.uciMove);
      if (await this.stores.positionMemory.findByHash(hash)) continue; // dedup
      const best = stats.reduce((a, b) => (b.q > a.q ? b : a));
      await this.stores.positionMemory.upsert({
        id: newId(),
        updatedAt: 0,
        schemaVersion: 0,
        deviceId: '',
        fen: s.fen,
        embedding: embedPosition(this.tf, embedModel, encodeBoard(s.fen)),
        yourMove: s.uciMove,
        betterMove: best.move,
        valueLoss: vl,
        gameId,
        hash,
      });
      blunders++;
    }
    await this.stores.positionMemory.prune(this.config.maxMemories);
    this.memories = await this.stores.positionMemory.list();

    // 3. Persist the updated player model.
    this.gamesSeenCount += 1;
    const serialized = await serializePlayerModel(this.tf, model);
    await this.stores.playerModel.upsert({
      id: PLAYER_MODEL_ID,
      updatedAt: 0,
      schemaVersion: 0,
      deviceId: '',
      topology: serialized.topology,
      weightSpecs: serialized.weightSpecs,
      weightDataBase64: serialized.weightDataBase64,
      gamesSeen: this.gamesSeenCount,
      lastLoss: loss,
    });

    return {
      trainedOn: valid.length,
      loss,
      blundersRecorded: blunders,
      gamesSeen: this.gamesSeenCount,
    };
  }
}
