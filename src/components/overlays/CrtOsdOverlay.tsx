import type { ChannelDefinition, UIMode } from '../../types/broadcast';

interface CrtOsdOverlayProps {
  channel: ChannelDefinition;
  volume: number;
  isMuted: boolean;
  showChannelOsd: boolean;
  showVolumeOsd: boolean;
  uiMode: UIMode;
  onUnmuteClick: () => void;
}

export function CrtOsdOverlay({
  channel,
  volume,
  isMuted,
  showChannelOsd,
  showVolumeOsd,
  uiMode,
  onUnmuteClick,
}: CrtOsdOverlayProps) {
  const filledBars = Math.round(volume / 10);
  const volumeString =
    '|'.repeat(filledBars) + '-'.repeat(Math.max(0, 10 - filledBars));

  return (
    <div className={`crt-osd-layer osd-mode-${uiMode}`}>
      {showChannelOsd && (
        <div className="osd-channel-readout" aria-live="polite">
          <div className="osd-ch-num">
            CH {channel.number} {channel.shortName}
          </div>
          <div className="osd-ch-sub">STEREO • SAP • 2000s LIVE</div>
        </div>
      )}

      {isMuted && (
        <button
          type="button"
          className="osd-unmute-prompt"
          onClick={onUnmuteClick}
        >
          <span className="osd-mute-icon" aria-hidden="true">
            🔇
          </span>
          <span>MUTED — CLICK TO UNMUTE RAYTV AUDIO</span>
        </button>
      )}

      {showVolumeOsd && (
        <div className="osd-volume-readout" aria-live="polite">
          <span>{isMuted ? 'MUTE' : 'VOLUME'}</span>
          <span className="osd-vol-bars">[{volumeString}]</span>
          <span>{isMuted ? '00' : String(volume).padStart(2, '0')}</span>
        </div>
      )}
    </div>
  );
}
