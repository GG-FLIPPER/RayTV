import { DualVideoPlayer } from './DualVideoPlayer';
import { ChannelBumper } from '../overlays/ChannelBumper';
import { ChannelBug } from '../overlays/ChannelBug';
import { UpNextOverlay } from '../overlays/UpNextOverlay';
import { VcrOverlay } from '../overlays/VcrOverlay';
import { CrtOsdOverlay } from '../overlays/CrtOsdOverlay';
import type {
  ChannelDefinition,
  RayTVSettings,
  ScheduledSlot,
} from '../../types/broadcast';

interface BroadcastViewportProps {
  channel: ChannelDefinition;
  slot: ScheduledSlot;
  settings: RayTVSettings;
  isPoweredOn: boolean;
  isMuted: boolean;
  volume: number;
  isStaticBurst: boolean;
  manualBumperActive: boolean;
  manualUpNextActive: boolean;
  showChannelOsd: boolean;
  showVolumeOsd: boolean;
  tmdbRefreshNonce: number;
  onUnmute: () => void;
  onSkipBumperPreview: () => void;
  onPowerOn: () => void;
  onStreamFailed?: (programId: string) => void;
}

export function BroadcastViewport({
  channel,
  slot,
  settings,
  isPoweredOn,
  isMuted,
  volume,
  isStaticBurst,
  manualBumperActive,
  manualUpNextActive,
  showChannelOsd,
  showVolumeOsd,
  tmdbRefreshNonce,
  onUnmute,
  onSkipBumperPreview,
  onPowerOn,
  onStreamFailed,
}: BroadcastViewportProps) {
  const showBumper = isPoweredOn && (slot.isPlayingBumper || manualBumperActive);
  const showUpNext =
    isPoweredOn &&
    settings.upNextEnabled &&
    !showBumper &&
    (slot.showUpNextOverlay || manualUpNextActive);
  const showBug = isPoweredOn && settings.channelBugEnabled && !showBumper;

  return (
    <div
      className={`broadcast-viewport ${
        isPoweredOn ? 'crt-power-on' : 'crt-power-off'
      } ${settings.uiMode === 'skeuomorphic' ? 'viewport-crt' : 'viewport-modern'}`}
      onClick={() => {
        if (!isPoweredOn) {
          onPowerOn();
        } else if (isMuted) {
          onUnmute();
        }
      }}
    >
      <div className="crt-tube-stage">
        <DualVideoPlayer
          program={slot.program}
          targetSeekSec={slot.videoSeekSec}
          isMuted={isMuted}
          volume={volume}
          isHiddenByBumper={showBumper}
          isPoweredOn={isPoweredOn}
          onStreamFailed={onStreamFailed}
        />

        {showBumper && (
          <ChannelBumper
            channel={channel}
            nextProgram={manualBumperActive ? slot.program : slot.program}
            isPreview={manualBumperActive}
            onSkipPreview={onSkipBumperPreview}
          />
        )}

        <ChannelBug channel={channel} visible={showBug} />

        <UpNextOverlay
          channel={channel}
          nextProgram={slot.nextProgram}
          nextSlotStartMs={slot.nextSlotStartMs}
          visible={showUpNext}
          tmdbRefreshNonce={tmdbRefreshNonce}
        />

        {isPoweredOn && (
          <CrtOsdOverlay
            channel={channel}
            volume={volume}
            isMuted={isMuted}
            showChannelOsd={showChannelOsd}
            showVolumeOsd={showVolumeOsd}
            uiMode={settings.uiMode}
            onUnmuteClick={onUnmute}
          />
        )}

        <VcrOverlay
          enabled={isPoweredOn && settings.vcrEffectEnabled}
          intensity={settings.vcrIntensity}
          isStaticBurst={isPoweredOn && isStaticBurst}
        />

        {!isPoweredOn && (
          <div className="tv-standby-screen">
            <div className="crt-collapse-dot" aria-hidden="true" />
            <button
              type="button"
              className="standby-power-cta"
              onClick={(e) => {
                e.stopPropagation();
                onPowerOn();
              }}
            >
              ☀ POWER ON RAYTV
            </button>
          </div>
        )}

        {settings.uiMode === 'skeuomorphic' && (
          <div className="crt-glass-reflection" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
