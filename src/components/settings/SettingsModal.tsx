import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { testTmdbConnection } from '../../services/tmdbService';
import type { RayTVSettings } from '../../types/broadcast';

interface SettingsModalProps {
  open: boolean;
  settings: RayTVSettings;
  discoveredCount: number;
  isDiscovering: boolean;
  isAdmin: boolean;
  apiStatus: { youtubeConfigured: boolean; tmdbConfigured: boolean };
  onUpdateSettings: (patch: Partial<RayTVSettings>) => void;
  onRefreshTmdb: () => void;
  onRescanDiscovery: () => void;
  onOpenProgrammeEditor: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  discoveredCount,
  isDiscovering,
  isAdmin,
  apiStatus,
  onUpdateSettings,
  onRefreshTmdb,
  onRescanDiscovery,
  onOpenProgrammeEditor,
  onSignOut,
  onClose,
}: SettingsModalProps) {
  const [tmdbStatus, setTmdbStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  if (!open) return null;

  const handleTestTmdb = async () => {
    setTesting(true);
    const result = await testTmdbConnection();
    setTmdbStatus(result);
    setTesting(false);
    if (result.ok) {
      onRefreshTmdb();
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="RayTV Settings"
      onClick={onClose}
    >
      <div
        className={`settings-modal settings-theme-${settings.uiMode}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header">
          <div>
            <h2>☀ RayTV Broadcast Settings</h2>
            <p>
              Customize your television hardware, seasonal theme, sources &amp;
              overlays
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Settings"
          >
            <X size={20} />
          </button>
        </div>

        <div className="settings-body">
          {/* Daily Programme Director Shortcut */}
          <div className="setting-row">
            <div className="setting-copy">
              <h3>Daily Programme &amp; Source Discovery</h3>
              <p>
                {isDiscovering
                  ? 'Scanning Internet Archive for full cartoon series & movies...'
                  : `${discoveredCount} discovered episodes & movies cached. Reorder shows, air episodes now, or add new sources.`}
              </p>
            </div>
            <button
              type="button"
              className="prog-btn prog-btn-primary"
              onClick={() => {
                onClose();
                onOpenProgrammeEditor();
              }}
            >
              <SlidersHorizontal size={14} />
              <span>Edit Programme</span>
            </button>
          </div>

          {/* UI Mode Switch */}
          <div className="setting-card">
            <div className="setting-copy">
              <h3>Television Interface Style</h3>
              <p>
                Switch between the 2000s Skeuomorphic Sony WEGA CRT set + remote
                or a sleek Modern widescreen player.
              </p>
            </div>
            <div
              className="segmented-control"
              role="radiogroup"
              aria-label="UI Style"
            >
              <button
                type="button"
                className={
                  settings.uiMode === 'skeuomorphic' ? 'is-selected' : ''
                }
                onClick={() => onUpdateSettings({ uiMode: 'skeuomorphic' })}
              >
                2000s CRT TV
              </button>
              <button
                type="button"
                className={settings.uiMode === 'modern' ? 'is-selected' : ''}
                onClick={() => onUpdateSettings({ uiMode: 'modern' })}
              >
                Modern UI
              </button>
            </div>
          </div>

          {/* Holiday Channel & Theme */}
          <div className="setting-row">
            <div className="setting-copy">
              <h3>❄ December Holiday Theme &amp; Channel (CH 25)</h3>
              <p>
                Enables RayTV Holiday (CH 25), custom Winter Sun holiday bumper,
                harvested cartoon Christmas episodes, fairy lights &amp; snow.
              </p>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.holidayEnabled}
                onChange={(e) =>
                  onUpdateSettings({ holidayEnabled: e.target.checked })
                }
              />
              <span className="toggle-track" />
            </label>
          </div>

          {/* VCR / Analog Grain Effect */}
          <div className="setting-row">
            <div className="setting-copy">
              <h3>VHS / Analog CRT Grain &amp; Scanlines</h3>
              <p>
                Adds warm 2000s tape grain, soft CRT scanlines, and channel-flip
                static.
              </p>
            </div>
            <div className="setting-inline-controls">
              {settings.vcrEffectEnabled && (
                <div className="mini-segmented">
                  <button
                    type="button"
                    className={
                      settings.vcrIntensity === 'subtle' ? 'is-selected' : ''
                    }
                    onClick={() => onUpdateSettings({ vcrIntensity: 'subtle' })}
                  >
                    Subtle
                  </button>
                  <button
                    type="button"
                    className={
                      settings.vcrIntensity === 'classic' ? 'is-selected' : ''
                    }
                    onClick={() =>
                      onUpdateSettings({ vcrIntensity: 'classic' })
                    }
                  >
                    Classic VHS
                  </button>
                </div>
              )}
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={settings.vcrEffectEnabled}
                  onChange={(e) =>
                    onUpdateSettings({ vcrEffectEnabled: e.target.checked })
                  }
                />
                <span className="toggle-track" />
              </label>
            </div>
          </div>

          {/* Per-Channel Bug (DOG) */}
          <div className="setting-row">
            <div className="setting-copy">
              <h3>Channel Bug / Digital On-Screen Graphic (DOG)</h3>
              <p>
                Displays each channel&apos;s unique translucent corner logo
                watermark during broadcasts.
              </p>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.channelBugEnabled}
                onChange={(e) =>
                  onUpdateSettings({ channelBugEnabled: e.target.checked })
                }
              />
              <span className="toggle-track" />
            </label>
          </div>

          {/* Per-Channel Up Next Overlay */}
          <div className="setting-row">
            <div className="setting-copy">
              <h3>Per-Channel &ldquo;Up Next&rdquo; Programme Overlay</h3>
              <p>
                Shows each channel&apos;s custom lower-third next programme card
                with TMDB poster artwork near the end of shows.
              </p>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.upNextEnabled}
                onChange={(e) =>
                  onUpdateSettings({ upNextEnabled: e.target.checked })
                }
              />
              <span className="toggle-track" />
            </label>
          </div>

          {/* WebAudio FX */}
          <div className="setting-row">
            <div className="setting-copy">
              <h3>Remote Clicks, Static &amp; Bumper Jingles</h3>
              <p>
                Synthesized WebAudio channel static bursts, tactile button
                clicks, and custom station ID melodies.
              </p>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.soundEffectsEnabled}
                onChange={(e) =>
                  onUpdateSettings({ soundEffectsEnabled: e.target.checked })
                }
              />
              <span className="toggle-track" />
            </label>
          </div>

          {/* Server-side YouTube discovery */}
          <div className="setting-card">
            <div className="setting-copy">
              <h3>YouTube Full-Episode &amp; Playlist Discovery (Optional)</h3>
              <p>
                API credentials are stored on the server and never sent to
                visitors&apos; browsers. Internet Archive discovery works
                without a YouTube key.
              </p>
            </div>
            <button
              type="button"
              className="tmdb-test-btn"
              onClick={onRescanDiscovery}
              disabled={!isAdmin || isDiscovering}
            >
              {isDiscovering
                ? 'Scanning...'
                : isAdmin
                  ? 'Scan Sources'
                  : 'Administrator sign-in required'}
            </button>
            {isAdmin && (
              <textarea
                rows={2}
                placeholder="Optional custom YouTube playlists (one per line): 07 https://www.youtube.com/playlist?list=PL..."
                value={settings.customYoutubePlaylists}
                onChange={(e) =>
                  onUpdateSettings({ customYoutubePlaylists: e.target.value })
                }
                className="prog-textarea"
              />
            )}
            <div className="tmdb-status-line">
              <span
                className={`tmdb-dot ${
                  apiStatus.youtubeConfigured ? 'dot-live' : 'dot-fallback'
                }`}
              />
              <span>
                {apiStatus.youtubeConfigured
                  ? 'YouTube discovery is enabled with the private server key.'
                  : 'No server YouTube key is configured; Archive.org discovery and direct video URLs still work.'}
              </span>
            </div>
          </div>

          {/* Server-side TMDB metadata */}
          <div className="setting-card setting-tmdb-card">
            <div className="setting-copy">
              <h3>TMDB (themoviedb.org) Metadata Key</h3>
              <p>TMDB credentials are configured privately in the server environment.</p>
            </div>
            <div className="tmdb-input-row">
              <button
                type="button"
                className="tmdb-test-btn"
                onClick={handleTestTmdb}
                disabled={testing}
              >
                {testing ? 'Testing...' : 'Test & Refresh'}
              </button>
            </div>
            <div className="tmdb-status-line">
              <span
                className={`tmdb-dot ${
                  apiStatus.tmdbConfigured ? 'dot-live' : 'dot-fallback'
                }`}
              />
              <span>
                {tmdbStatus
                  ? tmdbStatus.message
                  : apiStatus.tmdbConfigured
                  ? 'TMDB metadata is enabled using the private server key.'
                  : 'Using built-in TMDB fallback cache (works offline out of the box).'}
              </span>
            </div>
          </div>
          {isAdmin && (
            <div className="setting-row">
              <div className="setting-copy">
                <h3>Administrator access</h3>
                <p>This browser is signed in to edit the shared programme.</p>
              </div>
              <button type="button" className="tmdb-test-btn" onClick={onSignOut}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
