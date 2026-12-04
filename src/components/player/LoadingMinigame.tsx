import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';

const SIGNAL_POSITIONS = [
  { left: '12%', top: '30%' },
  { left: '48%', top: '62%' },
  { left: '82%', top: '28%' },
  { left: '28%', top: '72%' },
  { left: '70%', top: '66%' },
  { left: '58%', top: '22%' },
];

const SIGNALS_TO_CATCH = 5;

export function LoadingMinigame() {
  const [score, setScore] = useState(0);
  const [positionIndex, setPositionIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPositionIndex((current) => (current + 1) % SIGNAL_POSITIONS.length);
    }, 1100);
    return () => window.clearInterval(timer);
  }, []);

  const catchSignal = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setScore((current) => Math.min(SIGNALS_TO_CATCH, current + 1));
  };

  return (
    <div
      className="loading-minigame"
      aria-label="Signal Catcher mini-game"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="loading-minigame-heading">
        SIGNAL CATCHER <span>{score}/{SIGNALS_TO_CATCH}</span>
      </div>
      {score < SIGNALS_TO_CATCH ? (
        <div className="loading-minigame-arena">
          <button
            type="button"
            className="loading-minigame-target"
            style={SIGNAL_POSITIONS[positionIndex]}
            onClick={catchSignal}
            aria-label="Catch the moving signal"
          >
            ✦
          </button>
        </div>
      ) : (
        <div className="loading-minigame-win" role="status">
          Signal caught! The show is tuning in.
        </div>
      )}
      <div className="loading-minigame-instruction">
        {score < SIGNALS_TO_CATCH
          ? 'Tap the moving star while the picture loads'
          : 'Nice catch!'}
      </div>
    </div>
  );
}
