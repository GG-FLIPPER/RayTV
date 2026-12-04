import type { ChannelDefinition } from '../../types/broadcast';

interface ChannelBugProps {
  channel: ChannelDefinition;
  visible: boolean;
}

export function ChannelBug({ channel, visible }: ChannelBugProps) {
  if (!visible) return null;

  return (
    <div
      className={`channel-bug bug-${channel.id}`}
      aria-label={`${channel.name} on-screen logo`}
    >
      {channel.id === 'ray-prime' && (
        <div className="bug-prime-inner">
          <svg className="bug-sun-icon spin-slow" viewBox="0 0 40 40" aria-hidden="true">
            <g fill="#ffd84d">
              {Array.from({ length: 8 }).map((_, i) => (
                <polygon
                  key={i}
                  points="20,2 23,11 17,11"
                  transform={`rotate(${i * 45} 20 20)`}
                />
              ))}
            </g>
            <circle cx="20" cy="20" r="8.5" fill="#fff3b0" />
          </svg>
          <span className="bug-wordmark-prime">
            Ray<strong>TV</strong>
          </span>
        </div>
      )}

      {channel.id === 'ray-toons' && (
        <div className="bug-toons-inner">
          <span className="bug-toons-sun" aria-hidden="true">
            ☀
          </span>
          <div className="bug-toons-stack">
            <span>RAY</span>
            <strong>TOONS</strong>
          </div>
        </div>
      )}

      {channel.id === 'solar-plex' && (
        <div className="bug-plex-inner">
          <span className="bug-eclipse-ring" aria-hidden="true" />
          <span className="bug-plex-text">SOLARPLEX</span>
        </div>
      )}

      {channel.id === 'ray-action' && (
        <div className="bug-action-inner">
          <span className="bug-action-dot" aria-hidden="true" />
          <span>RAY//ACT</span>
        </div>
      )}

      {channel.id === 'ray-holiday' && (
        <div className="bug-holiday-inner">
          <svg className="bug-holiday-icon" viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="25" r="10" fill="#ffd447" />
            <path d="M12 19 C15 7, 30 6, 36 14 L32 19 Z" fill="#e63946" />
            <rect x="11" y="17" width="22" height="4" rx="2" fill="#ffffff" />
            <circle cx="37" cy="14" r="3" fill="#ffffff" />
          </svg>
          <div className="bug-holiday-text">
            <span>RayTV</span>
            <small>❄ HOLIDAY</small>
          </div>
        </div>
      )}
    </div>
  );
}
