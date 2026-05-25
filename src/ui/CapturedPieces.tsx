import { getPieceSet } from '@/themes';
import type { PieceKey } from '@/themes';
import type { Color, PieceSymbol } from '@/game/types';
import { useSettings } from '@/store/settingsStore';

interface Props {
  /** Captured piece types, sorted ascending by value. */
  pieces: PieceSymbol[];
  /** The color to render the glyphs in. */
  color: Color;
  /** Material advantage to display (only shown when > 0). */
  advantage: number;
}

export function CapturedPieces({ pieces, color, advantage }: Props) {
  const pieceSetId = useSettings((s) => s.pieceSetId);
  const set = getPieceSet(pieceSetId);

  return (
    <div className="captured">
      {pieces.map((t, i) => {
        const groupStart = i === 0 || pieces[i - 1] !== t;
        const key = `${color}${t}` as PieceKey;
        return (
          <svg
            key={`${t}-${i}`}
            className={groupStart ? 'cg-start' : ''}
            viewBox={set.viewBox}
            dangerouslySetInnerHTML={{ __html: set.pieces[key] }}
          />
        );
      })}
      {advantage > 0 && <span className="advantage">+{advantage}</span>}
    </div>
  );
}
