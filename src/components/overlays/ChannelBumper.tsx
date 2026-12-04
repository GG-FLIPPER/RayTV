import type { ChannelDefinition, MediaItem } from '../../types/broadcast';

interface ChannelBumperProps {
  channel: ChannelDefinition;
  nextProgram: MediaItem;
  isPreview?: boolean;
  onSkipPreview?: () => void;
}

const SNOWFLAKE_POSITIONS = [
  { left: '8%', delay: '0s', dur: '5.5s', size: 12 },
  { left: '17%', delay: '1.1s', dur: '6.2s', size: 8 },
  { left: '26%', delay: '0.4s', dur: '4.9s', size: 14 },
  { left: '38%', delay: '2.0s', dur: '5.8s', size: 10 },
  { left: '49%', delay: '0.7s', dur: '6.5s', size: 11 },
  { left: '61%', delay: '1.6s', dur: '5.1s', size: 15 },
  { left: '72%', delay: '0.2s', dur: '5.9s', size: 9 },
  { left: '83%', delay: '1.9s', dur: '4.8s', size: 13 },
  { left: '92%', delay: '0.9s', dur: '6.0s', size: 10 },
];

export function ChannelBumper({
  channel,
  nextProgram,
  isPreview = false,
  onSkipPreview,
}: ChannelBumperProps) {
  return (
    <div
      className={`channel-bumper bumper-${channel.id}`}
      role="status"
      aria-live="polite"
    >
      {channel.id === 'ray-holiday' && (
        <div className="bumper-scene bumper-holiday-scene">
          <div className="holiday-aurora" />
          <div className="holiday-snow-layer" aria-hidden="true">
            {SNOWFLAKE_POSITIONS.map((flake, i) => (
              <span
                key={i}
                className="bumper-snowflake"
                style={{
                  left: flake.left,
                  animationDelay: flake.delay,
                  animationDuration: flake.dur,
                  fontSize: `${flake.size}px`,
                }}
              >
                ❄
              </span>
            ))}
          </div>

          {/* Custom RayTV Winter Sun Mascot with Santa Hat & Cozy Scarf */}
          <svg
            className="holiday-sun-svg"
            viewBox="0 0 260 220"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="winterSunCore" cx="45%" cy="40%" r="55%">
                <stop offset="0%" stopColor="#fff7c2" />
                <stop offset="55%" stopColor="#ffbf1f" />
                <stop offset="100%" stopColor="#ff7300" />
              </radialGradient>
              <linearGradient id="santaRed" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff415b" />
                <stop offset="100%" stopColor="#b50f29" />
              </linearGradient>
            </defs>

            {/* Spinning Golden Winter Aurora Rays */}
            <g className="holiday-rays-spin" transform="translate(130 116)">
              {Array.from({ length: 12 }).map((_, idx) => (
                <polygon
                  key={idx}
                  points="0,-82 8,-52 -8,-52"
                  fill={idx % 2 === 0 ? '#ffd75e' : '#9eeeff'}
                  opacity={idx % 2 === 0 ? 0.92 : 0.72}
                  transform={`rotate(${idx * 30})`}
                />
              ))}
            </g>

            {/* Sun Body */}
            <circle
              cx="130"
              cy="116"
              r="46"
              fill="url(#winterSunCore)"
              stroke="#fff4c4"
              strokeWidth="3"
            />
            {/* Glossy 2000s Specular Reflection */}
            <ellipse
              cx="116"
              cy="96"
              rx="18"
              ry="10"
              fill="rgba(255,255,255,0.45)"
              transform="rotate(-22 116 96)"
            />

            {/* Cozy Cheerful Face */}
            <circle cx="115" cy="112" r="4.5" fill="#4a1e04" />
            <circle cx="145" cy="112" r="4.5" fill="#4a1e04" />
            <circle cx="116.5" cy="110.5" r="1.5" fill="#ffffff" />
            <circle cx="146.5" cy="110.5" r="1.5" fill="#ffffff" />
            <ellipse cx="105" cy="122" rx="6" ry="3.5" fill="#ff5a6e" opacity="0.55" />
            <ellipse cx="155" cy="122" rx="6" ry="3.5" fill="#ff5a6e" opacity="0.55" />
            <path
              d="M116 125 Q130 138 144 125"
              fill="none"
              stroke="#4a1e04"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* Santa Cap */}
            <path
              d="M90 83 C98 42, 154 34, 184 62 C168 62, 162 72, 166 84 Z"
              fill="url(#santaRed)"
            />
            <rect
              x="84"
              y="77"
              width="90"
              height="16"
              rx="8"
              fill="#ffffff"
              stroke="#d9e8f5"
              strokeWidth="1.5"
            />
            <circle cx="187" cy="64" r="10" fill="#ffffff" />

            {/* Cozy Striped Winter Scarf */}
            <path
              d="M94 148 Q130 166 166 148 L161 164 Q130 180 99 164 Z"
              fill="#d92038"
              stroke="#fff4d6"
              strokeWidth="1.5"
            />
            <path
              d="M144 156 L160 190 L144 195 L132 162 Z"
              fill="#198754"
              stroke="#fff4d6"
              strokeWidth="1.5"
            />
            <line
              x1="112"
              y1="156"
              x2="115"
              y2="169"
              stroke="#ffd447"
              strokeWidth="4"
            />
            <line
              x1="130"
              y1="159"
              x2="130"
              y2="173"
              stroke="#ffd447"
              strokeWidth="4"
            />
          </svg>

          <div className="holiday-pines" aria-hidden="true" />

          <div className="bumper-copy">
            <span className="bumper-kicker">❄ SPECIAL DECEMBER BROADCAST ❄</span>
            <h2 className="bumper-title holiday-title">
              Warming Up Your Winter
            </h2>
            <p className="bumper-subtitle">
              You&apos;re watching <strong>RayTV Holiday</strong> (CH 25) •
              Coming Right Up: <em>{nextProgram.title}</em>
            </p>
          </div>
        </div>
      )}

      {channel.id === 'ray-prime' && (
        <div className="bumper-scene bumper-prime-scene">
          <div className="prime-rings" aria-hidden="true">
            <span className="orbit-ring ring-1" />
            <span className="orbit-ring ring-2" />
            <span className="orbit-ring ring-3" />
          </div>
          <svg className="prime-sun-svg" viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <radialGradient id="rayPrimeSun" cx="42%" cy="38%" r="58%">
                <stop offset="0%" stopColor="#fff9cc" />
                <stop offset="50%" stopColor="#ffc400" />
                <stop offset="100%" stopColor="#ff6a00" />
              </radialGradient>
            </defs>
            <g className="sun-rays-spin" transform="translate(100 100)">
              {Array.from({ length: 12 }).map((_, i) => (
                <polygon
                  key={i}
                  points="0,-92 10,-52 -10,-52"
                  fill={i % 2 === 0 ? '#ffd84d' : '#ff8c00'}
                  transform={`rotate(${i * 30})`}
                />
              ))}
            </g>
            <circle
              cx="100"
              cy="100"
              r="48"
              fill="url(#rayPrimeSun)"
              stroke="#ffffff"
              strokeWidth="3.5"
            />
            <ellipse
              cx="84"
              cy="80"
              rx="18"
              ry="10"
              fill="rgba(255,255,255,0.55)"
              transform="rotate(-28 84 80)"
            />
          </svg>
          <div className="bumper-copy">
            <span className="bumper-kicker">CH 03 • SOLAR FLAGSHIP NETWORK</span>
            <h2 className="bumper-title prime-title">RayTV</h2>
            <p className="bumper-subtitle">
              Your Brightest Spot on the Dial • Next:{' '}
              <em>{nextProgram.title}</em>
            </p>
          </div>
        </div>
      )}

      {channel.id === 'ray-toons' && (
        <div className="bumper-scene bumper-toons-scene">
          <div className="toons-halftone" aria-hidden="true" />
          <svg className="toons-sun-svg" viewBox="0 0 220 180" aria-hidden="true">
            <g className="sun-rays-bounce" transform="translate(110 92)">
              {Array.from({ length: 10 }).map((_, i) => (
                <polygon
                  key={i}
                  points="0,-82 14,-44 -14,-44"
                  fill={i % 2 === 0 ? '#ffe600' : '#ff5e1a'}
                  stroke="#18122b"
                  strokeWidth="3"
                  transform={`rotate(${i * 36})`}
                />
              ))}
            </g>
            <circle
              cx="110"
              cy="92"
              r="46"
              fill="#ffd000"
              stroke="#18122b"
              strokeWidth="5"
            />
            {/* Cool 2000s Cartoon Shades */}
            <polygon
              points="74,78 106,82 102,99 78,97"
              fill="#111827"
              stroke="#00e5ff"
              strokeWidth="2.5"
            />
            <polygon
              points="146,78 114,82 118,99 142,97"
              fill="#111827"
              stroke="#00e5ff"
              strokeWidth="2.5"
            />
            <line
              x1="106"
              y1="85"
              x2="114"
              y2="85"
              stroke="#00e5ff"
              strokeWidth="3"
            />
            <path
              d="M92 111 Q110 128 128 111"
              fill="none"
              stroke="#18122b"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
          <div className="bumper-copy">
            <span className="bumper-kicker">CH 07 • NON-STOP TOON POWER</span>
            <h2 className="bumper-title toons-title">RAYTOONS!</h2>
            <p className="bumper-subtitle">
              Don&apos;t Touch That Dial • Coming Up:{' '}
              <em>{nextProgram.title}</em>
            </p>
          </div>
        </div>
      )}

      {channel.id === 'solar-plex' && (
        <div className="bumper-scene bumper-plex-scene">
          <div className="plex-curtain-left" aria-hidden="true" />
          <div className="plex-curtain-right" aria-hidden="true" />
          <div className="plex-eclipse-wrap" aria-hidden="true">
            <div className="plex-corona" />
            <div className="plex-moon-core" />
            <div className="plex-flare-beam" />
          </div>
          <div className="bumper-copy">
            <span className="bumper-kicker">CH 11 • FEATURE PRESENTATION</span>
            <h2 className="bumper-title plex-title">SOLARPLEX</h2>
            <p className="bumper-subtitle">
              RayTV Movie Theater • Presenting: <em>{nextProgram.title}</em>
            </p>
          </div>
        </div>
      )}

      {channel.id === 'ray-action' && (
        <div className="bumper-scene bumper-action-scene">
          <div className="action-grid" aria-hidden="true" />
          <div className="action-reticle" aria-hidden="true">
            <div className="action-reticle-ring" />
            <div className="action-core-sun">☀</div>
          </div>
          <div className="bumper-copy">
            <span className="bumper-kicker">
              CH 19 // ORBITAL TELEMETRY LOCKED
            </span>
            <h2 className="bumper-title action-title">RAY//ACTION</h2>
            <p className="bumper-subtitle">
              Maximum Solar Velocity • Deploying: <em>{nextProgram.title}</em>
            </p>
          </div>
        </div>
      )}

      {isPreview && onSkipPreview && (
        <button
          type="button"
          className="bumper-skip-btn"
          onClick={onSkipPreview}
        >
          Return to Live Feed ✕
        </button>
      )}
    </div>
  );
}
