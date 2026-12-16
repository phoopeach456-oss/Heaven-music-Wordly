import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Download,
  FolderHeart,
  Home,
  Loader2,
  Mic2,
  Moon,
  Pause,
  Play,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  Sun,
  Timer,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { ArtworkImage } from './components/ArtworkImage';
import { DesktopTitlebar } from './components/DesktopTitlebar';
import { ExplicitBadge } from './components/ExplicitBadge';
import { FullPlayerModal } from './components/FullPlayerModal';
import { MarqueeText } from './components/MarqueeText';
import { AccountView } from './components/views/AccountView';
import { ArtistsView } from './components/views/ArtistsView';
import { BrowseView } from './components/views/BrowseView';
import { LibraryView } from './components/views/LibraryView';
import { ListenNowView } from './components/views/ListenNowView';
import { SettingsView } from './components/views/SettingsView';
import { useAppUpdater } from './hooks/useAppUpdater';
import { useDualDeckPlayer } from './hooks/useDualDeckPlayer';
import { useLibrary } from './hooks/useLibrary';
import { usePageVisibility } from './hooks/usePageVisibility';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useTrackAccentColor } from './hooks/useTrackAccentColor';
import { type AppLanguage, LanguageProvider, useI18n } from './i18n/useTranslation';
import type {
  AnimationLevel,
  AppTab,
  ArtistSummary,
  LyricTextSize,
  MoodPlaylist,
  PerformancePreference,
  SleepTimerMode,
  ThemeMode,
  TrackItem,
} from './types/music';
import { detectDevicePerformance, resolveEffectivePerformanceTier } from './utils/devicePerformance';

const BATTERY_SAVER_KEY = 'cadence_battery_saver_v1';
const PERFORMANCE_MODE_KEY = 'heaven_performance_mode_v1';
const LYRIC_SIZE_KEY = 'cadence_lyric_size_v1';
const ANIMATION_LEVEL_KEY = 'cadence_animation_level_v1';
const DYNAMIC_THEME_KEY = 'cadence_dynamic_theme_v1';
const LYRIC_NEON_KEY = 'cadence_lyric_neon_v1';
const SHOW_RECENTS_KEY = 'cadence_show_home_recents_v1';
const SHOW_ARTISTS_KEY = 'cadence_show_home_artists_v1';
const THEME_MODE_KEY = 'heaven_theme_mode_v1';
const APP_LANG_KEY = 'heaven_language_v1';

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
  } catch {
    // ignore
  }
  return fallback;
}

function formatCompactTimer(sec: number, lang: AppLanguage): string {
  const m = Math.max(0, Math.ceil(sec / 60));
  return lang === 'en' ? `${m}m` : `${m}น.`;
}

function AppContent({
  themeMode,
  onChangeThemeMode,
}: {
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
}) {
  const { t, lang, setLang } = useI18n();
  const library = useLibrary();

  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [isTimerMenuOpen, setIsTimerMenuOpen] = useState(false);

  const handleStopAfterTrackCompleted = useCallback(() => {
    setSleepTimerMode('off');
    setSleepRemainingSec(null);
  }, []);

  const player = useDualDeckPlayer(library.recordRecentlyPlayed, handleStopAfterTrackCompleted);
  const isVisible = usePageVisibility();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const updater = useAppUpdater();

  const mainRef = useRef<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('listen');
  const [selectedArtistName, setSelectedArtistName] = useState<string | null>(null);
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState(false);
  const [miniPlayerHovered, setMiniPlayerHovered] = useState(false);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeTab, selectedArtistName]);

  const [batterySaver, setBatterySaver] = useState<boolean>(() => readBoolPref(BATTERY_SAVER_KEY, false));
  const [performanceMode, setPerformanceMode] = useState<PerformancePreference>(() => {
    try {
      const saved = localStorage.getItem(PERFORMANCE_MODE_KEY);
      if (saved === 'auto' || saved === 'high' || saved === 'balanced' || saved === 'lite') return saved;
    } catch {
      // ignore
    }
    return 'auto';
  });
  const devicePerformance = useMemo(() => detectDevicePerformance(), []);
  const effectivePerformanceTier = resolveEffectivePerformanceTier(
    performanceMode,
    batterySaver,
    devicePerformance
  );

  const [dynamicThemeEnabled, setDynamicThemeEnabled] = useState<boolean>(() => readBoolPref(DYNAMIC_THEME_KEY, true));
  const [lyricNeonGlow, setLyricNeonGlow] = useState<boolean>(() => readBoolPref(LYRIC_NEON_KEY, true));
  const [showHomeRecents, setShowHomeRecents] = useState<boolean>(() => readBoolPref(SHOW_RECENTS_KEY, true));
  const [showHomeArtists, setShowHomeArtists] = useState<boolean>(() => readBoolPref(SHOW_ARTISTS_KEY, true));

  const [animationLevel, setAnimationLevel] = useState<AnimationLevel>(() => {
    try {
      const saved = localStorage.getItem(ANIMATION_LEVEL_KEY);
      if (saved === 'rich' || saved === 'smooth' || saved === 'minimal') return saved;
    } catch {
      // ignore
    }
    return 'rich';
  });

  const [lyricSize, setLyricSize] = useState<LyricTextSize>(() => {
    try {
      const saved = localStorage.getItem(LYRIC_SIZE_KEY);
      if (saved === 'small' || saved === 'medium' || saved === 'large') return saved;
    } catch {
      // ignore
    }
    return 'medium';
  });

  const [homeData, setHomeData] = useState<{
    playlists: MoodPlaylist[];
    artists: ArtistSummary[];
    featuredTracks: TrackItem[];
    calmTracks: TrackItem[];
  }>({ playlists: [], artists: [], featuredTracks: [], calmTracks: [] });
  const [isHomeLoading, setIsHomeLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(BATTERY_SAVER_KEY, String(batterySaver));
      localStorage.setItem(PERFORMANCE_MODE_KEY, performanceMode);
      localStorage.setItem(LYRIC_SIZE_KEY, lyricSize);
      localStorage.setItem(ANIMATION_LEVEL_KEY, animationLevel);
      localStorage.setItem(DYNAMIC_THEME_KEY, String(dynamicThemeEnabled));
      localStorage.setItem(LYRIC_NEON_KEY, String(lyricNeonGlow));
      localStorage.setItem(SHOW_RECENTS_KEY, String(showHomeRecents));
      localStorage.setItem(SHOW_ARTISTS_KEY, String(showHomeArtists));
    } catch {
      // ignore
    }
  }, [
    batterySaver,
    performanceMode,
    lyricSize,
    animationLevel,
    dynamicThemeEnabled,
    lyricNeonGlow,
    showHomeRecents,
    showHomeArtists,
  ]);

  // Global Sleep Timer Countdown
  useEffect(() => {
    if (sleepTimerMode !== '15' && sleepTimerMode !== '30' && sleepTimerMode !== '60') {
      return;
    }
    const id = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(id);
          player.sleepFadeOutAndPause();
          setSleepTimerMode('off');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerMode, player]);

  // Close anchored timer menu on outside click
  useEffect(() => {
    if (!isTimerMenuOpen) return;
    const close = () => setIsTimerMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [isTimerMenuOpen]);

  const handleSelectSleepTimer = useCallback(
    (mode: SleepTimerMode) => {
      setSleepTimerMode(mode);
      player.setStopAfterCurrent(mode === 'end_of_track');
      if (mode === '15' || mode === '30' || mode === '60') {
        setSleepRemainingSec(Number(mode) * 60);
      } else {
        setSleepRemainingSec(null);
      }
      setIsTimerMenuOpen(false);
    },
    [player]
  );

  const handleResetAllSettings = useCallback(() => {
    setBatterySaver(false);
    setPerformanceMode('auto');
    setAnimationLevel('rich');
    setDynamicThemeEnabled(true);
    setLyricSize('medium');
    setLyricNeonGlow(true);
    setShowHomeRecents(true);
    setShowHomeArtists(true);
    onChangeThemeMode('dark');
    player.setCrossfadeEnabled(true);
    player.setAutoMixStyle('crossfade');
    player.setAutoplay(true);
    player.setShuffle(false);
    player.setVolume(0.9);
    library.updateAccount({ accentColor: '#f43f5e' });
    handleSelectSleepTimer('off');
  }, [player, library, handleSelectSleepTimer, onChangeThemeMode]);

  // Fetch Listen Now & Featured Artists when language changes
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/home?lang=${lang}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setHomeData({
            playlists: data.playlists || [],
            artists: data.artists || [],
            featuredTracks: data.featuredTracks || [],
            calmTracks: data.calmTracks || [],
          });
        }
      } catch {
        // offline or unavailable
      } finally {
        if (!cancelled) setIsHomeLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  // Online / Offline listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        player.togglePlay();
      } else if (e.code === 'Escape') {
        if (isTimerMenuOpen) {
          setIsTimerMenuOpen(false);
        } else if (isFullPlayerOpen) {
          setIsFullPlayerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, isFullPlayerOpen, isTimerMenuOpen]);

  const handleOpenArtist = (name: string) => {
    setSelectedArtistName(name);
    setActiveTab('artists');
  };

  const handleNavigateTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab !== 'artists') setSelectedArtistName(null);
  };

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'listen', label: t('navHome'), icon: <Home size={20} /> },
    { id: 'browse', label: t('navSearch'), icon: <Search size={20} /> },
    { id: 'artists', label: t('navArtists'), icon: <Mic2 size={20} /> },
    { id: 'library', label: t('navLibrary'), icon: <FolderHeart size={20} /> },
    { id: 'settings', label: t('navSettings'), icon: <Settings size={20} /> },
    { id: 'account', label: t('navAccount'), icon: <User size={20} /> },
  ];

  const desktopTopNav: Array<{ id: AppTab; label: string }> = [
    { id: 'listen', label: t('navHome') },
    { id: 'browse', label: t('navSearch') },
    { id: 'artists', label: t('navArtists') },
    { id: 'library', label: t('navLibrary') },
    { id: 'settings', label: t('navSettings') },
  ];

  const { currentTrack } = player;
  const fallbackAccent = library.account.accentColor || '#f43f5e';
  const dynamicTheme = useTrackAccentColor(
    dynamicThemeEnabled ? currentTrack?.artwork : undefined,
    fallbackAccent,
    batterySaver
  );
  const accentColor = dynamicThemeEnabled ? dynamicTheme.hex : fallbackAccent;
  const hasActiveSleepTimer = sleepTimerMode !== 'off';
  const isDark = themeMode === 'dark';

  return (
    <div
      className={`relative flex h-dvh w-full flex-col overflow-hidden text-zinc-900 dark:text-white select-none transition-colors duration-500 ${
        batterySaver && isDark ? 'bg-black' : 'bg-[#f5f6f8] dark:bg-[#09090c]'
      } ${animationLevel === 'minimal' ? 'motion-minimal' : ''}`}
      style={
        !batterySaver && currentTrack
          ? {
              backgroundImage: `radial-gradient(ellipse 90% 42% at 50% -8%, rgba(${dynamicTheme.rgb}, ${
                isDark ? '0.20' : '0.13'
              }) 0%, rgba(${dynamicTheme.rgb}, ${isDark ? '0.05' : '0.03'}) 48%, transparent 78%)`,
            }
          : undefined
      }
    >
      {/* Frameless Desktop Custom Titlebar (visible on md+ / desktop webviews) */}
      <DesktopTitlebar accentColor={accentColor} isFullPlayerOpen={isFullPlayerOpen} />

      {/* Clean Modern Responsive Top Header */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 lg:px-10 pt-safe pb-2.5 border-b border-zinc-200/80 dark:border-white/[0.06] bg-[#f5f6f8]/88 dark:bg-[#0b0b10]/85 backdrop-blur-md">
        <button
          type="button"
          onClick={() => handleNavigateTab('listen')}
          className="flex items-center gap-2.5 text-left focus:outline-none whitespace-nowrap shrink-0"
          aria-label={t('brand')}
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full transition-colors duration-500"
            style={{
              backgroundColor: accentColor,
              boxShadow: batterySaver ? undefined : `0 0 12px rgba(${dynamicTheme.rgb}, 0.75)`,
            }}
          />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
            {t('brand')}
          </span>
        </button>

        {/* Center: Clean Inline Navigation Links (md+) */}
        <nav aria-label="Main Navigation" className="hidden md:flex items-center gap-1 lg:gap-2">
          {desktopTopNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative px-3.5 py-2 text-sm font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-zinc-950 dark:text-white bg-zinc-200/75 dark:bg-white/[0.08]'
                    : 'text-zinc-600 dark:text-white/60 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/50 dark:hover:bg-white/[0.04]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0.5 h-[2px] rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Search, TH/EN Toggle, Dark/Light Toggle, Sleep Timer Popover, Battery, Account */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isOnline && (
            <span className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-300 mr-1">
              <WifiOff size={14} />
              <span className="hidden sm:inline">Offline</span>
            </span>
          )}

          {/* Language Toggle TH / EN */}
          <button
            type="button"
            onClick={() => setLang(lang === 'th' ? 'en' : 'th')}
            aria-label="Switch Language TH / EN"
            title={lang === 'th' ? 'เปลี่ยนเป็นภาษาอังกฤษ' : 'Switch to Thai'}
            className="tactile-btn inline-flex h-9 items-center justify-center rounded-full px-2.5 text-[11px] font-bold tracking-wide border border-zinc-200 dark:border-white/[0.09] bg-white dark:bg-white/[0.05] text-zinc-800 dark:text-white/85 hover:bg-zinc-100 dark:hover:bg-white/[0.12] shadow-sm dark:shadow-none"
          >
            {lang === 'th' ? 'TH' : 'EN'}
          </button>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={() => onChangeThemeMode(isDark ? 'light' : 'dark')}
            aria-label={isDark ? t('themeLight') : t('themeDark')}
            title={isDark ? t('themeLight') : t('themeDark')}
            className="tactile-btn flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.09] bg-white dark:bg-white/[0.05] text-zinc-800 dark:text-white/85 hover:bg-zinc-100 dark:hover:bg-white/[0.12] shadow-sm dark:shadow-none"
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {/* Sleep Timer Anchored Popover Button (No Fullscreen Sleep Mode) */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsTimerMenuOpen((v) => !v);
              }}
              aria-label={t('sleepTimer')}
              aria-expanded={isTimerMenuOpen}
              title={t('sleepTimer')}
              className={`tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold border transition-colors whitespace-nowrap shadow-sm dark:shadow-none ${
                hasActiveSleepTimer
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-200 border-rose-500/40'
                  : 'bg-white dark:bg-white/[0.05] text-zinc-700 dark:text-white/80 border-zinc-200 dark:border-white/[0.09] hover:bg-zinc-100 dark:hover:bg-white/[0.12]'
              }`}
            >
              <Timer size={15} className={hasActiveSleepTimer ? 'text-rose-500 dark:text-rose-300' : ''} />
              {hasActiveSleepTimer && (
                <span className="font-mono-tabular">
                  {sleepTimerMode === 'end_of_track'
                    ? t('sleepTimerEnd')
                    : sleepRemainingSec !== null
                    ? formatCompactTimer(sleepRemainingSec, lang)
                    : ''}
                </span>
              )}
            </button>

            {isTimerMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-popover-in absolute right-0 top-11 z-40 w-52 overflow-hidden rounded-2xl bg-white/96 dark:bg-[#181822]/96 backdrop-blur-xl border border-zinc-200 dark:border-white/14 p-1.5 shadow-2xl"
              >
                <p className="px-2.5 py-1.5 text-[11px] font-semibold text-zinc-500 dark:text-white/55">
                  {t('sleepTimer')}
                </p>
                {(
                  [
                    { id: 'off', label: t('sleepTimerOff') },
                    { id: '15', label: t('sleepTimer15') },
                    { id: '30', label: t('sleepTimer30') },
                    { id: '60', label: t('sleepTimer60') },
                    { id: 'end_of_track', label: t('sleepTimerEnd') },
                  ] as Array<{ id: SleepTimerMode; label: string }>
                ).map((opt) => {
                  const active = sleepTimerMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectSleepTimer(opt.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 font-semibold'
                          : 'text-zinc-800 dark:text-white/85 hover:bg-zinc-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleNavigateTab('browse')}
            aria-label={t('navSearch')}
            title={t('navSearch')}
            className={`hidden sm:flex tactile-btn h-9 w-9 items-center justify-center rounded-full border transition-colors shadow-sm dark:shadow-none ${
              activeTab === 'browse'
                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white/14 dark:border-white/20'
                : 'bg-white dark:bg-white/[0.05] border-zinc-200 dark:border-white/[0.09] text-zinc-700 dark:text-white/75 hover:bg-zinc-100 dark:hover:bg-white/[0.12]'
            }`}
          >
            <Search size={15} />
          </button>

          <button
            type="button"
            onClick={() => setBatterySaver((b) => !b)}
            aria-label={t('batterySaver')}
            aria-pressed={batterySaver}
            title={t('batterySaver')}
            className={`hidden sm:inline-flex tactile-btn h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold border transition-colors whitespace-nowrap shadow-sm dark:shadow-none ${
              batterySaver
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                : 'bg-white dark:bg-white/[0.05] text-zinc-700 dark:text-white/70 border-zinc-200 dark:border-white/[0.09] hover:bg-zinc-100 dark:hover:bg-white/[0.12]'
            }`}
          >
            <BatteryCharging size={15} />
          </button>

          <button
            type="button"
            onClick={() => handleNavigateTab('account')}
            aria-label={t('navAccount')}
            title={t('navAccount')}
            className={`hidden md:flex h-9 w-9 items-center justify-center rounded-full border transition-colors shadow-sm dark:shadow-none ${
              activeTab === 'account'
                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white/14 dark:border-white/20'
                : 'bg-white dark:bg-white/[0.05] border-zinc-200 dark:border-white/[0.09] text-zinc-700 dark:text-white/70 hover:bg-zinc-100 dark:hover:bg-white/[0.12]'
            }`}
          >
            <User size={15} />
          </button>
        </div>
      </header>

      {/* Scrollable Main Content */}
      <main
        ref={mainRef}
        className="no-scrollbar flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 lg:px-10 pt-5 pb-0"
      >
        {!isOnline && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-white dark:bg-[#181820] border border-zinc-200 dark:border-white/10 px-3.5 py-2 text-xs text-zinc-800 dark:text-white/85">
            <WifiOff size={14} className="text-amber-500 dark:text-amber-400 shrink-0" />
            <span>{t('offlineNotice')}</span>
          </div>
        )}

        {updater.justUpdatedVersion && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-200">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
              <span className="font-medium truncate">
                {lang === 'en'
                  ? `Updated to Heaven Music v${updater.justUpdatedVersion} successfully.`
                  : `อัปเดตเป็น Heaven Music เวอร์ชัน v${updater.justUpdatedVersion} เรียบร้อยแล้ว`}
              </span>
            </div>
            <button
              type="button"
              onClick={updater.clearJustUpdated}
              aria-label="Dismiss updated notification"
              className="flex h-7 w-7 items-center justify-center rounded-full text-emerald-600/70 dark:text-emerald-200/70 hover:text-emerald-900 dark:hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {updater.updateAvailable && !updater.bannerDismissed && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#181822] border border-rose-500/35 px-4 py-2.5 text-xs shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles size={15} className="shrink-0 text-rose-500" />
              <span className="font-medium text-zinc-900 dark:text-white truncate">
                {lang === 'en'
                  ? `A new version of Heaven Music (${updater.remoteVersion ? `v${updater.remoteVersion}` : 'Latest'}) is ready.`
                  : `พบเวอร์ชันใหม่ของ Heaven Music (${updater.remoteVersion ? `v${updater.remoteVersion}` : 'ล่าสุด'}) พร้อมใช้งานแล้ว`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void updater.applyUpdate()}
                disabled={updater.status === 'updating'}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-rose-500 px-3.5 text-xs font-semibold text-white hover:bg-rose-600 transition-colors"
              >
                <Download size={13} />
                <span>{updater.status === 'updating' ? (lang === 'en' ? 'Updating...' : 'กำลังอัปเดต...') : lang === 'en' ? 'Update Now' : 'อัปเดตเลย'}</span>
              </button>
              <button
                type="button"
                onClick={updater.dismissBanner}
                aria-label="Dismiss update notification"
                className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        <div
          key={activeTab}
          className={!batterySaver && animationLevel !== 'minimal' ? 'animate-tab-enter' : undefined}
        >
          {activeTab === 'listen' && (
            <ListenNowView
              playlists={homeData.playlists}
              artists={homeData.artists}
              recentlyPlayed={library.recentlyPlayed}
              featuredTracks={homeData.featuredTracks}
              calmTracks={homeData.calmTracks}
              isLoading={isHomeLoading}
              batterySaver={batterySaver}
              animationLevel={animationLevel}
              showRecents={showHomeRecents}
              showArtists={showHomeArtists}
              currentTrackId={currentTrack?.id}
              isPlaying={player.isPlaying}
              isFavorite={library.isFavorite}
              isOffline={library.isOfflineSaved}
              downloadingIds={library.downloadingIds}
              onPlayTrack={player.playTrack}
              onAddToQueue={player.addToQueue}
              onToggleFavorite={library.toggleFavorite}
              onToggleOffline={library.toggleOfflineSave}
              onArtistClick={handleOpenArtist}
              onBrowseSearch={() => handleNavigateTab('browse')}
              onSeeAllArtists={() => handleNavigateTab('artists')}
            />
          )}

          {activeTab === 'browse' && (
            <BrowseView
              batterySaver={batterySaver}
              currentTrackId={currentTrack?.id}
              isPlaying={player.isPlaying}
              isFavorite={library.isFavorite}
              isOffline={library.isOfflineSaved}
              downloadingIds={library.downloadingIds}
              searchHistory={library.searchHistory}
              onRecordSearch={library.addSearchHistory}
              onRemoveSearchItem={library.removeSearchHistoryItem}
              onClearSearchHistory={library.clearSearchHistory}
              onPlayTrack={player.playTrack}
              onAddToQueue={player.addToQueue}
              onToggleFavorite={library.toggleFavorite}
              onToggleOffline={library.toggleOfflineSave}
              onArtistClick={handleOpenArtist}
            />
          )}

          {activeTab === 'artists' && (
            <ArtistsView
              artists={homeData.artists}
              featuredTracks={homeData.featuredTracks}
              selectedArtistName={selectedArtistName}
              batterySaver={batterySaver}
              animationLevel={animationLevel}
              onSelectArtist={setSelectedArtistName}
              currentTrackId={currentTrack?.id}
              isPlaying={player.isPlaying}
              isFavorite={library.isFavorite}
              isOffline={library.isOfflineSaved}
              downloadingIds={library.downloadingIds}
              onPlayTrack={player.playTrack}
              onShuffleTracks={(tracks) => {
                if (!tracks.length) return;
                player.setShuffle(true);
                const shuffled = [...tracks].sort(() => Math.random() - 0.5);
                player.playTrack(shuffled[0], shuffled);
              }}
              onAddToQueue={player.addToQueue}
              onToggleFavorite={library.toggleFavorite}
              onToggleOffline={library.toggleOfflineSave}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              playlists={library.playlists}
              favorites={library.favorites}
              offlineTracks={library.offlineTracks}
              currentTrackId={currentTrack?.id}
              isPlaying={player.isPlaying}
              isFavorite={library.isFavorite}
              isOffline={library.isOfflineSaved}
              downloadingIds={library.downloadingIds}
              onCreatePlaylist={library.createPlaylist}
              onImportPlaylist={library.importPlaylist}
              onDeletePlaylist={library.deletePlaylist}
              onPlayTrack={player.playTrack}
              onAddToQueue={player.addToQueue}
              onToggleFavorite={library.toggleFavorite}
              onToggleOffline={library.toggleOfflineSave}
              onArtistClick={handleOpenArtist}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              themeMode={themeMode}
              onChangeThemeMode={onChangeThemeMode}
              batterySaver={batterySaver}
              onToggleBatterySaver={() => setBatterySaver((b) => !b)}
              performanceMode={performanceMode}
              onChangePerformanceMode={setPerformanceMode}
              effectivePerformanceTier={effectivePerformanceTier}
              devicePerformance={devicePerformance}
              animationLevel={animationLevel}
              onChangeAnimationLevel={setAnimationLevel}
              dynamicThemeEnabled={dynamicThemeEnabled}
              onToggleDynamicTheme={() => setDynamicThemeEnabled((d) => !d)}
              customAccentColor={fallbackAccent}
              onChangeCustomAccentColor={(hex) => library.updateAccount({ accentColor: hex })}
              lyricSize={lyricSize}
              onChangeLyricSize={setLyricSize}
              lyricNeonGlow={lyricNeonGlow}
              onToggleLyricNeonGlow={() => setLyricNeonGlow((g) => !g)}
              crossfadeEnabled={player.crossfadeEnabled}
              onToggleCrossfade={() => player.setCrossfadeEnabled((c) => !c)}
              autoMixStyle={player.autoMixStyle}
              onChangeAutoMixStyle={player.setAutoMixStyle}
              volume={player.volume}
              onVolumeChange={player.setVolume}
              autoplay={player.autoplay}
              onToggleAutoplay={() => player.setAutoplay((a) => !a)}
              shuffle={player.shuffle}
              onToggleShuffle={() => player.setShuffle((s) => !s)}
              repeat={player.repeat}
              onCycleRepeat={player.cycleRepeat}
              sleepTimerMode={sleepTimerMode}
              onSelectSleepTimer={handleSelectSleepTimer}
              showHomeRecents={showHomeRecents}
              onToggleShowHomeRecents={() => setShowHomeRecents((v) => !v)}
              showHomeArtists={showHomeArtists}
              onToggleShowHomeArtists={() => setShowHomeArtists((v) => !v)}
              offlineCount={library.offlineTracks.length}
              onClearOfflineCache={library.clearAllOfflineCache}
              historyCount={library.recentlyPlayed.length}
              onClearHistory={library.clearRecentlyPlayed}
              onResetAllSettings={handleResetAllSettings}
              isInstallable={isInstallable}
              isInstalled={isInstalled}
              onInstallPWA={install}
              accentColor={accentColor}
              appVersion={updater.currentVersion}
              updateStatus={updater.status}
              updateAvailable={updater.updateAvailable}
              remoteVersion={updater.remoteVersion}
              releaseNotes={updater.releaseNotes}
              githubRepoUrl={updater.githubRepoUrl}
              onChangeGithubRepoUrl={updater.setGithubRepoUrl}
              onCheckUpdates={() => updater.checkForUpdates(true)}
              onApplyUpdate={updater.applyUpdate}
            />
          )}

          {activeTab === 'account' && (
            <AccountView
              account={library.account}
              onUpdateAccount={library.updateAccount}
              totalPlays={library.totalPlays}
              favoritesCount={library.favorites.length}
              playlistsCount={library.playlists.length}
              offlineCount={library.offlineTracks.length}
              cloudUser={library.cloudUser}
              cloudLoading={library.cloudLoading}
              cloudSyncing={library.cloudSyncing}
              cloudLastSyncedAt={library.cloudLastSyncedAt}
              cloudError={library.cloudError}
              cloudDevices={library.cloudDevices}
              cloudConfigInfo={library.cloudConfigInfo}
              onSignInGoogle={library.signInGoogle}
              onSignInWithEmail={library.signInWithEmailCloud}
              onSignOutCloud={library.signOutCloud}
              onForceCloudSync={library.forceCloudSync}
              onRevokeCloudDevice={library.revokeCloudDevice}
              onSaveCustomCloudConfig={library.saveCustomCloudConfig}
              onResetCustomCloudConfig={library.resetCloudConfig}
            />
          )}
        </div>
      </main>

      {/* ================= BOTTOM FLOATING DOCK (SINGLE MINI PLAYER + MOBILE PILL BAR) ================= */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-3 pb-safe mb-2.5 sm:mb-4">
        {!isFullPlayerOpen && currentTrack && (
          <div className="pointer-events-auto w-full max-w-xl">
            <div
              className="flex h-16 items-center justify-between gap-3 rounded-2xl bg-white/95 dark:bg-[#16161e]/95 backdrop-blur-xl px-3 shadow-2xl border transition-colors duration-500"
              style={{
                borderColor: batterySaver
                  ? isDark
                    ? 'rgba(255,255,255,0.12)'
                    : 'rgba(0,0,0,0.1)'
                  : `rgba(${dynamicTheme.rgb}, 0.42)`,
                boxShadow: batterySaver
                  ? undefined
                  : `0 18px 42px -12px rgba(0,0,0,${isDark ? '0.75' : '0.18'}), 0 0 28px -10px rgba(${dynamicTheme.rgb}, 0.28)`,
              }}
            >
              <button
                type="button"
                onClick={() => setIsFullPlayerOpen(true)}
                onMouseEnter={() => setMiniPlayerHovered(true)}
                onMouseLeave={() => setMiniPlayerHovered(false)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
                aria-label="Open Full Player"
              >
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-[#22222c]">
                  <ArtworkImage
                    src={currentTrack.artwork}
                    alt={currentTrack.title}
                    className="h-full w-full"
                    iconSize={20}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MarqueeText
                      as="p"
                      text={currentTrack.title}
                      hovered={miniPlayerHovered}
                      disabled={batterySaver}
                      touchCycle
                      className="text-[14px] font-semibold text-zinc-900 dark:text-white"
                    />
                    {currentTrack.explicit && <ExplicitBadge />}
                  </div>
                  <p className="truncate text-xs text-zinc-500 dark:text-white/60">{currentTrack.artist}</p>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={player.togglePlay}
                  aria-label={player.isPlaying ? 'Pause' : 'Play'}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-900 dark:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 active:scale-90 transition-transform"
                >
                  {player.isBuffering ? (
                    <Loader2 size={20} className="animate-spin" style={{ color: accentColor }} />
                  ) : player.isPlaying ? (
                    <Pause size={21} className="fill-current" />
                  ) : (
                    <Play size={21} className="fill-current translate-x-[1px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => player.nextTrack(true)}
                  aria-label="Next"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-700 dark:text-white/85 hover:bg-zinc-200/70 dark:hover:bg-white/10 active:scale-90 transition-transform"
                >
                  <SkipForward size={20} className="fill-current" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MOBILE FLOATING PILL BAR (< md; md+ uses inline top header nav) */}
        <nav
          aria-label="Mobile Navigation"
          className="pointer-events-auto inline-flex md:hidden items-center gap-1 rounded-full bg-white/95 dark:bg-[#131319]/95 backdrop-blur-xl border border-zinc-200 dark:border-white/[0.1] px-2 py-1.5 shadow-2xl"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateTab(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                  active
                    ? 'border-current bg-zinc-100 dark:bg-white/[0.04]'
                    : 'border-transparent text-zinc-500 dark:text-white/50 hover:text-zinc-900 dark:hover:text-white'
                }`}
                style={active ? { color: accentColor, borderColor: accentColor } : undefined}
              >
                {item.icon}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ================= FULL PLAYER OVERLAY ================= */}
      <FullPlayerModal
        isOpen={isFullPlayerOpen}
        onClose={() => setIsFullPlayerOpen(false)}
        audioRef={player.activeAudioRef}
        queue={player.queue}
        currentIndex={player.currentIndex}
        currentTrack={currentTrack}
        artists={homeData.artists}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering}
        isVisible={isVisible}
        duration={player.duration}
        shuffle={player.shuffle}
        repeat={player.repeat}
        autoplay={player.autoplay}
        crossfadeEnabled={player.crossfadeEnabled}
        autoMixStyle={player.autoMixStyle}
        volume={player.volume}
        batterySaver={batterySaver}
        performanceTier={effectivePerformanceTier}
        lyricSize={lyricSize}
        lyricNeonGlow={lyricNeonGlow}
        isFavorite={currentTrack ? library.isFavorite(currentTrack.id) : false}
        isOffline={currentTrack ? library.isOfflineSaved(currentTrack.id) : false}
        isDownloading={currentTrack ? library.downloadingIds.has(currentTrack.id) : false}
        playlists={library.playlists}
        sleepTimerMode={sleepTimerMode}
        sleepRemainingSec={sleepRemainingSec}
        onSelectSleepTimer={handleSelectSleepTimer}
        onTogglePlay={player.togglePlay}
        onSeek={player.seekTo}
        onNext={() => player.nextTrack(true)}
        onPrev={player.prevTrack}
        onToggleShuffle={() => player.setShuffle((s) => !s)}
        onCycleRepeat={player.cycleRepeat}
        onToggleAutoplay={() => player.setAutoplay((a) => !a)}
        onToggleCrossfade={() => player.setCrossfadeEnabled((c) => !c)}
        onChangeAutoMixStyle={player.setAutoMixStyle}
        onToggleBatterySaver={() => setBatterySaver((b) => !b)}
        onChangeLyricSize={setLyricSize}
        onVolumeChange={player.setVolume}
        onSelectQueueIndex={player.selectQueueIndex}
        onRemoveQueueIndex={player.removeFromQueue}
        onReorderQueue={player.reorderQueue}
        onToggleFavorite={() => currentTrack && library.toggleFavorite(currentTrack)}
        onToggleOffline={() => currentTrack && library.toggleOfflineSave(currentTrack)}
        onAddToPlaylist={library.addTrackToPlaylist}
        onViewArtist={handleOpenArtist}
        onDetectExplicit={player.markTrackExplicit}
      />
    </div>
  );
}

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_MODE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(APP_LANG_KEY);
      if (saved === 'en' || saved === 'th') return saved;
    } catch {
      // ignore
    }
    return 'th';
  });

  useEffect(() => {
    const isDark = themeMode === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#09090c' : '#f5f6f8');
    }
    try {
      localStorage.setItem(THEME_MODE_KEY, themeMode);
    } catch {
      // ignore
    }
  }, [themeMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(APP_LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  return (
    <LanguageProvider lang={lang} onChangeLang={setLang}>
      <AppContent themeMode={themeMode} onChangeThemeMode={setThemeMode} />
    </LanguageProvider>
  );
}
