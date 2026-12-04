import type { ChannelDefinition, ChannelId } from '../../types/broadcast';

interface RemoteControlProps {
  channels: ChannelDefinition[];
  activeChannelId: ChannelId;
  isPoweredOn: boolean;
  isMuted: boolean;
  onPowerToggle: () => void;
  onMuteToggle: () => void;
  onSelectChannel: (id: ChannelId) => void;
  onChannelStep: (delta: 1 | -1) => void;
  onVolumeStep: (delta: number) => void;
  onOpenGuide: () => void;
  onOpenProgrammeEditor: () => void;
  onToggleInfo: () => void;
  onPreviewBumper: () => void;
  onPreviewUpNext: () => void;
  onOpenSettings: () => void;
}

export function RemoteControl({
  channels,
  activeChannelId,
  isPoweredOn,
  isMuted,
  onPowerToggle,
  onMuteToggle,
  onSelectChannel,
  onChannelStep,
  onVolumeStep,
  onOpenGuide,
  onOpenProgrammeEditor,
  onToggleInfo,
  onPreviewBumper,
  onPreviewUpNext,
  onOpenSettings,
}: RemoteControlProps) {
  return (
    <aside className="skeuo-remote" aria-label="RayTV Remote Control">
      <div className="remote-ir-emitter" aria-hidden="true" />

      <div className="remote-top-row">
        <button
          type="button"
          className={`remote-btn remote-btn-power ${isPoweredOn ? 'is-on' : ''}`}
          onClick={onPowerToggle}
          title="Power TV On/Off"
        >
          PWR
        </button>
        <div className="remote-brand-stamp">
          <span className="remote-sun-dot">☀</span> RAY-RM04
        </div>
        <button
          type="button"
          className={`remote-btn remote-btn-mute ${isMuted ? 'is-active' : ''}`}
          onClick={onMuteToggle}
          title="Mute / Unmute (M)"
        >
          {isMuted ? 'UNMT' : 'MUTE'}
        </button>
      </div>

      <div className="remote-section-label">DIRECT TUNE</div>
      <div className="remote-channel-grid">
        {channels.map((ch) => (
          <button
            key={ch.id}
            type="button"
            className={`remote-ch-preset ${
              ch.id === activeChannelId ? 'is-selected' : ''
            } ${ch.isHolidayOnly ? 'is-holiday' : ''}`}
            onClick={() => onSelectChannel(ch.id)}
            title={`Tune to CH ${ch.number} — ${ch.name}`}
          >
            <span className="preset-num">{ch.number}</span>
            <span className="preset-label">
              {ch.isHolidayOnly ? '❄ XMAS' : ch.shortName}
            </span>
          </button>
        ))}
      </div>

      <div className="remote-rockers">
        <div className="remote-rocker-group">
          <button
            type="button"
            className="remote-rocker-btn"
            onClick={() => onVolumeStep(10)}
            aria-label="Volume Up"
          >
            +
          </button>
          <span className="rocker-caption">VOL</span>
          <button
            type="button"
            className="remote-rocker-btn"
            onClick={() => onVolumeStep(-10)}
            aria-label="Volume Down"
          >
            −
          </button>
        </div>

        <button
          type="button"
          className="remote-guide-sun-btn"
          onClick={onOpenGuide}
          title="Open 2000s TV Guide (G)"
        >
          <span className="guide-sun-glyph">☀</span>
          <span>GUIDE</span>
        </button>

        <div className="remote-rocker-group">
          <button
            type="button"
            className="remote-rocker-btn"
            onClick={() => onChannelStep(1)}
            aria-label="Channel Up"
          >
            ▲
          </button>
          <span className="rocker-caption">CH</span>
          <button
            type="button"
            className="remote-rocker-btn"
            onClick={() => onChannelStep(-1)}
            aria-label="Channel Down"
          >
            ▼
          </button>
        </div>
      </div>

      <div className="remote-section-label">BROADCAST TOOLS</div>
      <div className="remote-utility-grid">
        <button
          type="button"
          className="remote-util-btn"
          onClick={onToggleInfo}
          title="Show TMDB Info Card (I)"
        >
          INFO
        </button>
        <button
          type="button"
          className="remote-util-btn"
          onClick={onPreviewBumper}
          title="Play Channel Bumper Ident (B)"
        >
          BUMPER
        </button>
        <button
          type="button"
          className="remote-util-btn"
          onClick={onPreviewUpNext}
          title="Preview Up Next Graphic (N)"
        >
          UP NEXT
        </button>
        <button
          type="button"
          className="remote-util-btn remote-util-settings"
          onClick={onOpenSettings}
          title="Open RayTV Settings (S)"
        >
          MENU
        </button>
        <button
          type="button"
          className="remote-util-btn remote-util-lineup"
          onClick={onOpenProgrammeEditor}
          title="Edit Daily Programme & Find Shows (P)"
        >
          📋 DAILY PROGRAMME
        </button>
      </div>

      <div className="remote-footer-grip" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </aside>
  );
}
