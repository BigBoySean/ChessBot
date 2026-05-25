import { beforeEach, describe, expect, it } from 'vitest';
import { useReview } from './reviewStore';
import type { MoveAnnotation, MoveClassification } from '@/analysis';

function makeMove(ply: number, classification: MoveClassification): MoveAnnotation {
  return {
    ply,
    color: ply % 2 === 0 ? 'w' : 'b',
    san: 'x',
    uci: 'e2e4',
    classification,
    cpLoss: 0,
    evalBefore: { cp: 0, mate: null },
    evalAfter: { cp: 0, mate: null },
    bestMove: 'e2e4',
    bestSan: 'e4',
    bestLine: [],
  };
}

// 4 moves (5 positions); move index 2 is a blunder.
const moves: MoveAnnotation[] = [
  makeMove(0, 'best'),
  makeMove(1, 'good'),
  makeMove(2, 'blunder'),
  makeMove(3, 'good'),
];

beforeEach(() => {
  useReview.setState({
    open: true,
    status: 'done',
    positions: ['p0', 'p1', 'p2', 'p3', 'p4'],
    lastMoves: [],
    moves,
    ply: 0,
    walk: 'idle',
    previewActive: false,
  });
});

const s = () => useReview.getState();

describe('walkthrough state machine', () => {
  it('beginWalkthrough starts playing from ply 0, and is idempotent against non-idle', () => {
    s().beginWalkthrough();
    expect(s().walk).toBe('playing');
    expect(s().ply).toBe(0);
    useReview.setState({ walk: 'paused', ply: 2 });
    s().beginWalkthrough(); // no-op when not idle
    expect(s().walk).toBe('paused');
    expect(s().ply).toBe(2);
  });

  it('advance auto-pauses on a blunder and finishes at the end', () => {
    s().beginWalkthrough();
    s().advance(true); // -> ply1 (good)
    expect(s().ply).toBe(1);
    expect(s().walk).toBe('playing');
    s().advance(true); // -> ply2 (good)
    expect(s().ply).toBe(2);
    expect(s().walk).toBe('playing');
    s().advance(true); // -> ply3, move index 2 = blunder -> pause
    expect(s().ply).toBe(3);
    expect(s().walk).toBe('paused');
    s().play(); // resume
    expect(s().walk).toBe('playing');
    s().advance(true); // -> ply4 (last) -> done
    expect(s().ply).toBe(4);
    expect(s().walk).toBe('done');
    s().advance(true); // past end stays done
    expect(s().ply).toBe(4);
    expect(s().walk).toBe('done');
  });

  it('plays straight through when pause-on-mistakes is off', () => {
    s().beginWalkthrough();
    for (let i = 0; i < 3; i++) s().advance(false);
    expect(s().ply).toBe(3);
    expect(s().walk).toBe('playing'); // did NOT pause on the blunder
    s().advance(false);
    expect(s().walk).toBe('done');
  });

  it('play() restarts from 0 when at the end', () => {
    useReview.setState({ ply: 4, walk: 'done' });
    s().play();
    expect(s().ply).toBe(0);
    expect(s().walk).toBe('playing');
  });

  it('togglePlay flips between playing and paused', () => {
    useReview.setState({ walk: 'playing', ply: 1 });
    s().togglePlay();
    expect(s().walk).toBe('paused');
    s().togglePlay();
    expect(s().walk).toBe('playing');
  });

  it('manual stepping pauses and clamps; stepForward off the preview enters paused', () => {
    useReview.setState({ walk: 'idle', previewActive: true, ply: 1 });
    s().stepForward(); // from idle -> manual paused
    expect(s().ply).toBe(2);
    expect(s().walk).toBe('paused');
    expect(s().previewActive).toBe(false);
    s().stepBack();
    expect(s().ply).toBe(1);
    expect(s().walk).toBe('paused');
    s().stepBack();
    s().stepBack();
    expect(s().ply).toBe(0); // clamped at 0
  });

  it('stepForward to the last ply marks done', () => {
    useReview.setState({ ply: 3, walk: 'playing' });
    s().stepForward();
    expect(s().ply).toBe(4);
    expect(s().walk).toBe('done');
  });

  it('jumpToMove pauses and cancels the preview', () => {
    useReview.setState({ walk: 'idle', previewActive: true });
    s().jumpToMove(3);
    expect(s().ply).toBe(3);
    expect(s().walk).toBe('paused');
    expect(s().previewActive).toBe(false);
  });

  it('restart and toEnd', () => {
    useReview.setState({ ply: 2, walk: 'paused' });
    s().toEnd();
    expect(s().ply).toBe(4);
    expect(s().walk).toBe('done');
    s().restart();
    expect(s().ply).toBe(0);
    expect(s().walk).toBe('playing');
  });

  it('previewStep advances then ends the preview at the last position', () => {
    useReview.setState({ ply: 3, previewActive: true });
    s().previewStep();
    expect(s().ply).toBe(4);
    expect(s().previewActive).toBe(true);
    s().previewStep(); // at last -> stop preview
    expect(s().ply).toBe(4);
    expect(s().previewActive).toBe(false);
  });
});
