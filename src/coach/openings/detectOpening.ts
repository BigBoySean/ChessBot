/**
 * Opening recognition against the bundled lichess ECO database (CC0, ~3700 lines;
 * `public/data/eco.json`, lazy-loaded only when the coach is used). Matches the
 * *longest* known prefix of the game's SAN move list.
 */
export interface Opening {
  eco: string;
  name: string;
  variation: string | null;
}

export type EcoMap = Record<string, Opening>;

/** Openings rarely run past ~30 plies; cap the prefix scan. */
const MAX_PLIES = 36;

/** Pure: longest-prefix match of `moves` (SAN) against a provided ECO map. */
export function detectOpeningWith(eco: EcoMap, moves: string[]): Opening | null {
  for (let n = Math.min(moves.length, MAX_PLIES); n >= 1; n--) {
    const hit = eco[moves.slice(0, n).join(' ')];
    if (hit) return hit;
  }
  return null;
}

let ecoPromise: Promise<EcoMap> | null = null;

/** Lazily fetch + cache the ECO map (browser). */
export function loadEco(): Promise<EcoMap> {
  if (!ecoPromise) {
    const url = new URL(`${import.meta.env.BASE_URL}data/eco.json`, self.location.href).href;
    ecoPromise = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`eco.json ${r.status}`);
      return r.json() as Promise<EcoMap>;
    });
  }
  return ecoPromise;
}

/** Detect the opening for a SAN move list (loads the ECO db on first use). */
export async function detectOpening(moves: string[]): Promise<Opening | null> {
  try {
    return detectOpeningWith(await loadEco(), moves);
  } catch {
    return null; // db unavailable — coach still works, just without opening names
  }
}
