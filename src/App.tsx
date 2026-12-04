import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHANNELS, getChannelById } from './data/channels';
import type { ShowSeed } from './data/showLineup';
import {
  buildDailyChannelLineup,
  clearDiscoveryCache,
  getLocalDaySeed,
  runFullDiscovery,
  saveCachedDiscovery,
  type DiscoveryProgress,
  type DiscoverySnapshot,
} from './services/discovery/dailyProgrammer';
import { normalize } from './services/discovery/text';
import {
  appendSlot,
  computeManualOffsetToAirSlotNow,
  createDefaultChannelConfig,
  createDefaultProgrammeConfigMap,
  ensureCustomQueue,
  insertSlotNext,
  moveSlot,
  removeSlot,
  type ProgrammeConfigMap,
} from './services/programmeStore';
import {
  getActiveSlot,
  getVisibleChannels,
  resolveSafeChannelId,
} from './services/scheduleEngine';
import { soundEffects } from './services/soundEffects';
import { BroadcastViewport } from './components/player/BroadcastViewport';
import { SkeuomorphicTvShell } from './components/shells/SkeuomorphicTvShell';
import { ModernUiShell } from './components/shells/ModernUiShell';
import { EpgModal } from './components/guide/EpgModal';
import { ProgramInfoBanner } from './components/guide/ProgramInfoBanner';
import { ProgrammeEditorModal } from './components/programme/ProgrammeEditorModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { AdminLoginModal } from './components/settings/AdminLoginModal';
import {
  fetchAdminSession,
  fetchApiStatus,
  fetchDiscovery,
  fetchProgramme,
  saveDiscovery,
  saveProgramme,
  signOutAdmin,
} from './services/siteApi';
import {
  DEFAULT_SETTINGS,
  type ChannelId,
  type MediaItem,
  type RayTVSettings,
} from './types/broadcast';

const SETTINGS_STORAGE_KEY = 'raytv_settings_v1';

function loadInitialSettings(): RayTVSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const stored = JSON.parse(raw) as Record<string, unknown>;
    const allowedSettings = Object.fromEntries(
      Object.keys(DEFAULT_SETTINGS)
        .filter((key) => key in stored)
        .map((key) => [key, stored[key]])
    ) as Partial<RayTVSettings>;
    if ('youtubeApiKey' in stored || 'tmdbApiKey' in stored) {
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({ ...DEFAULT_SETTINGS, ...allowedSettings })
      );
    }
    return {
      ...DEFAULT_SETTINGS,
      ...allowedSettings,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App() {
  const [settings, setSettings] = useState<RayTVSettings>(loadInitialSettings);
  const [programmeConfigs, setProgrammeConfigs] =
    useState<ProgrammeConfigMap>(createDefaultProgrammeConfigMap);
  const [discoverySnapshot, setDiscoverySnapshot] =
    useState<DiscoverySnapshot>({ byShow: {}, playlistByChannel: {} });
  const [programmeLoaded, setProgrammeLoaded] = useState(false);
  const [siteApiError, setSiteApiError] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState({
    youtubeConfigured: false,
    tmdbConfigured: false,
  });
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryProgress, setDiscoveryProgress] =
    useState<DiscoveryProgress | null>(null);
  const [discoveryRunNonce, setDiscoveryRunNonce] = useState(0);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());

  const [activeChannelId, setActiveChannelId] = useState<ChannelId>('ray-prime');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isPoweredOn, setIsPoweredOn] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [volume, setVolume] = useState(75);

  const [isStaticBurst, setIsStaticBurst] = useState(false);
  const [manualBumperActive, setManualBumperActive] = useState(false);
  const [manualUpNextActive, setManualUpNextActive] = useState(false);
  const [showChannelOsd, setShowChannelOsd] = useState(true);
  const [showVolumeOsd, setShowVolumeOsd] = useState(false);

  const [guideOpen, setGuideOpen] = useState(false);
  const [programmeOpen, setProgrammeOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tmdbRefreshNonce, setTmdbRefreshNonce] = useState(0);

  const staticTimerRef = useRef<number | null>(null);
  const chOsdTimerRef = useRef<number | null>(null);
  const volOsdTimerRef = useRef<number | null>(null);
  const bumperTimerRef = useRef<number | null>(null);
  const upNextTimerRef = useRef<number | null>(null);
  const lastScheduledBumperKeyRef = useRef<string>('');
  const configsRef = useRef(programmeConfigs);
  const snapshotRef = useRef(discoverySnapshot);
  configsRef.current = programmeConfigs;
  snapshotRef.current = discoverySnapshot;

  // Persist settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchProgramme(),
      fetchDiscovery(),
      fetchAdminSession(),
      fetchApiStatus(),
    ])
      .then(([programme, discovery, authenticated, status]) => {
        if (!active) return;
        setProgrammeConfigs(programme);
        setDiscoverySnapshot(discovery);
        setIsAdmin(authenticated);
        setApiStatus(status);
        setProgrammeLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setSiteApiError(
          'Shared programme services are unavailable. The public site needs its server API to load shared settings and secure programme edits.'
        );
      });
    return () => {
      active = false;
    };
  }, []);

  // Only an authenticated administrator can persist the shared programme.
  useEffect(() => {
    if (!programmeLoaded || !isAdmin) return;
    void saveProgramme(programmeConfigs).catch(() => {
      setSiteApiError(
        'The shared programme could not be saved. Check the server connection and sign-in session.'
      );
    });
  }, [programmeConfigs, programmeLoaded, isAdmin]);

  useEffect(() => {
    if (!programmeLoaded || !isAdmin) return;
    void saveDiscovery(discoverySnapshot).catch(() => {
      setSiteApiError(
        'The shared discovery data could not be saved. Check the server connection and sign-in session.'
      );
    });
  }, [discoverySnapshot, programmeLoaded, isAdmin]);

  useEffect(() => {
    if (!programmeLoaded || isAdmin) return;
    const refreshSharedSchedule = () => {
      void Promise.all([fetchProgramme(), fetchDiscovery()])
        .then(([programme, discovery]) => {
          setProgrammeConfigs(programme);
          setDiscoverySnapshot(discovery);
        })
        .catch(() => {
          setSiteApiError('Could not refresh the shared programme.');
        });
    };
    const timer = window.setInterval(refreshSharedSchedule, 30_000);
    return () => window.clearInterval(timer);
  }, [programmeLoaded, isAdmin]);

  // Run background Archive.org + YouTube episode/movie discovery
  useEffect(() => {
    if (!programmeLoaded || !isAdmin) return;
    const hasCachedShows = Object.keys(snapshotRef.current.byShow).length >= 12;
    if (hasCachedShows && discoveryRunNonce === 0) {
      return;
    }

    const controller = new AbortController();
    setIsDiscovering(true);

    void runFullDiscovery(
      configsRef.current,
      settings.customYoutubePlaylists,
      snapshotRef.current,
      (nextSnap, progress) => {
        if (!controller.signal.aborted) {
          setDiscoverySnapshot(nextSnap);
          setDiscoveryProgress(progress);
        }
      },
      controller.signal
    )
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsDiscovering(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    discoveryRunNonce,
    settings.customYoutubePlaylists,
    programmeLoaded,
    isAdmin,
  ]);

  // Recover cleanly if Holiday channel is disabled while watching CH 25
  useEffect(() => {
    const safeId = resolveSafeChannelId(activeChannelId, settings.holidayEnabled);
    if (safeId !== activeChannelId) {
      setActiveChannelId(safeId);
    }
  }, [activeChannelId, settings.holidayEnabled]);

  // 1-second wall-clock linear broadcast ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const daySeedStr = getLocalDaySeed(nowMs);

  // Build active daily lineup for every channel
  const playlistsByChannel = useMemo(() => {
    const out = {} as Record<ChannelId, MediaItem[]>;
    for (const ch of CHANNELS) {
      out[ch.id] = buildDailyChannelLineup(
        ch.id,
        discoverySnapshot,
        programmeConfigs[ch.id],
        daySeedStr,
        brokenIds
      );
    }
    return out;
  }, [discoverySnapshot, programmeConfigs, daySeedStr, brokenIds]);

  const offsetsByChannel = useMemo(() => {
    const out = {} as Record<ChannelId, number>;
    for (const ch of CHANNELS) {
      out[ch.id] = programmeConfigs[ch.id].manualOffsetSec;
    }
    return out;
  }, [programmeConfigs]);

  const discoveredTotalCount = useMemo(() => {
    let count = 0;
    for (const list of Object.values(discoverySnapshot.byShow)) {
      count += list.length;
    }
    for (const list of Object.values(discoverySnapshot.playlistByChannel)) {
      count += list?.length ?? 0;
    }
    return count;
  }, [discoverySnapshot]);

  const visibleChannels = useMemo(
    () => getVisibleChannels(settings.holidayEnabled),
    [settings.holidayEnabled]
  );

  const activeChannel = useMemo(
    () =>
      getChannelById(
        resolveSafeChannelId(activeChannelId, settings.holidayEnabled)
      ),
    [activeChannelId, settings.holidayEnabled]
  );

  const slot = useMemo(
    () =>
      getActiveSlot(
        activeChannel,
        nowMs,
        playlistsByChannel[activeChannel.id],
        offsetsByChannel[activeChannel.id]
      ),
    [activeChannel, nowMs, playlistsByChannel, offsetsByChannel]
  );

  // Trigger channel bumper jingle automatically when entering a scheduled bumper slot
  useEffect(() => {
    if (!isPoweredOn || isMuted || !slot.isPlayingBumper) return;
    const key = `${activeChannel.id}:${slot.slotStartMs}`;
    if (lastScheduledBumperKeyRef.current !== key) {
      lastScheduledBumperKeyRef.current = key;
      soundEffects.playBumperJingle(
        activeChannel.id,
        settings.soundEffectsEnabled,
        volume / 100
      );
    }
  }, [
    isPoweredOn,
    isMuted,
    slot.isPlayingBumper,
    slot.slotStartMs,
    activeChannel.id,
    settings.soundEffectsEnabled,
    volume,
  ]);

  const flashChannelOsd = useCallback(() => {
    setShowChannelOsd(true);
    if (chOsdTimerRef.current) window.clearTimeout(chOsdTimerRef.current);
    chOsdTimerRef.current = window.setTimeout(() => {
      setShowChannelOsd(false);
    }, 3200);
  }, []);

  const flashVolumeOsd = useCallback(() => {
    setShowVolumeOsd(true);
    if (volOsdTimerRef.current) window.clearTimeout(volOsdTimerRef.current);
    volOsdTimerRef.current = window.setTimeout(() => {
      setShowVolumeOsd(false);
    }, 2400);
  }, []);

  const triggerStaticBurst = useCallback(() => {
    setIsStaticBurst(true);
    if (staticTimerRef.current) window.clearTimeout(staticTimerRef.current);
    staticTimerRef.current = window.setTimeout(() => {
      setIsStaticBurst(false);
    }, 210);
  }, []);

  useEffect(() => {
    flashChannelOsd();
  }, [flashChannelOsd]);

  const handleUpdateSettings = useCallback((patch: Partial<RayTVSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleOpenProgrammeEditor = useCallback(() => {
    if (!programmeLoaded) return;
    if (isAdmin) {
      setProgrammeOpen(true);
    } else {
      setLoginOpen(true);
    }
  }, [isAdmin, programmeLoaded]);

  const handleAdminSignOut = useCallback(async () => {
    try {
      await signOutAdmin();
      setIsAdmin(false);
      setProgrammeOpen(false);
    } catch {
      setSiteApiError('Could not sign out. Check the server connection.');
    }
  }, []);

  const handleStreamFailed = useCallback((programId: string) => {
    setBrokenIds((prev) => {
      if (prev.has(programId)) return prev;
      const next = new Set(prev);
      next.add(programId);
      return next;
    });
  }, []);

  const handleRescanSources = useCallback(() => {
    clearDiscoveryCache();
    setBrokenIds(new Set());
    setDiscoveryRunNonce((n) => n + 1);
  }, []);

  const handleUnmute = useCallback(() => {
    soundEffects.unlock();
    setIsMuted(false);
    soundEffects.playButtonClick(settings.soundEffectsEnabled, volume / 100);
    flashVolumeOsd();
  }, [settings.soundEffectsEnabled, volume, flashVolumeOsd]);

  const handleMuteToggle = useCallback(() => {
    soundEffects.unlock();
    setIsMuted((prev) => {
      const next = !prev;
      if (!next) {
        soundEffects.playButtonClick(settings.soundEffectsEnabled, volume / 100);
      }
      return next;
    });
    flashVolumeOsd();
  }, [settings.soundEffectsEnabled, volume, flashVolumeOsd]);

  const handlePowerToggle = useCallback(() => {
    soundEffects.unlock();
    setIsPoweredOn((prev) => {
      const next = !prev;
      soundEffects.playPowerToggle(
        next,
        settings.soundEffectsEnabled,
        volume / 100
      );
      if (next) {
        flashChannelOsd();
      }
      return next;
    });
  }, [settings.soundEffectsEnabled, volume, flashChannelOsd]);

  const handleSelectChannel = useCallback(
    (nextId: ChannelId) => {
      soundEffects.unlock();
      if (!isPoweredOn) setIsPoweredOn(true);
      setManualBumperActive(false);
      setManualUpNextActive(false);
      setActiveChannelId(nextId);
      triggerStaticBurst();
      flashChannelOsd();
      if (!isMuted) {
        soundEffects.playChannelStatic(
          settings.soundEffectsEnabled,
          volume / 100
        );
      }
    },
    [
      isPoweredOn,
      isMuted,
      settings.soundEffectsEnabled,
      volume,
      triggerStaticBurst,
      flashChannelOsd,
    ]
  );

  const handleChannelStep = useCallback(
    (delta: 1 | -1) => {
      const idx = visibleChannels.findIndex((c) => c.id === activeChannel.id);
      const nextIdx =
        (idx + delta + visibleChannels.length) % visibleChannels.length;
      handleSelectChannel(visibleChannels[nextIdx].id);
    },
    [visibleChannels, activeChannel.id, handleSelectChannel]
  );

  const handleVolumeStep = useCallback(
    (delta: number) => {
      soundEffects.unlock();
      setIsMuted(false);
      setVolume((prev) => {
        const next = Math.max(0, Math.min(100, prev + delta));
        soundEffects.playButtonClick(settings.soundEffectsEnabled, next / 100);
        return next;
      });
      flashVolumeOsd();
    },
    [settings.soundEffectsEnabled, flashVolumeOsd]
  );

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      soundEffects.unlock();
      setVolume(nextVol);
      setIsMuted(nextVol === 0);
      flashVolumeOsd();
    },
    [flashVolumeOsd]
  );

  const handlePreviewBumper = useCallback(() => {
    soundEffects.unlock();
    if (!isPoweredOn) setIsPoweredOn(true);
    setManualUpNextActive(false);
    setManualBumperActive(true);
    if (!isMuted) {
      soundEffects.playBumperJingle(
        activeChannel.id,
        settings.soundEffectsEnabled,
        volume / 100
      );
    }
    if (bumperTimerRef.current) window.clearTimeout(bumperTimerRef.current);
    bumperTimerRef.current = window.setTimeout(() => {
      setManualBumperActive(false);
    }, 8000);
  }, [
    isPoweredOn,
    isMuted,
    activeChannel.id,
    settings.soundEffectsEnabled,
    volume,
  ]);

  const handlePreviewUpNext = useCallback(() => {
    soundEffects.unlock();
    if (!isPoweredOn) setIsPoweredOn(true);
    setManualBumperActive(false);
    if (!settings.upNextEnabled) {
      handleUpdateSettings({ upNextEnabled: true });
    }
    setManualUpNextActive((prev) => {
      const next = !prev;
      if (upNextTimerRef.current) window.clearTimeout(upNextTimerRef.current);
      if (next) {
        upNextTimerRef.current = window.setTimeout(() => {
          setManualUpNextActive(false);
        }, 8500);
      }
      return next;
    });
    soundEffects.playButtonClick(settings.soundEffectsEnabled, volume / 100);
  }, [
    isPoweredOn,
    settings.upNextEnabled,
    settings.soundEffectsEnabled,
    volume,
    handleUpdateSettings,
  ]);

  // === Daily Programme Director handlers ===
  const handleAirSlotNow = useCallback(
    (channelId: ChannelId, slotIndex: number) => {
      const ch = getChannelById(channelId);
      const playlist = playlistsByChannel[channelId] ?? [];
      const newOffset = computeManualOffsetToAirSlotNow(
        ch,
        playlist,
        slotIndex,
        Date.now()
      );
      setProgrammeConfigs((prev) => ({
        ...prev,
        [channelId]: {
          ...prev[channelId],
          manualOffsetSec: newOffset,
        },
      }));
      handleSelectChannel(channelId);
      setProgrammeOpen(false);
    },
    [playlistsByChannel, handleSelectChannel]
  );

  const handleMoveSlot = useCallback(
    (channelId: ChannelId, slotIndex: number, dir: -1 | 1) => {
      setProgrammeConfigs((prev) => {
        const cfg = prev[channelId];
        const base = ensureCustomQueue(cfg, playlistsByChannel[channelId] ?? []);
        const nextQueue = moveSlot(base, slotIndex, dir);
        return {
          ...prev,
          [channelId]: {
            ...cfg,
            mode: 'custom',
            customQueue: nextQueue,
          },
        };
      });
    },
    [playlistsByChannel]
  );

  const handleRemoveSlot = useCallback(
    (channelId: ChannelId, slotIndex: number) => {
      setProgrammeConfigs((prev) => {
        const cfg = prev[channelId];
        const base = ensureCustomQueue(cfg, playlistsByChannel[channelId] ?? []);
        if (base.length <= 1) return prev;
        const nextQueue = removeSlot(base, slotIndex);
        return {
          ...prev,
          [channelId]: {
            ...cfg,
            mode: 'custom',
            customQueue: nextQueue,
          },
        };
      });
    },
    [playlistsByChannel]
  );

  const handleAddItemsToChannel = useCallback(
    (channelId: ChannelId, items: MediaItem[], position: 'next' | 'end') => {
      if (items.length === 0) return;
      setProgrammeConfigs((prev) => {
        const cfg = prev[channelId];
        const effective = playlistsByChannel[channelId] ?? [];
        let nextQueue = ensureCustomQueue(cfg, effective);
        const currentActive = getActiveSlot(
          getChannelById(channelId),
          Date.now(),
          nextQueue,
          cfg.manualOffsetSec
        );
        const activeIdx = nextQueue.findIndex(
          (p) => p.id === currentActive.program.id
        );
        for (const item of items) {
          // Ensure unique ID if same episode added twice
          const uniqueItem = nextQueue.some((p) => p.id === item.id)
            ? { ...item, id: `${item.id}#${Date.now().toString(36)}` }
            : item;
          nextQueue =
            position === 'next'
              ? insertSlotNext(nextQueue, activeIdx, uniqueItem)
              : appendSlot(nextQueue, uniqueItem);
        }
        return {
          ...prev,
          [channelId]: {
            ...cfg,
            mode: 'custom',
            customQueue: nextQueue,
          },
        };
      });
    },
    [playlistsByChannel]
  );

  const handleToggleShowSeed = useCallback(
    (channelId: ChannelId, showTitle: string) => {
      const key = normalize(showTitle);
      setProgrammeConfigs((prev) => {
        const cfg = prev[channelId];
        const exists = cfg.disabledShows.map(normalize).includes(key);
        const nextDisabled = exists
          ? cfg.disabledShows.filter((s) => normalize(s) !== key)
          : [...cfg.disabledShows, showTitle];
        return {
          ...prev,
          [channelId]: {
            ...cfg,
            mode: 'auto',
            disabledShows: nextDisabled,
          },
        };
      });
    },
    []
  );

  const handleAddExtraShowSeed = useCallback(
    (channelId: ChannelId, seed: ShowSeed, discoveredItems: MediaItem[]) => {
      const key = normalize(seed.title);
      if (discoveredItems.length > 0) {
        setDiscoverySnapshot((prev) => {
          const next: DiscoverySnapshot = {
            ...prev,
            byShow: { ...prev.byShow, [key]: discoveredItems },
          };
          saveCachedDiscovery(next);
          return next;
        });
      }
      setProgrammeConfigs((prev) => {
        const cfg = prev[channelId];
        const already = cfg.extraShows.some((s) => normalize(s.title) === key);
        return {
          ...prev,
          [channelId]: {
            ...cfg,
            mode: 'auto',
            disabledShows: cfg.disabledShows.filter((s) => normalize(s) !== key),
            extraShows: already ? cfg.extraShows : [...cfg.extraShows, seed],
          },
        };
      });
    },
    []
  );

  const handleRemoveExtraShowSeed = useCallback(
    (channelId: ChannelId, showTitle: string) => {
      const key = normalize(showTitle);
      setProgrammeConfigs((prev) => ({
        ...prev,
        [channelId]: {
          ...prev[channelId],
          extraShows: prev[channelId].extraShows.filter(
            (s) => normalize(s.title) !== key
          ),
        },
      }));
    },
    []
  );

  const handleShuffleChannel = useCallback((channelId: ChannelId) => {
    setProgrammeConfigs((prev) => {
      const cfg = prev[channelId];
      return {
        ...prev,
        [channelId]: {
          ...cfg,
          mode: 'auto',
          manualOffsetSec: 0,
          shuffleNonce: cfg.shuffleNonce + 1,
        },
      };
    });
  }, []);

  const handleResetChannelToAuto = useCallback((channelId: ChannelId) => {
    setProgrammeConfigs((prev) => ({
      ...prev,
      [channelId]: createDefaultChannelConfig(),
    }));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          handleChannelStep(1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          handleChannelStep(-1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          handleVolumeStep(10);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          handleVolumeStep(-10);
          break;
        case 'm':
        case 'M':
          handleMuteToggle();
          break;
        case 'g':
        case 'G':
          setGuideOpen((prev) => !prev);
          break;
        case 'p':
        case 'P':
          if (programmeOpen) setProgrammeOpen(false);
          else handleOpenProgrammeEditor();
          break;
        case 'i':
        case 'I':
          setInfoOpen((prev) => !prev);
          break;
        case 'b':
        case 'B':
          handlePreviewBumper();
          break;
        case 'n':
        case 'N':
          handlePreviewUpNext();
          break;
        case 's':
        case 'S':
          setSettingsOpen((prev) => !prev);
          break;
        case 'Escape':
          setGuideOpen(false);
          setProgrammeOpen(false);
          setSettingsOpen(false);
          setInfoOpen(false);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleChannelStep,
    handleVolumeStep,
    handleMuteToggle,
    handleOpenProgrammeEditor,
    handlePreviewBumper,
    handlePreviewUpNext,
    programmeOpen,
  ]);

  const viewportElement = (
    <BroadcastViewport
      channel={activeChannel}
      slot={slot}
      settings={settings}
      isPoweredOn={isPoweredOn}
      isMuted={isMuted}
      volume={volume}
      isStaticBurst={isStaticBurst}
      manualBumperActive={manualBumperActive}
      manualUpNextActive={manualUpNextActive}
      showChannelOsd={showChannelOsd}
      showVolumeOsd={showVolumeOsd}
      tmdbRefreshNonce={tmdbRefreshNonce}
      onUnmute={handleUnmute}
      onSkipBumperPreview={() => setManualBumperActive(false)}
      onPowerOn={handlePowerToggle}
      onStreamFailed={handleStreamFailed}
    />
  );

  return (
    <div className={`raytv-root mode-${settings.uiMode}`}>
      {settings.uiMode === 'skeuomorphic' ? (
        <SkeuomorphicTvShell
          channels={visibleChannels}
          activeChannel={activeChannel}
          slot={slot}
          nowMs={nowMs}
          settings={settings}
          isPoweredOn={isPoweredOn}
          isMuted={isMuted}
          viewport={viewportElement}
          onPowerToggle={handlePowerToggle}
          onMuteToggle={handleMuteToggle}
          onSelectChannel={handleSelectChannel}
          onChannelStep={handleChannelStep}
          onVolumeStep={handleVolumeStep}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenProgrammeEditor={handleOpenProgrammeEditor}
          onToggleInfo={() => setInfoOpen((prev) => !prev)}
          onPreviewBumper={handlePreviewBumper}
          onPreviewUpNext={handlePreviewUpNext}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : (
        <ModernUiShell
          channels={visibleChannels}
          activeChannel={activeChannel}
          slot={slot}
          nowMs={nowMs}
          settings={settings}
          isMuted={isMuted}
          volume={volume}
          viewport={viewportElement}
          onMuteToggle={handleMuteToggle}
          onVolumeChange={handleVolumeChange}
          onSelectChannel={handleSelectChannel}
          onChannelStep={handleChannelStep}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenProgrammeEditor={handleOpenProgrammeEditor}
          onToggleInfo={() => setInfoOpen((prev) => !prev)}
          onPreviewBumper={handlePreviewBumper}
          onPreviewUpNext={handlePreviewUpNext}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      <ProgramInfoBanner
        open={infoOpen}
        channel={activeChannel}
        slot={slot}
        uiMode={settings.uiMode}
        tmdbRefreshNonce={tmdbRefreshNonce}
        onClose={() => setInfoOpen(false)}
      />

      <EpgModal
        open={guideOpen}
        channels={visibleChannels}
        activeChannelId={activeChannel.id}
        nowMs={nowMs}
        uiMode={settings.uiMode}
        tmdbRefreshNonce={tmdbRefreshNonce}
        playlistsByChannel={playlistsByChannel}
        offsetsByChannel={offsetsByChannel}
        onSelectChannel={handleSelectChannel}
        onOpenProgrammeEditor={handleOpenProgrammeEditor}
        onClose={() => setGuideOpen(false)}
      />

      <ProgrammeEditorModal
        open={programmeOpen}
        channels={visibleChannels}
        activeChannelId={activeChannel.id}
        nowMs={nowMs}
        uiMode={settings.uiMode}
        configs={programmeConfigs}
        playlistsByChannel={playlistsByChannel}
        discoverySnapshot={discoverySnapshot}
        isDiscovering={isDiscovering}
        discoveryProgress={discoveryProgress}
        onAirSlotNow={handleAirSlotNow}
        onMoveSlot={handleMoveSlot}
        onRemoveSlot={handleRemoveSlot}
        onAddItemsToChannel={handleAddItemsToChannel}
        onToggleShowSeed={handleToggleShowSeed}
        onAddExtraShowSeed={handleAddExtraShowSeed}
        onRemoveExtraShowSeed={handleRemoveExtraShowSeed}
        onShuffleChannel={handleShuffleChannel}
        onResetChannelToAuto={handleResetChannelToAuto}
        onRescanSources={handleRescanSources}
        onClose={() => setProgrammeOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        discoveredCount={discoveredTotalCount}
        isDiscovering={isDiscovering}
        isAdmin={isAdmin}
        apiStatus={apiStatus}
        onUpdateSettings={handleUpdateSettings}
        onRefreshTmdb={() => setTmdbRefreshNonce((n) => n + 1)}
        onRescanDiscovery={handleRescanSources}
        onOpenProgrammeEditor={handleOpenProgrammeEditor}
        onSignOut={() => void handleAdminSignOut()}
        onClose={() => setSettingsOpen(false)}
      />
      <AdminLoginModal
        open={loginOpen}
        onSuccess={() => {
          setIsAdmin(true);
          setLoginOpen(false);
          setSiteApiError('');
          setProgrammeOpen(true);
        }}
        onClose={() => setLoginOpen(false)}
      />
      {siteApiError && (
        <div className="site-api-error" role="status">
          {siteApiError}
        </div>
      )}
    </div>
  );
}

export default App;
