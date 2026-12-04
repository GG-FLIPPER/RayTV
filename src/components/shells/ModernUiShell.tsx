import type { ReactNode } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Info,
  ListVideo,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatClockTime } from '../../services/scheduleEngine';
import type {
  ChannelDefinition,
  ChannelId,
  RayTVSettings,
  ScheduledSlot,
} from '../../types/broadcast';

interface ModernUiShellProps {
  channels: ChannelDefinition[];
  activeChannel: ChannelDefinition;
  slot: ScheduledSlot;
  nowMs: number;
  settings: RayTVSettings;
  isMuted: boolean;
  volume: number;
  viewport: ReactNode;
  onMuteToggle: () => void;
  onVolumeChange: (nextVol: number) => void;
  onSelectChannel: (id: ChannelId) => void;
  onChannelStep: (delta: 1 | -1) => void;
  onOpenGuide: () => void;
  onOpenProgrammeEditor: () => void;
  onToggleInfo: () => void;
  onPreviewBumper: () => void;
  onPreviewUpNext: () => void;
  onOpenSettings: () => void;
}

export function ModernUiShell({
  channels,
  activeChannel,
  slot,
  nowMs,
  settings,
  isMuted,
  volume,
  viewport,
  onMuteToggle,
  onVolumeChange,
  onSelectChannel,
  onChannelStep,
  onOpenGuide,
  onOpenProgrammeEditor,
  onToggleInfo,
  onPreviewBumper,
  onPreviewUpNext,
  onOpenSettings,
}: ModernUiShellProps) {
  const progressPct = Math.min(
    100,
    Math.max(0, (slot.elapsedSec / Math.max(1, slot.slotDurationSec)) * 100)
  );

  return (
    <div
      className={`modern-shell ${
        settings.holidayEnabled ? 'modern-holiday' : ''
      }`}
      style={
        {
          '--active-accent': activeChannel.accentColor,
          '--active-secondary': activeChannel.secondaryColor,
        } as React.CSSProperties
      }
    >
      <div className="modern-ambilight" aria-hidden="true" />

      <header className="modern-header">
        <div className="modern-brand">
          <span className="modern-sun-badge" aria-hidden="true">
            ☀
          </span>
          <div>
            <div className="modern-brand-name">RayTV</div>
            <div className="modern-brand-sub">
              {settings.holidayEnabled
                ? '❄ December Linear Broadcast'
                : 'Live Linear Broadcast'}
            </div>
          </div>
        </div>

        <nav className="modern-channel-pills" aria-label="Channel Switcher">
          {channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className={`modern-ch-pill ${
                ch.id === activeChannel.id ? 'is-active' : ''
              } ${ch.isHolidayOnly ? 'is-holiday' : ''}`}
              onClick={() => onSelectChannel(ch.id)}
            >
              <span className="pill-num">{ch.number}</span>
              <span>{ch.name}</span>
              {ch.isHolidayOnly && <span aria-hidden="true">❄</span>}
            </button>
          ))}
        </nav>

        <div className="modern-header-right">
          <span className="modern-clock-pill">
            <span className="live-red-dot" aria-hidden="true" />
            {formatClockTime(nowMs)}
          </span>
          <button
            type="button"
            className="modern-icon-btn"
            onClick={onOpenSettings}
            title="Settings & Classic TV UI"
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>
        </div>
      </header>

      <main className="modern-main">
        <div className="modern-video-frame">{viewport}</div>

        <div className="modern-dock">
          <div className="modern-dock-left">
            <div className="modern-ch-stepper">
              <button
                type="button"
                className="modern-circle-btn"
                onClick={() => onChannelStep(-1)}
                aria-label="Previous Channel"
              >
                <ChevronDown size={18} />
              </button>
              <button
                type="button"
                className="modern-circle-btn"
                onClick={() => onChannelStep(1)}
                aria-label="Next Channel"
              >
                <ChevronUp size={18} />
              </button>
            </div>

            <div className="modern-now-playing">
              <div className="modern-now-top">
                <span className="modern-ch-tag">
                  CH {activeChannel.number} • {activeChannel.shortName}
                </span>
                <span className="modern-source-tag">
                  {slot.program.isLive
                    ? '🔴 YouTube LIVE'
                    : slot.program.sourceType === 'youtube'
                    ? 'YouTube'
                    : 'Internet Archive'}
                </span>
              </div>
              <div className="modern-program-title">{slot.program.title}</div>
              <div className="modern-progress-row">
                <div className="modern-progress-track">
                  <div
                    className="modern-progress-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="modern-upnext-hint">
                  Up Next: {slot.nextProgram.title} (
                  {formatClockTime(slot.nextSlotStartMs)})
                </span>
              </div>
            </div>
          </div>

          <div className="modern-dock-controls">
            <div className="modern-volume-wrap">
              <button
                type="button"
                className="modern-circle-btn"
                onClick={onMuteToggle}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX size={18} />
                ) : (
                  <Volume2 size={18} />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="modern-volume-slider"
                aria-label="Volume"
              />
            </div>

            <button
              type="button"
              className="modern-action-btn"
              onClick={onOpenGuide}
            >
              <ListVideo size={16} />
              <span>TV Guide</span>
            </button>

            <button
              type="button"
              className="modern-action-btn"
              onClick={onOpenProgrammeEditor}
              title="Control & Edit Daily Programme (P)"
            >
              <SlidersHorizontal size={16} />
              <span>Programme</span>
            </button>

            <button
              type="button"
              className="modern-action-btn"
              onClick={onToggleInfo}
            >
              <Info size={16} />
              <span>Info</span>
            </button>

            <button
              type="button"
              className="modern-action-btn"
              onClick={onPreviewBumper}
              title="Play Channel Bumper"
            >
              <Sparkles size={16} />
              <span>Bumper</span>
            </button>

            <button
              type="button"
              className="modern-action-btn"
              onClick={onPreviewUpNext}
              title="Preview Up Next Graphic"
            >
              <Tv size={16} />
              <span>Up Next</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
