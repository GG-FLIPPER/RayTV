import type { ReactNode } from 'react';
import { RemoteControl } from './RemoteControl';
import { formatClockTime } from '../../services/scheduleEngine';
import type {
  ChannelDefinition,
  ChannelId,
  RayTVSettings,
  ScheduledSlot,
} from '../../types/broadcast';

interface SkeuomorphicTvShellProps {
  channels: ChannelDefinition[];
  activeChannel: ChannelDefinition;
  slot: ScheduledSlot;
  nowMs: number;
  settings: RayTVSettings;
  isPoweredOn: boolean;
  isMuted: boolean;
  viewport: ReactNode;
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

const FAIRY_BULB_COLORS = [
  '#ff4d6d',
  '#ffd166',
  '#06d6a0',
  '#4cc9f0',
  '#ff9f1c',
  '#ff5d8f',
  '#ffe066',
  '#38b000',
  '#48cae4',
  '#ff4d6d',
  '#ffd166',
  '#06d6a0',
];

const ROOM_SNOW = Array.from({ length: 24 }).map((_, idx) => ({
  left: `${(idx * 4.3 + 2) % 98}%`,
  delay: `${(idx * 0.47) % 6}s`,
  duration: `${7 + (idx % 5) * 1.4}s`,
  size: `${6 + (idx % 4) * 2}px`,
}));

export function SkeuomorphicTvShell({
  channels,
  activeChannel,
  slot,
  nowMs,
  settings,
  isPoweredOn,
  isMuted,
  viewport,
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
}: SkeuomorphicTvShellProps) {
  const clockStr = formatClockTime(nowMs);

  return (
    <div
      className={`skeuo-room ${
        settings.holidayEnabled ? 'room-holiday' : 'room-solar'
      }`}
    >
      {/* Ambient Living-Room Backdrop: Winter Snowfall vs. Warm Golden Hour */}
      {settings.holidayEnabled ? (
        <div className="room-snowfall" aria-hidden="true">
          {ROOM_SNOW.map((flake, idx) => (
            <span
              key={idx}
              className="room-snowflake"
              style={{
                left: flake.left,
                animationDelay: flake.delay,
                animationDuration: flake.duration,
                fontSize: flake.size,
              }}
            >
              ❄
            </span>
          ))}
        </div>
      ) : (
        <div className="room-solar-glow" aria-hidden="true" />
      )}

      <header className="skeuo-top-strip">
        <div className="skeuo-brand-pill">
          <span className="brand-sun-emblem" aria-hidden="true">
            ☀
          </span>
          <span className="brand-wordmark">RayTV</span>
          <span className="brand-era-tag">
            {settings.holidayEnabled
              ? 'DEC HOLIDAY EDITION'
              : 'SOLAR CABLE • 2000s'}
          </span>
        </div>

        <div className="skeuo-now-pill">
          <span className="live-red-dot" aria-hidden="true" />
          <strong>
            CH {activeChannel.number} {activeChannel.name}
          </strong>
          <span className="now-divider">•</span>
          <span className="now-show-name">{slot.program.title}</span>
          <span className="now-divider">•</span>
          <span className="now-clock">{clockStr}</span>
        </div>

        <div className="skeuo-quick-actions">
          <button
            type="button"
            className="skeuo-top-action skeuo-top-programme"
            onClick={onOpenProgrammeEditor}
          >
            📋 Daily Programme
          </button>
          <button
            type="button"
            className="skeuo-top-action"
            onClick={onOpenSettings}
          >
            ⚙ Settings / Modern UI
          </button>
        </div>
      </header>

      <main className="skeuo-stage">
        <section className="wega-set-column" aria-label="RayTV CRT Television Set">
          <div className="wega-cabinet">
            {/* Draped Multicolor Fairy Lights when December Holiday Mode is Enabled */}
            {settings.holidayEnabled && (
              <div className="holiday-fairy-lights" aria-hidden="true">
                <svg
                  className="fairy-wire"
                  viewBox="0 0 800 32"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0,4 Q100,26 200,8 T400,12 T600,10 T800,4"
                    fill="none"
                    stroke="#1c2a24"
                    strokeWidth="3"
                  />
                </svg>
                <div className="fairy-bulbs-row">
                  {FAIRY_BULB_COLORS.map((color, idx) => (
                    <span
                      key={idx}
                      className="fairy-bulb"
                      style={{
                        backgroundColor: color,
                        boxShadow: `0 0 12px ${color}, 0 0 22px ${color}`,
                        animationDelay: `${(idx % 4) * 0.45}s`,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="wega-top-bevel-label">
              <span>FD TRINITRON • RAY-WEGA DIGITAL</span>
              <span>
                {settings.holidayEnabled ? '❄ WINTER EDITION' : 'SOLAR STEREO'}
              </span>
            </div>

            <div className="wega-faceplate">
              <div className="wega-speaker wega-speaker-left" aria-hidden="true" />

              <div className="wega-screen-recess">
                <div className="wega-screen-inner">{viewport}</div>
              </div>

              <div className="wega-speaker wega-speaker-right" aria-hidden="true" />
            </div>

            <div className="wega-chin">
              <div className="wega-led-cluster">
                <span
                  className={`wega-power-led ${
                    isPoweredOn ? 'led-on' : 'led-standby'
                  }`}
                  title={isPoweredOn ? 'TV Powered On' : 'Standby'}
                />
                <span className="wega-led-caption">
                  {isPoweredOn ? 'ON AIR' : 'STBY'}
                </span>
              </div>

              <div className="wega-raytv-badge">
                <span className="badge-sun-crest" aria-hidden="true">
                  ☀
                </span>
                <span className="badge-text">RayTV</span>
              </div>

              <div className="wega-front-buttons" role="group" aria-label="TV Front Panel Controls">
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={onPowerToggle}
                >
                  PWR
                </button>
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={() => onChannelStep(-1)}
                >
                  CH−
                </button>
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={() => onChannelStep(1)}
                >
                  CH+
                </button>
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={() => onVolumeStep(-10)}
                >
                  VOL−
                </button>
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={() => onVolumeStep(10)}
                >
                  VOL+
                </button>
                <button
                  type="button"
                  className="front-hw-btn front-hw-accent"
                  onClick={onOpenGuide}
                >
                  GUIDE
                </button>
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={onPreviewBumper}
                >
                  ID
                </button>
                <button
                  type="button"
                  className="front-hw-btn"
                  onClick={onOpenSettings}
                >
                  MENU
                </button>
              </div>
            </div>
          </div>

          {/* 2000s Entertainment Stand with Digital Cable Box Clock */}
          <div className="wood-tv-stand">
            <div className="cable-box-deck">
              <div className="cable-box-brand">RAYBOX DIGITAL 2004</div>
              <div className="cable-box-vfd" aria-label="Cable Box Display">
                <span>CH {activeChannel.number}</span>
                <span className="vfd-sep">|</span>
                <span>{clockStr}</span>
              </div>
              <div className="cable-box-pills">
                <button
                  type="button"
                  className="deck-mini-btn"
                  onClick={onOpenProgrammeEditor}
                >
                  LINEUP
                </button>
                <button
                  type="button"
                  className="deck-mini-btn"
                  onClick={onToggleInfo}
                >
                  INFO
                </button>
                <button
                  type="button"
                  className="deck-mini-btn"
                  onClick={onPreviewUpNext}
                >
                  UP NEXT
                </button>
                <button
                  type="button"
                  className="deck-mini-btn"
                  onClick={onPreviewBumper}
                >
                  BUMPER
                </button>
              </div>
            </div>
          </div>
        </section>

        <RemoteControl
          channels={channels}
          activeChannelId={activeChannel.id}
          isPoweredOn={isPoweredOn}
          isMuted={isMuted}
          onPowerToggle={onPowerToggle}
          onMuteToggle={onMuteToggle}
          onSelectChannel={onSelectChannel}
          onChannelStep={onChannelStep}
          onVolumeStep={onVolumeStep}
          onOpenGuide={onOpenGuide}
          onOpenProgrammeEditor={onOpenProgrammeEditor}
          onToggleInfo={onToggleInfo}
          onPreviewBumper={onPreviewBumper}
          onPreviewUpNext={onPreviewUpNext}
          onOpenSettings={onOpenSettings}
        />
      </main>
    </div>
  );
}
