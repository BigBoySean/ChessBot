import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { PromotionDialog } from './PromotionDialog';
import { useBoard } from '@/store/boardStore';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';
import { PIECE_SETS, THEMES } from '@/themes';

const PROMO_FEN_W = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';

/** Relative luminance of a #rrggbb color, for asserting light vs dark glyphs. */
function luminance(hex: string): number {
  const m = hex.replace('#', '');
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The fill attribute of each rendered choice's first shape. */
function choiceFills(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('.promo-choice')).map((c) => {
    const shape = c.querySelector('svg [fill]');
    return shape?.getAttribute('fill') ?? '';
  });
}

beforeEach(() => {
  useBoard.getState().reset();
  useGame.getState().newGame();
  useSettings.setState({ themeId: THEMES[0]!.id, pieceSetId: PIECE_SETS[0]!.id });
});
afterEach(() => {
  cleanup();
  useBoard.getState().reset();
});

describe('PromotionDialog — rendering', () => {
  it('renders nothing when no promotion is pending', () => {
    const { container } = render(<PromotionDialog />);
    expect(container.querySelectorAll('.promo-choice')).toHaveLength(0);
  });

  it('renders four piece glyphs with real shapes and light fills for White', () => {
    useBoard.setState({ promotion: { from: 'a7', to: 'a8', color: 'w' } });
    const { container } = render(<PromotionDialog />);

    const choices = container.querySelectorAll('.promo-choice');
    expect(choices).toHaveLength(4);
    choices.forEach((c) => {
      const svg = c.querySelector('svg');
      expect(svg).not.toBeNull();
      // The glyph must contain actual drawable shapes, not be empty.
      expect(svg!.querySelectorAll('path, circle, rect, g').length).toBeGreaterThan(0);
    });

    const fills = choiceFills(container);
    expect(fills).toHaveLength(4);
    fills.forEach((f) => {
      expect(f).toMatch(/^#[0-9a-f]{6}$/i);
      expect(luminance(f)).toBeGreaterThan(0.6);
    });
  });

  it('renders dark glyphs when Black promotes', () => {
    useBoard.setState({ promotion: { from: 'a2', to: 'a1', color: 'b' } });
    const { container } = render(<PromotionDialog />);
    const fills = choiceFills(container);
    expect(fills).toHaveLength(4);
    fills.forEach((f) => {
      expect(f).toMatch(/^#[0-9a-f]{6}$/i);
      expect(luminance(f)).toBeLessThan(0.4);
    });
  });

  it('renders glyphs for every piece set', () => {
    for (const set of PIECE_SETS) {
      useSettings.setState({ pieceSetId: set.id });
      useBoard.setState({ promotion: { from: 'a7', to: 'a8', color: 'w' } });
      const { container, unmount } = render(<PromotionDialog />);
      const fills = choiceFills(container);
      expect(fills, set.name).toHaveLength(4);
      fills.forEach((f) => expect(f, set.name).toMatch(/^#[0-9a-f]{6}$/i));
      unmount();
    }
  });

  it('stacks inward from the back rank (8th and 1st)', () => {
    useBoard.setState({ promotion: { from: 'a7', to: 'a8', color: 'w' } });
    const r1 = render(<PromotionDialog />);
    expect(
      Array.from(r1.container.querySelectorAll<HTMLElement>('.promo-choice')).map(
        (c) => c.style.top,
      ),
    ).toEqual(['0%', '12.5%', '25%', '37.5%']);
    cleanup();

    useBoard.setState({ promotion: { from: 'a2', to: 'a1', color: 'b' } });
    const r2 = render(<PromotionDialog />);
    expect(
      Array.from(r2.container.querySelectorAll<HTMLElement>('.promo-choice')).map(
        (c) => c.style.top,
      ),
    ).toEqual(['87.5%', '75%', '62.5%', '50%']);
  });
});

describe('PromotionDialog — keyboard', () => {
  it('Enter confirms the queen by default', () => {
    useGame.getState().loadFen(PROMO_FEN_W);
    useBoard.setState({ promotion: { from: 'a7', to: 'a8', color: 'w' } });
    render(<PromotionDialog />);

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(useGame.getState().lastMove?.promotion).toBe('q');
    expect(useBoard.getState().promotion).toBeNull();
  });

  it('ArrowDown then Enter selects the knight', () => {
    useGame.getState().loadFen(PROMO_FEN_W);
    useBoard.setState({ promotion: { from: 'a7', to: 'a8', color: 'w' } });
    render(<PromotionDialog />);

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(useGame.getState().lastMove?.promotion).toBe('n');
  });

  it('Escape cancels without moving', () => {
    useGame.getState().loadFen(PROMO_FEN_W);
    useBoard.setState({ promotion: { from: 'a7', to: 'a8', color: 'w' } });
    render(<PromotionDialog />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useBoard.getState().promotion).toBeNull();
    expect(useGame.getState().lastMove).toBeNull();
  });
});
