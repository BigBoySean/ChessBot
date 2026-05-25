import { memo } from 'react';
import type { CSSProperties } from 'react';

interface PieceProps {
  glyph: string;
  viewBox: string;
  style: CSSProperties;
  dragging?: boolean;
}

/** A single rendered piece. Glyph markup is trusted (authored in-repo). */
export const Piece = memo(function Piece({ glyph, viewBox, style, dragging }: PieceProps) {
  return (
    <div className={`piece${dragging ? ' piece--dragging' : ''}`} style={style}>
      <svg
        viewBox={viewBox}
        width="100%"
        height="100%"
        dangerouslySetInnerHTML={{ __html: glyph }}
      />
    </div>
  );
});
