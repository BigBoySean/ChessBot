import { useState } from 'react';
import { useGame } from '@/store/gameStore';
import { useBoard } from '@/store/boardStore';
import { useUi } from '@/store/uiStore';
import { copyText, downloadText } from '@/lib/clipboard';
import { Button } from './Button';
import { Icon } from './icons';
import { Modal } from './Modal';

export function ImportExportPanel() {
  const fen = useGame((s) => s.fen);
  const game = useGame((s) => s.game);
  const loadPgn = useGame((s) => s.loadPgn);
  const loadFen = useGame((s) => s.loadFen);
  const resetBoard = useBoard((s) => s.reset);
  const showToast = useUi((s) => s.showToast);

  const [pgnModal, setPgnModal] = useState(false);
  const [fenModal, setFenModal] = useState(false);
  const [pgnText, setPgnText] = useState('');
  const [fenText, setFenText] = useState('');
  const [error, setError] = useState('');

  const copyFen = async () => {
    showToast((await copyText(fen)) ? 'FEN copied' : 'Copy failed');
  };
  const copyPgn = async () => {
    showToast((await copyText(game.toPgn())) ? 'PGN copied' : 'Copy failed');
  };
  const dlPgn = () => downloadText('game.pgn', game.toPgn(), 'application/x-chess-pgn');

  const importPgn = () => {
    if (loadPgn(pgnText.trim())) {
      resetBoard();
      setPgnModal(false);
      setPgnText('');
      setError('');
      showToast('PGN loaded');
    } else {
      setError('Could not parse that PGN.');
    }
  };
  const applyFen = () => {
    if (loadFen(fenText.trim())) {
      resetBoard();
      setFenModal(false);
      setFenText('');
      setError('');
      showToast('Position loaded');
    } else {
      setError('That FEN is not valid.');
    }
  };

  return (
    <div className="panel">
      <div className="panel__title">Import / Export</div>
      <div className="btn-grid">
        <Button onClick={copyFen}>
          <Icon name="copy" /> Copy FEN
        </Button>
        <Button
          onClick={() => {
            setError('');
            setFenModal(true);
          }}
        >
          <Icon name="upload" /> Paste FEN
        </Button>
        <Button onClick={copyPgn}>
          <Icon name="copy" /> Copy PGN
        </Button>
        <Button
          onClick={() => {
            setError('');
            setPgnModal(true);
          }}
        >
          <Icon name="upload" /> Import PGN
        </Button>
      </div>
      <div style={{ marginTop: 8 }}>
        <Button onClick={dlPgn} style={{ width: '100%' }}>
          <Icon name="download" /> Download PGN
        </Button>
      </div>

      {fenModal && (
        <Modal title="Load position from FEN" onClose={() => setFenModal(false)}>
          <textarea
            className="input"
            value={fenText}
            placeholder="Paste a FEN string…"
            onChange={(e) => setFenText(e.target.value)}
            autoFocus
          />
          {error && <div className="error-text">{error}</div>}
          <div className="modal__row">
            <Button variant="ghost" onClick={() => setFenModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={applyFen}>
              Load
            </Button>
          </div>
        </Modal>
      )}

      {pgnModal && (
        <Modal title="Import game from PGN" onClose={() => setPgnModal(false)}>
          <textarea
            className="input"
            value={pgnText}
            placeholder="Paste PGN movetext…"
            onChange={(e) => setPgnText(e.target.value)}
            autoFocus
          />
          {error && <div className="error-text">{error}</div>}
          <div className="modal__row">
            <Button variant="ghost" onClick={() => setPgnModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={importPgn}>
              Import
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
