import { useEffect, useRef, type ChangeEvent } from 'react';
import { repositories } from '@/persistence';
import { exportProfile, importProfile } from '@/persistence/profileExport';
import { useProfile } from '@/store/profileStore';
import { useSettings } from '@/store/settingsStore';
import { useUi } from '@/store/uiStore';
import { downloadText } from '@/lib/clipboard';
import { Button } from './Button';
import { Icon } from './icons';
import { ReviewGamesButton } from './ReviewGamesButton';

const ACTIVATION_GAMES = 10;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-row">
      <span className="stat-row__label">{label}</span>
      <span className="stat-row__value">{value}</span>
    </div>
  );
}

/** The personalization dashboard: profile stats + portable export/import. */
export function ProfilePanel() {
  const stats = useProfile((s) => s.stats);
  const learning = useProfile((s) => s.learning);
  const refresh = useProfile((s) => s.refresh);
  const personalizeBot = useSettings((s) => s.personalizeBot);
  const showToast = useUi((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const gamesSeen = stats?.gamesSeen ?? 0;
  const active = personalizeBot && gamesSeen >= ACTIVATION_GAMES;
  const status = !personalizeBot
    ? 'Off'
    : active
      ? 'Adapting to you'
      : `Warming up (${gamesSeen}/${ACTIVATION_GAMES})`;

  const onExport = async () => {
    const data = await exportProfile(repositories);
    downloadText('chessbot-profile.json', JSON.stringify(data, null, 2), 'application/json');
    showToast('Profile exported');
  };

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as unknown;
      const r = await importProfile(repositories, data);
      await refresh();
      showToast(`Imported ${r.positionMemory} positions${r.playerModel ? ' + model' : ''}`);
    } catch (err) {
      showToast(`Import failed: ${(err as Error).message}`);
    }
  };

  const onReset = async () => {
    if (!window.confirm('Forget everything the bot has learned about you?')) return;
    await Promise.all([repositories.playerModel.clear(), repositories.positionMemory.clear()]);
    await refresh();
    showToast('Profile reset');
  };

  return (
    <div className="panel">
      <div className="panel__title">Bot profile</div>
      <div className="game-subtitle">
        {status}
        {learning && ' · learning…'}
      </div>

      <div className="stat-list">
        <Stat label="Games learned" value={String(gamesSeen)} />
        <Stat label="Weaknesses tracked" value={String(stats?.weaknesses ?? 0)} />
        <Stat
          label="Last training loss"
          value={stats?.lastLoss != null ? stats.lastLoss.toFixed(3) : '—'}
        />
        <Stat label="Base model gen" value={String(stats?.modelGeneration ?? 0)} />
        <Stat label="Games in history" value={String(stats?.gamesStored ?? 0)} />
      </div>

      <div style={{ marginTop: 8 }}>
        <ReviewGamesButton />
      </div>

      <div className="btn-grid" style={{ marginTop: 8 }}>
        <Button onClick={onExport}>
          <Icon name="download" /> Export
        </Button>
        <Button onClick={() => fileRef.current?.click()}>
          <Icon name="upload" /> Import
        </Button>
      </div>
      <div style={{ marginTop: 8 }}>
        <Button variant="ghost" onClick={onReset} style={{ width: '100%' }}>
          Reset profile
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={onImportFile}
      />
    </div>
  );
}
