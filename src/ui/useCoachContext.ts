import { useEffect, useMemo, useState } from 'react';
import { buildChessContext, loadEco } from '@/coach';
import type { ChessContext } from '@/coach/types';
import type { EcoMap } from '@/coach/openings/detectOpening';
import { useReview } from '@/store/reviewStore';

/** The grounded ChessContext for the review's current ply (opening filled in once
 *  the ECO database lazy-loads). Null until a review result exists. */
export function useCoachContext(): ChessContext | null {
  const result = useReview((s) => s.result);
  const ply = useReview((s) => s.ply);
  const humanColor = useReview((s) => s.humanColor);
  const [eco, setEco] = useState<EcoMap | null>(null);

  useEffect(() => {
    let live = true;
    loadEco()
      .then((m) => live && setEco(m))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  return useMemo(
    () => (result ? buildChessContext(result, ply, { humanColor, eco }) : null),
    [result, ply, humanColor, eco],
  );
}
