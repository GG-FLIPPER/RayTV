import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { MediaItem } from '../../types/broadcast';
import { LoadingMinigame } from './LoadingMinigame';

interface YTPlayerInstance {
  destroy: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  playVideo: () => void;
  getPlayerState?: () => number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
        onStateChange?: (event: {
          target: YTPlayerInstance;
          data: number;
        }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('YouTube IFrame API load timeout'));
    }, 6500);

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      if (prevCallback) prevCallback();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API unavailable'));
      }
    };

    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Failed to load YouTube IFrame script'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface DualVideoPlayerProps {
  program: MediaItem;
  targetSeekSec: number;
  isMuted: boolean;
  volume: number; // 0..100
  isHiddenByBumper: boolean;
  isPoweredOn: boolean;
  onStreamFailed?: (programId: string) => void;
}

export function DualVideoPlayer({
  program,
  targetSeekSec,
  isMuted,
  volume,
  isHiddenByBumper,
  isPoweredOn,
  onStreamFailed,
}: DualVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytWrapperRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const latestSeekRef = useRef(targetSeekSec);
  const latestMutedRef = useRef(isMuted);
  const latestVolumeRef = useRef(volume);
  const latestHiddenRef = useRef(isHiddenByBumper);

  const [useFallbackArchive, setUseFallbackArchive] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [needsUserPlay, setNeedsUserPlay] = useState(false);
  const [ytRevealedId, setYtRevealedId] = useState<string | null>(null);

  latestSeekRef.current = targetSeekSec;
  latestMutedRef.current = isMuted;
  latestVolumeRef.current = volume;
  latestHiddenRef.current = isHiddenByBumper;

  useEffect(() => {
    setUseFallbackArchive(false);
    setStreamError(false);
    setIsBuffering(true);
    setNeedsUserPlay(false);
    setYtRevealedId(null);
  }, [program.id]);

  // Auto-skip dead streams cleanly after a brief Stand By notice
  useEffect(() => {
    if (!streamError || !onStreamFailed) return;
    const timer = window.setTimeout(() => {
      onStreamFailed(program.id);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [streamError, program.id, onStreamFailed]);

  const effectiveIsYouTube =
    program.sourceType === 'youtube' && !useFallbackArchive;
  const isYtRevealed = effectiveIsYouTube && ytRevealedId === program.id;
  const archiveUrl =
    program.sourceType === 'archive'
      ? program.src
      : program.fallbackArchiveSrc ?? '';

  // HTML5 <video> lifecycle for Archive.org MP4 streams
  useEffect(() => {
    if (effectiveIsYouTube || !isPoweredOn) return;
    const video = videoRef.current;
    if (!video || !archiveUrl) return;

    const applySeekAndPlay = () => {
      try {
        const desired = latestSeekRef.current;
        if (
          Number.isFinite(video.duration) &&
          video.duration > 0 &&
          Math.abs(video.currentTime - desired) > 3.5
        ) {
          video.currentTime = Math.min(desired, Math.max(0, video.duration - 1));
        }
      } catch {
        // Ignore seek errors before metadata is ready
      }
      video.muted = latestMutedRef.current || isHiddenByBumper;
      video.volume = Math.max(0, Math.min(1, latestVolumeRef.current / 100));
      void video.play().catch(() => {});
    };

    const handleLoadedMetadata = () => {
      setIsBuffering(false);
      applySeekAndPlay();
    };
    const handleCanPlay = () => {
      setIsBuffering(false);
      setStreamError(false);
    };
    const handleWaiting = () => setIsBuffering(true);
    const handlePlaying = () => {
      setIsBuffering(false);
      setStreamError(false);
    };
    const handleError = () => {
      setIsBuffering(false);
      setStreamError(true);
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('error', handleError);

    if (video.readyState >= 1) {
      applySeekAndPlay();
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('error', handleError);
    };
  }, [archiveUrl, effectiveIsYouTube, isPoweredOn, isHiddenByBumper]);

  // Sync mute, volume, and drift for Archive HTML5 <video>
  useEffect(() => {
    if (effectiveIsYouTube || !isPoweredOn) return;
    const video = videoRef.current;
    if (!video) return;

    video.muted = isMuted || isHiddenByBumper;
    video.volume = Math.max(0, Math.min(1, volume / 100));

    if (
      video.readyState >= 2 &&
      Number.isFinite(video.duration) &&
      video.duration > 0 &&
      Math.abs(video.currentTime - targetSeekSec) > 4.2
    ) {
      try {
        video.currentTime = Math.min(
          targetSeekSec,
          Math.max(0, video.duration - 1)
        );
      } catch {
        // Ignore transient seek errors
      }
    }
  }, [
    effectiveIsYouTube,
    isMuted,
    volume,
    targetSeekSec,
    isHiddenByBumper,
    isPoweredOn,
  ]);

  // YouTube IFrame Player API lifecycle (imperative child host to avoid React removeChild collisions)
  useEffect(() => {
    if (!effectiveIsYouTube || !isPoweredOn) return;
    const wrapper = ytWrapperRef.current;
    if (!wrapper) return;

    let cancelled = false;
    let autoplayCheckTimer: number | null = null;
    let revealTimer: number | null = null;
    let revealedForInstance = false;

    const clearRevealTimer = () => {
      if (revealTimer !== null) {
        window.clearTimeout(revealTimer);
        revealTimer = null;
      }
    };

    setIsBuffering(true);
    setNeedsUserPlay(false);
    setYtRevealedId(null);

    wrapper.innerHTML = '';
    const mountDiv = document.createElement('div');
    mountDiv.className = 'yt-host-mount';
    wrapper.appendChild(mountDiv);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const playerVars: Record<string, string | number> = {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          mute: 1,
          origin: window.location.origin,
        };
        if (!program.isLive) {
          playerVars.start = Math.max(0, Math.floor(latestSeekRef.current));
        }

        const player = new YT.Player(mountDiv, {
          videoId: program.src,
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: (evt) => {
              if (cancelled) return;
              const p = evt.target;
              ytPlayerRef.current = p;
              p.setVolume(latestVolumeRef.current);
              p.mute();
              p.playVideo();
              const iframe = wrapper.querySelector('iframe');
              if (iframe) {
                iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
                iframe.title = `YouTube player: ${program.title}`;
              }
              autoplayCheckTimer = window.setTimeout(() => {
                if (cancelled || p.getPlayerState?.() === 1) return;
                if (p.getPlayerState?.() === 3) return;
                clearRevealTimer();
                setYtRevealedId(null);
                setIsBuffering(false);
                setNeedsUserPlay(true);
              }, 4500);
            },
            onStateChange: ({ target, data }) => {
              if (cancelled) return;
              if (data === 1) {
                if (autoplayCheckTimer !== null) {
                  window.clearTimeout(autoplayCheckTimer);
                  autoplayCheckTimer = null;
                }
                setNeedsUserPlay(false);
                setStreamError(false);

                const revealNow = () => {
                  if (cancelled) return;
                  revealedForInstance = true;
                  revealTimer = null;
                  target.setVolume(latestVolumeRef.current);
                  if (latestMutedRef.current || latestHiddenRef.current) {
                    target.mute();
                  } else {
                    target.unMute();
                  }
                  setYtRevealedId(program.id);
                  setIsBuffering(false);
                };

                if (revealedForInstance) {
                  revealNow();
                } else if (revealTimer === null) {
                  // Hold behind RayTV tuning slate while YouTube's initial title/play chrome fades out
                  revealTimer = window.setTimeout(revealNow, 1450);
                }
              } else if (data === 3) {
                clearRevealTimer();
                revealedForInstance = false;
                setNeedsUserPlay(false);
                setYtRevealedId(null);
                setIsBuffering(true);
              } else if (data === 0 || data === 2 || data === -1) {
                clearRevealTimer();
                revealedForInstance = false;
                setYtRevealedId(null);
                setIsBuffering(true);
                if (data === 0 && !program.isLive) {
                  try {
                    target.mute();
                    target.seekTo(0, true);
                    target.playVideo();
                  } catch {
                    // Ignore transient replay errors
                  }
                }
              }
            },
            onError: () => {
              if (cancelled) return;
              clearRevealTimer();
              if (autoplayCheckTimer !== null) {
                window.clearTimeout(autoplayCheckTimer);
              }
              setYtRevealedId(null);
              if (program.fallbackArchiveSrc) {
                setUseFallbackArchive(true);
              } else {
                setStreamError(true);
                setIsBuffering(false);
              }
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (cancelled) return;
        clearRevealTimer();
        setYtRevealedId(null);
        if (program.fallbackArchiveSrc) {
          setUseFallbackArchive(true);
        } else {
          setStreamError(true);
          setIsBuffering(false);
        }
      });

    return () => {
      cancelled = true;
      clearRevealTimer();
      if (autoplayCheckTimer !== null) {
        window.clearTimeout(autoplayCheckTimer);
      }
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      ytPlayerRef.current = null;
      if (wrapper) {
        wrapper.innerHTML = '';
      }
    };
  }, [
    effectiveIsYouTube,
    program.id,
    program.src,
    program.isLive,
    program.fallbackArchiveSrc,
    isPoweredOn,
  ]);

  // Sync mute, volume, and drift for YouTube Player (skip seek drift on live streams or while concealed)
  useEffect(() => {
    if (!effectiveIsYouTube || !isPoweredOn) return;
    const player = ytPlayerRef.current;
    if (!player) return;

    try {
      player.setVolume(volume);
      if (isMuted || isHiddenByBumper || !isYtRevealed) {
        player.mute();
      } else {
        player.unMute();
      }
      if (!program.isLive && isYtRevealed) {
        const current = player.getCurrentTime?.();
        if (
          typeof current === 'number' &&
          Number.isFinite(current) &&
          Math.abs(current - targetSeekSec) > 7.0
        ) {
          player.seekTo(Math.max(0, Math.floor(targetSeekSec)), true);
        }
      }
    } catch {
      // Player may still be initializing
    }
  }, [
    effectiveIsYouTube,
    isYtRevealed,
    program.isLive,
    isMuted,
    volume,
    targetSeekSec,
    isHiddenByBumper,
    isPoweredOn,
  ]);

  const handleYouTubeStart = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const player = ytPlayerRef.current;
    if (!player) return;
    setNeedsUserPlay(false);
    setYtRevealedId(null);
    setIsBuffering(true);
    player.mute();
    player.playVideo();
  };

  if (!isPoweredOn) {
    return null;
  }

  const showTuningSlate =
    (isBuffering || (effectiveIsYouTube && !isYtRevealed)) &&
    !needsUserPlay &&
    !isHiddenByBumper &&
    !streamError;

  return (
    <div className="dual-video-layer" aria-label={`Now playing ${program.title}`}>
      {effectiveIsYouTube ? (
        <div
          ref={ytWrapperRef}
          className={`yt-host-wrapper ${
            isYtRevealed ? 'is-revealed' : 'is-concealed'
          }`}
        />
      ) : (
        <video
          key={archiveUrl}
          ref={videoRef}
          className="broadcast-video-el"
          src={archiveUrl}
          autoPlay
          playsInline
          muted={isMuted || isHiddenByBumper}
        />
      )}

      {showTuningSlate && (
        <div className="tuning-slate">
          <div className="tuning-sun-spinner" aria-hidden="true" />
          <div className="tuning-text">TUNING RAYTV SATELLITE FEED...</div>
          <div className="tuning-sub">{program.title}</div>
          <LoadingMinigame />
        </div>
      )}

      {needsUserPlay && effectiveIsYouTube && !isHiddenByBumper && !streamError && (
        <div className="youtube-start-slate">
          <div className="youtube-start-copy">
            Your browser paused automatic playback.
          </div>
          <button
            type="button"
            className="youtube-start-button"
            onClick={handleYouTubeStart}
          >
            ▶ START CHANNEL
          </button>
        </div>
      )}

      {streamError && !isHiddenByBumper && (
        <div className="standby-slate">
          <div className="standby-bars" aria-hidden="true">
            <span style={{ background: '#f5f5f5' }} />
            <span style={{ background: '#ffd400' }} />
            <span style={{ background: '#00d9e8' }} />
            <span style={{ background: '#28c74f' }} />
            <span style={{ background: '#d834c8' }} />
            <span style={{ background: '#eb2f2f' }} />
            <span style={{ background: '#2244dd' }} />
          </div>
          <div className="standby-card">
            <div className="standby-sun">☀</div>
            <div className="standby-heading">PLEASE STAND BY</div>
            <div className="standby-sub">
              Re-acquiring archival signal for &ldquo;{program.title}&rdquo;.
              Try flipping channels or check network access to archive.org.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
