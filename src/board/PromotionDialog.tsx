import { useCallback, useEffect, useRef, useState } from 'react';
import type { PieceKey } from '@/themes';
import { getPieceSet } from '@/themes';
import { squareToCoords } from '@/lib/squares';
import { useBoard } from '@/store/boardStore';
import { useGame } from '@/store/gameStore';
import { useSettings } from '@/store/settingsStore';

const CHOICES = ['q', 'n', 'r', 'b'] as const;
type Choice = (typeof CHOICES)[number];

const CHOICE_NAME: Record<Choice, string> = {
  q: 'Queen',
  n: 'Knight',
  r: 'Rook',
  b: 'Bishop',
};

/**
 * Promotion picker, anchored to the target file and stacked toward the center.
 * Supports pointer, hover, and keyboard (arrows to move, Enter/Space to confirm,
 * Escape to cancel). Works for either color on the 1st or 8th rank, both
 * orientations, and every theme / piece set.
 */
export function PromotionDialog() {
  const promotion = useBoard((s) => s.promotion);
  const setPromotion = useBoard((s) => s.setPromotion);
  const orientation = useGame((s) => s.orientation);
  const playMove = useGame((s) => s.playMove);
  const pieceSetId = useSettings((s) => s.pieceSetId);

  const [active, setActive] = useState(0);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Reset the highlight to the queen whenever a new promotion opens (adjust state
  // during render rather than in an effect).
  const promoKey = promotion ? `${promotion.from}${promotion.to}` : '';
  const [prevKey, setPrevKey] = useState(promoKey);
  if (promoKey !== prevKey) {
    setPrevKey(promoKey);
    setActive(0);
  }

  const cancel = useCallback(() => setPromotion(null), [setPromotion]);

  const choose = useCallback(
    (p: Choice) => {
      if (!promotion) return;
      playMove({ from: promotion.from, to: promotion.to, promotion: p });
      setPromotion(null);
    },
    [promotion, playMove, setPromotion],
  );

  // Keyboard navigation. Registered only while the picker is open.
  useEffect(() => {
    if (!promotion) return;
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowLeft':
          e.preventDefault();
          setActive((i) => (i + CHOICES.length - 1) % CHOICES.length);
          break;
        case 'ArrowDown':
        case 'ArrowRight':
          e.preventDefault();
          setActive((i) => (i + 1) % CHOICES.length);
          break;
        case 'Enter':
        case ' ':
          e.preventDefault();
          choose(CHOICES[active]!);
          break;
        case 'Escape':
          e.preventDefault();
          cancel();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [promotion, active, choose, cancel]);

  // Keep native focus on the highlighted choice for screen readers.
  useEffect(() => {
    if (promotion) btnRefs.current[active]?.focus();
  }, [active, promotion]);

  if (!promotion) return null;

  const pieceSet = getPieceSet(pieceSetId);
  const { col, row } = squareToCoords(promotion.to, orientation);

  return (
    <div
      className="promo-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Choose promotion piece"
      onPointerDown={cancel}
    >
      {CHOICES.map((p, i) => {
        // The target is always on a back rank (rendered row 0 or 7); stack inward.
        const r = row === 0 ? i : row - i;
        const key = `${promotion.color}${p}` as PieceKey;
        return (
          <button
            key={p}
            ref={(el) => {
              btnRefs.current[i] = el;
            }}
            type="button"
            className={`promo-choice${i === active ? ' promo-choice--active' : ''}`}
            style={{ left: `${col * 12.5}%`, top: `${r * 12.5}%` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              choose(p);
            }}
            onMouseEnter={() => setActive(i)}
            aria-label={`Promote to ${CHOICE_NAME[p]}`}
          >
            <svg
              viewBox={pieceSet.viewBox}
              width="100%"
              height="100%"
              dangerouslySetInnerHTML={{ __html: pieceSet.pieces[key] }}
            />
          </button>
        );
      })}
    </div>
  );
}
