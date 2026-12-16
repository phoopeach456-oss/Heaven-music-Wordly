import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutoMixStyle, RepeatMode, TrackItem } from '../types/music';
import { buildAudioProxyUrl, OFFLINE_CACHE_NAME } from './useLibrary';

const PLAYER_STORAGE_KEY = 'cadence_dualdeck_state_v3';

interface PersistedPlayerState {
  queue: TrackItem[];
  currentIndex: number;
  shuffle: boolean;
  repeat: RepeatMode;
  autoplay: boolean;
  crossfadeEnabled: boolean;
  autoMixStyle: AutoMixStyle;
  volume: number;
}

function loadSavedPlayerState(): Partial<PersistedPlayerState> {
  try {
    const raw = localStorage.getItem(PLAYER_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedPlayerState>;
  } catch {
    return {};
  }
}

type DeckId = 'A' | 'B';

function getTransitionDurationSeconds(style: AutoMixStyle): number {
  switch (style) {
    case 'quickcut':
      return 0.3;
    case 'beatmatch':
      return 3.0;
    case 'echo':
      return 3.8;
    case 'crossfade':
    default:
      return 4.5;
  }
}

export function useDualDeckPlayer(
  onTrackStarted?: (track: TrackItem) => void,
  onStopAfterTrackCompleted?: () => void
) {
  const saved = useRef(loadSavedPlayerState());

  const deckARef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);

  // Web Audio API DSP Graph
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainARef = useRef<GainNode | null>(null);
  const gainBRef = useRef<GainNode | null>(null);
  const filterARef = useRef<BiquadFilterNode | null>(null);
  const filterBRef = useRef<BiquadFilterNode | null>(null);
  const echoSendARef = useRef<GainNode | null>(null);
  const echoSendBRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  const blobUrlsRef = useRef<{ A: string | null; B: string | null }>({ A: null, B: null });
  const prefetchedKeyRef = useRef<string | null>(null);
  const isCrossfadingRef = useRef<boolean>(false);
  const crossfadeTimerRef = useRef<number | null>(null);
  const shouldAutoPlayRef = useRef<boolean>(false);

  const [activeDeck, setActiveDeck] = useState<DeckId>('A');
  const activeDeckRef = useRef<DeckId>('A');

  const [queue, setQueue] = useState<TrackItem[]>(() => saved.current.queue || []);
  const [currentIndex, setCurrentIndex] = useState<number>(() => saved.current.currentIndex ?? 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState<boolean>(() => saved.current.shuffle ?? false);
  const [repeat, setRepeat] = useState<RepeatMode>(() => saved.current.repeat ?? 'off');
  const [autoplay, setAutoplay] = useState<boolean>(() => saved.current.autoplay ?? true);
  const [crossfadeEnabled, setCrossfadeEnabled] = useState<boolean>(() => saved.current.crossfadeEnabled ?? true);
  const [autoMixStyle, setAutoMixStyle] = useState<AutoMixStyle>(() => saved.current.autoMixStyle ?? 'crossfade');
  const [volume, setVolumeState] = useState<number>(() => saved.current.volume ?? 0.9);
  const [nextPrefetchedId, setNextPrefetchedId] = useState<string | null>(null);

  const currentTrack: TrackItem | null = queue[currentIndex] || null;
  const loadedTrackOnActiveRef = useRef<string | null>(null);

  const stateRef = useRef({
    queue,
    currentIndex,
    shuffle,
    repeat,
    autoplay,
    crossfadeEnabled,
    autoMixStyle,
    volume,
    isPlaying,
  });
  stateRef.current = {
    queue,
    currentIndex,
    shuffle,
    repeat,
    autoplay,
    crossfadeEnabled,
    autoMixStyle,
    volume,
    isPlaying,
  };

  const [stopAfterCurrent, setStopAfterCurrentState] = useState(false);
  const stopAfterCurrentRef = useRef(false);
  const setStopAfterCurrent = useCallback((v: boolean) => {
    stopAfterCurrentRef.current = v;
    setStopAfterCurrentState(v);
  }, []);

  const onTrackStartedRef = useRef(onTrackStarted);
  onTrackStartedRef.current = onTrackStarted;
  const onStopAfterTrackCompletedRef = useRef(onStopAfterTrackCompleted);
  onStopAfterTrackCompletedRef.current = onStopAfterTrackCompleted;

  useEffect(() => {
    try {
      const payload: PersistedPlayerState = {
        queue: queue.slice(0, 60),
        currentIndex,
        shuffle,
        repeat,
        autoplay,
        crossfadeEnabled,
        autoMixStyle,
        volume,
      };
      localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [queue, currentIndex, shuffle, repeat, autoplay, crossfadeEnabled, autoMixStyle, volume]);

  useEffect(() => {
    const createDeck = () => {
      const a = new Audio();
      a.preload = 'auto';
      a.crossOrigin = 'anonymous';
      (a as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      return a;
    };
    const deckA = createDeck();
    const deckB = createDeck();
    deckARef.current = deckA;
    deckBRef.current = deckB;

    return () => {
      if (crossfadeTimerRef.current) window.clearTimeout(crossfadeTimerRef.current);
      [deckA, deckB].forEach((d) => {
        d.pause();
        d.removeAttribute('src');
        d.load();
      });
      if (blobUrlsRef.current.A) URL.revokeObjectURL(blobUrlsRef.current.A);
      if (blobUrlsRef.current.B) URL.revokeObjectURL(blobUrlsRef.current.B);
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
    };
  }, []);

  // Build Web Audio DSP Graph (Deck A/B -> Highpass Filter -> Gain -> Master + Shared Echo Return)
  const ensureAudioGraph = useCallback(() => {
    const deckA = deckARef.current;
    const deckB = deckBRef.current;
    if (!deckA || !deckB) return null;

    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.setValueAtTime(stateRef.current.volume, ctx.currentTime);
      master.connect(ctx.destination);

      // Shared Echo & Lowpass Feedback Bus for 'echo' Auto-Mix Style
      const echoDelay = ctx.createDelay(1.0);
      echoDelay.delayTime.setValueAtTime(0.32, ctx.currentTime);
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.setValueAtTime(2100, ctx.currentTime);
      const echoFeedback = ctx.createGain();
      echoFeedback.gain.setValueAtTime(0.42, ctx.currentTime);

      echoDelay.connect(echoFilter);
      echoFilter.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoFilter.connect(master);

      const setupDeckChain = (deck: HTMLAudioElement, initialGain: number) => {
        const src = ctx.createMediaElementSource(deck);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(20, ctx.currentTime);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(initialGain, ctx.currentTime);

        const echoSend = ctx.createGain();
        echoSend.gain.setValueAtTime(0, ctx.currentTime);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);

        filter.connect(echoSend);
        echoSend.connect(echoDelay);

        return { filter, gain, echoSend };
      };

      const chainA = setupDeckChain(deckA, activeDeckRef.current === 'A' ? 1 : 0);
      const chainB = setupDeckChain(deckB, activeDeckRef.current === 'B' ? 1 : 0);

      audioCtxRef.current = ctx;
      masterGainRef.current = master;
      gainARef.current = chainA.gain;
      gainBRef.current = chainB.gain;
      filterARef.current = chainA.filter;
      filterBRef.current = chainB.filter;
      echoSendARef.current = chainA.echoSend;
      echoSendBRef.current = chainB.echoSend;
    }

    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const getDeckAudio = useCallback((id: DeckId) => (id === 'A' ? deckARef.current : deckBRef.current), []);
  const getDeckGain = useCallback((id: DeckId) => (id === 'A' ? gainARef.current : gainBRef.current), []);
  const getDeckFilter = useCallback((id: DeckId) => (id === 'A' ? filterARef.current : filterBRef.current), []);
  const getDeckEchoSend = useCallback((id: DeckId) => (id === 'A' ? echoSendARef.current : echoSendBRef.current), []);
  const getActiveAudio = useCallback(() => getDeckAudio(activeDeckRef.current), [getDeckAudio]);

  const clearDeckMedia = useCallback(
    (deckId: DeckId) => {
      const audio = getDeckAudio(deckId);
      if (audio) {
        audio.pause();
        audio.playbackRate = 1;
        audio.removeAttribute('src');
        audio.load();
      }
      const ctx = audioCtxRef.current;
      const filter = getDeckFilter(deckId);
      const echoSend = getDeckEchoSend(deckId);
      if (ctx && filter && echoSend) {
        filter.frequency.setValueAtTime(20, ctx.currentTime);
        echoSend.gain.setValueAtTime(0, ctx.currentTime);
      }
      const oldBlob = blobUrlsRef.current[deckId];
      if (oldBlob) {
        URL.revokeObjectURL(oldBlob);
        blobUrlsRef.current[deckId] = null;
      }
    },
    [getDeckAudio, getDeckFilter, getDeckEchoSend]
  );

  const resolvePlayableSrc = useCallback(async (track: TrackItem, deckId: DeckId): Promise<string> => {
    const proxyUrl = buildAudioProxyUrl(track);
    if ('caches' in window) {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        const cachedRes = await cache.match(proxyUrl);
        if (cachedRes) {
          const blob = await cachedRes.blob();
          const objUrl = URL.createObjectURL(blob);
          const prevBlob = blobUrlsRef.current[deckId];
          if (prevBlob) URL.revokeObjectURL(prevBlob);
          blobUrlsRef.current[deckId] = objUrl;
          return objUrl;
        }
      } catch {
        // fallback
      }
    }
    return proxyUrl;
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (ctx && master) {
      master.gain.setTargetAtTime(clamped, ctx.currentTime, 0.02);
    }
  }, []);

  const computeNextIndex = useCallback((): number | null => {
    const { queue: q, currentIndex: idx, shuffle: shuf, repeat: rep } = stateRef.current;
    if (!q.length) return null;
    if (shuf && q.length > 1) {
      let nextIdx = idx;
      while (nextIdx === idx) {
        nextIdx = Math.floor(Math.random() * q.length);
      }
      return nextIdx;
    }
    if (idx + 1 < q.length) return idx + 1;
    if (rep === 'all') return 0;
    return null;
  }, []);

  const fetchMoreAutoplayTracks = useCallback(async (seed: TrackItem): Promise<TrackItem | null> => {
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(seed.artist)}&type=tracks`);
      if (!res.ok) return null;
      const data = await res.json();
      const existing = new Set(stateRef.current.queue.map((t) => t.id));
      const fresh = (data.tracks || data.items || []).filter((t: TrackItem) => !existing.has(t.id)).slice(0, 6);
      if (fresh.length > 0) {
        setQueue((prev) => [...prev, ...fresh]);
        return fresh[0] as TrackItem;
      }
    } catch {
      // ignore
    }
    return null;
  }, []);

  // Load initial queue cleanly if empty
  useEffect(() => {
    if (queue.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/home');
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.featuredTracks) && data.featuredTracks.length > 0) {
          setQueue(data.featuredTracks);
          setCurrentIndex(0);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queue.length]);

  const cancelActiveCrossfade = useCallback(() => {
    if (crossfadeTimerRef.current) {
      window.clearTimeout(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    isCrossfadingRef.current = false;
    const ctx = audioCtxRef.current;
    const curId = activeDeckRef.current;
    const otherId: DeckId = curId === 'A' ? 'B' : 'A';
    const curGain = getDeckGain(curId);
    const otherGain = getDeckGain(otherId);
    const curFilter = getDeckFilter(curId);
    const curEcho = getDeckEchoSend(curId);
    const curAudio = getDeckAudio(curId);

    if (curAudio) curAudio.playbackRate = 1;
    if (ctx && curGain && otherGain) {
      const now = ctx.currentTime;
      curGain.gain.cancelScheduledValues(now);
      otherGain.gain.cancelScheduledValues(now);
      curGain.gain.setValueAtTime(1, now);
      otherGain.gain.setValueAtTime(0, now);
      if (curFilter) {
        curFilter.frequency.cancelScheduledValues(now);
        curFilter.frequency.setValueAtTime(20, now);
      }
      if (curEcho) {
        curEcho.gain.cancelScheduledValues(now);
        curEcho.gain.setValueAtTime(0, now);
      }
    }
    clearDeckMedia(otherId);
  }, [clearDeckMedia, getDeckAudio, getDeckEchoSend, getDeckFilter, getDeckGain]);

  // Load currentTrack into active deck when changed manually
  useEffect(() => {
    if (!currentTrack) return;
    if (loadedTrackOnActiveRef.current === `${activeDeckRef.current}:${currentTrack.id}`) {
      return;
    }

    let cancelled = false;
    const deckId = activeDeckRef.current;
    const audio = getDeckAudio(deckId);
    if (!audio) return;

    loadedTrackOnActiveRef.current = `${deckId}:${currentTrack.id}`;
    setDuration(currentTrack.duration || 0);
    setNextPrefetchedId(null);
    prefetchedKeyRef.current = null;

    cancelActiveCrossfade();
    clearDeckMedia(deckId);

    (async () => {
      const src = await resolvePlayableSrc(currentTrack, deckId);
      if (cancelled) return;
      setIsBuffering(shouldAutoPlayRef.current);
      audio.src = src;

      if (shouldAutoPlayRef.current) {
        ensureAudioGraph();
        audio
          .play()
          .then(() => {
            onTrackStartedRef.current?.(currentTrack);
          })
          .catch(() => {
            setIsPlaying(false);
            setIsBuffering(false);
          });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentTrack, getDeckAudio, cancelActiveCrossfade, clearDeckMedia, resolvePlayableSrc, ensureAudioGraph]);

  // Execute Styled Auto-Mix Transition across Deck A & Deck B
  const startAutoMixToIndex = useCallback(
    async (targetIdx: number, remainingHint?: number) => {
      const targetTrack = stateRef.current.queue[targetIdx];
      if (!targetTrack || isCrossfadingRef.current) return;

      const outgoingDeckId = activeDeckRef.current;
      const incomingDeckId: DeckId = outgoingDeckId === 'A' ? 'B' : 'A';
      const outgoingAudio = getDeckAudio(outgoingDeckId);
      const incomingAudio = getDeckAudio(incomingDeckId);
      const outgoingGain = getDeckGain(outgoingDeckId);
      const incomingGain = getDeckGain(incomingDeckId);
      const outgoingFilter = getDeckFilter(outgoingDeckId);
      const outgoingEcho = getDeckEchoSend(outgoingDeckId);
      const ctx = ensureAudioGraph();

      if (!incomingAudio || !ctx || !outgoingGain || !incomingGain) return;

      isCrossfadingRef.current = true;
      const style = stateRef.current.autoMixStyle;
      const baseFadeSec = getTransitionDurationSeconds(style);
      const actualFadeSec =
        typeof remainingHint === 'number' && Number.isFinite(remainingHint) && remainingHint > 0.25
          ? Math.max(0.2, Math.min(baseFadeSec, remainingHint - 0.05))
          : baseFadeSec;

      if (!incomingAudio.src || loadedTrackOnActiveRef.current !== `${incomingDeckId}:${targetTrack.id}`) {
        const src = await resolvePlayableSrc(targetTrack, incomingDeckId);
        incomingAudio.src = src;
      }

      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      outgoingGain.gain.cancelScheduledValues(now);
      incomingGain.gain.cancelScheduledValues(now);
      outgoingGain.gain.setValueAtTime(outgoingGain.gain.value || 1, now);
      incomingGain.gain.setValueAtTime(0.0001, now);

      if (style === 'quickcut') {
        const quickOut = Math.min(0.25, actualFadeSec);
        const quickIn = Math.min(0.15, actualFadeSec);
        outgoingGain.gain.linearRampToValueAtTime(0.0001, now + quickOut);
        incomingGain.gain.linearRampToValueAtTime(1, now + quickIn);
      } else if (style === 'beatmatch') {
        if (outgoingFilter) {
          outgoingFilter.frequency.setValueAtTime(20, now);
          outgoingFilter.frequency.exponentialRampToValueAtTime(340, now + actualFadeSec * 0.85);
        }
        incomingAudio.playbackRate = 0.96;
        outgoingGain.gain.linearRampToValueAtTime(0.0001, now + actualFadeSec);
        incomingGain.gain.linearRampToValueAtTime(1, now + actualFadeSec * 0.7);
        window.setTimeout(() => {
          if (incomingAudio) incomingAudio.playbackRate = 1.0;
        }, Math.round(actualFadeSec * 450));
      } else if (style === 'echo') {
        if (outgoingEcho) {
          outgoingEcho.gain.setValueAtTime(0, now);
          outgoingEcho.gain.linearRampToValueAtTime(0.65, now + actualFadeSec * 0.45);
          outgoingEcho.gain.linearRampToValueAtTime(0, now + actualFadeSec);
        }
        outgoingGain.gain.linearRampToValueAtTime(0.0001, now + actualFadeSec * 0.85);
        incomingGain.gain.linearRampToValueAtTime(1, now + actualFadeSec);
      } else {
        outgoingGain.gain.linearRampToValueAtTime(0.0001, now + actualFadeSec);
        incomingGain.gain.linearRampToValueAtTime(1, now + actualFadeSec);
      }

      shouldAutoPlayRef.current = true;
      activeDeckRef.current = incomingDeckId;
      loadedTrackOnActiveRef.current = `${incomingDeckId}:${targetTrack.id}`;
      setActiveDeck(incomingDeckId);
      setCurrentIndex(targetIdx);
      setDuration(targetTrack.duration || 0);
      setNextPrefetchedId(null);

      try {
        await incomingAudio.play();
        onTrackStartedRef.current?.(targetTrack);
      } catch {
        // ignore
      }

      let finalized = false;
      const finalizeCrossfade = () => {
        if (finalized) return;
        finalized = true;
        outgoingAudio?.removeEventListener('ended', finalizeCrossfade);
        if (crossfadeTimerRef.current) {
          window.clearTimeout(crossfadeTimerRef.current);
          crossfadeTimerRef.current = null;
        }
        if (activeDeckRef.current === incomingDeckId) {
          clearDeckMedia(outgoingDeckId);
        }
        isCrossfadingRef.current = false;
      };

      outgoingAudio?.addEventListener('ended', finalizeCrossfade, { once: true });
      crossfadeTimerRef.current = window.setTimeout(finalizeCrossfade, actualFadeSec * 1000 + 350);
    },
    [getDeckAudio, getDeckGain, getDeckFilter, getDeckEchoSend, ensureAudioGraph, resolvePlayableSrc, clearDeckMedia]
  );

  const nextTrack = useCallback(
    async (manualSkip = true) => {
      const { queue: q, currentIndex: idx, repeat: rep, autoplay: auto } = stateRef.current;
      if (!q.length) return;

      if (!manualSkip && rep === 'one') {
        const active = getActiveAudio();
        if (active) {
          active.currentTime = 0;
          shouldAutoPlayRef.current = true;
          active.play().catch(() => {});
        }
        return;
      }

      let nextIdx = computeNextIndex();
      if (nextIdx === null && auto && q[idx]) {
        const added = await fetchMoreAutoplayTracks(q[idx]);
        if (added) nextIdx = idx + 1;
      }

      if (nextIdx !== null) {
        shouldAutoPlayRef.current = true;
        setCurrentIndex(nextIdx);
      } else {
        setIsPlaying(false);
      }
    },
    [getActiveAudio, computeNextIndex, fetchMoreAutoplayTracks]
  );

  const prevTrack = useCallback(() => {
    const active = getActiveAudio();
    if (active && active.currentTime > 3) {
      active.currentTime = 0;
      return;
    }
    const { queue: q, currentIndex: idx, repeat: rep } = stateRef.current;
    if (!q.length) return;
    shouldAutoPlayRef.current = true;
    if (idx > 0) setCurrentIndex(idx - 1);
    else if (rep === 'all') setCurrentIndex(q.length - 1);
    else if (active) active.currentTime = 0;
  }, [getActiveAudio]);

  // Shared 15-second Pre-fetch + Auto-Mix progress evaluator (runs reliably from both audio timeupdate & timer)
  const checkProgressAndAutoMix = useCallback(async () => {
    const activeAudio = getActiveAudio();
    if (!activeAudio || activeAudio.paused || !Number.isFinite(activeAudio.duration) || activeAudio.duration < 20) {
      return;
    }

    const remaining = activeAudio.duration - activeAudio.currentTime;
    const { repeat: rep, crossfadeEnabled: xfOn, autoMixStyle: style, currentIndex: idx, queue: q } = stateRef.current;
    if (rep === 'one') return;

    const nextIdx = computeNextIndex();
    if (nextIdx === null) return;
    const nextItem = q[nextIdx];
    if (!nextItem) return;

    const prefetchKey = `${q[idx]?.id}->${nextItem.id}`;
    if (remaining <= 15 && remaining > 1 && prefetchedKeyRef.current !== prefetchKey) {
      prefetchedKeyRef.current = prefetchKey;
      const standbyDeckId: DeckId = activeDeckRef.current === 'A' ? 'B' : 'A';
      const standbyAudio = getDeckAudio(standbyDeckId);
      if (standbyAudio && !isCrossfadingRef.current) {
        fetch(`/api/stream?id=${encodeURIComponent(nextItem.id)}&q=${encodeURIComponent(nextItem.fallbackQuery)}`).catch(() => {});
        const src = await resolvePlayableSrc(nextItem, standbyDeckId);
        standbyAudio.src = src;
        standbyAudio.preload = 'auto';
        standbyAudio.load();
        setNextPrefetchedId(nextItem.id);
      }
    }

    const fadeSec = getTransitionDurationSeconds(style);
    const triggerAt = style === 'quickcut' ? 0.45 : fadeSec;
    if (
      xfOn &&
      !stopAfterCurrentRef.current &&
      remaining <= triggerAt &&
      remaining > 0.15 &&
      !isCrossfadingRef.current
    ) {
      await startAutoMixToIndex(nextIdx, remaining);
    }
  }, [getActiveAudio, getDeckAudio, computeNextIndex, resolvePlayableSrc, startAutoMixToIndex]);

  const checkProgressRef = useRef(checkProgressAndAutoMix);
  checkProgressRef.current = checkProgressAndAutoMix;

  // Fallback interval alongside native timeupdate for smooth desktop & background evaluation
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      void checkProgressRef.current();
    }, 500);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Resume suspended AudioContext & verify deck state when returning from Android background/lock-screen
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (stateRef.current.isPlaying && audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      const otherId: DeckId = activeDeckRef.current === 'A' ? 'B' : 'A';
      const otherAudio = getDeckAudio(otherId);
      if (isCrossfadingRef.current && (!otherAudio || otherAudio.ended || otherAudio.paused)) {
        clearDeckMedia(otherId);
        isCrossfadingRef.current = false;
      }
      void checkProgressRef.current();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [getDeckAudio, clearDeckMedia]);

  // Audio Element Events
  useEffect(() => {
    const deckA = deckARef.current;
    const deckB = deckBRef.current;
    if (!deckA || !deckB) return;

    const lastPosUpdateRef = { ts: 0 };

    const updateMediaPosition = (audio: HTMLAudioElement) => {
      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
        try {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            navigator.mediaSession.setPositionState({
              duration: audio.duration,
              playbackRate: audio.playbackRate || 1,
              position: Math.max(0, Math.min(audio.currentTime || 0, audio.duration)),
            });
          }
        } catch {
          // ignore
        }
      }
    };

    let consecutiveErrors = 0;

    const bindDeck = (deckId: DeckId, audio: HTMLAudioElement) => {
      const onPlay = () => {
        if (activeDeckRef.current !== deckId) return;
        consecutiveErrors = 0;
        setIsPlaying(true);
        setIsBuffering(false);
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
        updateMediaPosition(audio);
      };
      const onPause = () => {
        if (activeDeckRef.current !== deckId) return;
        if (!isCrossfadingRef.current) {
          setIsPlaying(false);
          if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
        }
        updateMediaPosition(audio);
      };
      const onTimeUpdate = () => {
        if (activeDeckRef.current !== deckId) return;
        void checkProgressRef.current();
        const now = Date.now();
        if (now - lastPosUpdateRef.ts >= 1200) {
          lastPosUpdateRef.ts = now;
          updateMediaPosition(audio);
        }
      };
      const onSeekedOrRate = () => {
        if (activeDeckRef.current === deckId) {
          updateMediaPosition(audio);
        }
      };
      const onWaiting = () => {
        if (activeDeckRef.current === deckId) setIsBuffering(true);
      };
      const onCanPlay = () => {
        if (activeDeckRef.current === deckId) {
          consecutiveErrors = 0;
          setIsBuffering(false);
        }
      };
      const onLoadedMetadata = () => {
        if (activeDeckRef.current === deckId && Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
          updateMediaPosition(audio);
        }
      };
      const onEnded = () => {
        if (activeDeckRef.current === deckId && !isCrossfadingRef.current) {
          if (stopAfterCurrentRef.current) {
            shouldAutoPlayRef.current = false;
            stopAfterCurrentRef.current = false;
            setStopAfterCurrentState(false);
            setIsPlaying(false);
            onStopAfterTrackCompletedRef.current?.();
            return;
          }
          nextTrack(false);
        }
      };
      const onError = () => {
        if (activeDeckRef.current !== deckId) return;
        setIsBuffering(false);
        consecutiveErrors += 1;
        const maxSkips = Math.min(4, Math.max(1, stateRef.current.queue.length));
        if (shouldAutoPlayRef.current && consecutiveErrors < maxSkips) {
          window.setTimeout(() => {
            nextTrack(true);
          }, 600);
        } else {
          shouldAutoPlayRef.current = false;
          setIsPlaying(false);
        }
      };

      audio.addEventListener('play', onPlay);
      audio.addEventListener('pause', onPause);
      audio.addEventListener('timeupdate', onTimeUpdate);
      audio.addEventListener('seeked', onSeekedOrRate);
      audio.addEventListener('ratechange', onSeekedOrRate);
      audio.addEventListener('waiting', onWaiting);
      audio.addEventListener('canplay', onCanPlay);
      audio.addEventListener('loadedmetadata', onLoadedMetadata);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);

      return () => {
        audio.removeEventListener('play', onPlay);
        audio.removeEventListener('pause', onPause);
        audio.removeEventListener('timeupdate', onTimeUpdate);
        audio.removeEventListener('seeked', onSeekedOrRate);
        audio.removeEventListener('ratechange', onSeekedOrRate);
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('canplay', onCanPlay);
        audio.removeEventListener('loadedmetadata', onLoadedMetadata);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
      };
    };

    const unbindA = bindDeck('A', deckA);
    const unbindB = bindDeck('B', deckB);
    return () => {
      unbindA();
      unbindB();
    };
  }, [nextTrack]);

  // Background Playback & Media Session API
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    const artSrc = currentTrack.artwork
      ? `${window.location.origin}/api/artwork?url=${encodeURIComponent(currentTrack.artwork)}`
      : `${window.location.origin}/pwa-512x512.png`;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'Heaven Music',
        artwork: [
          { src: artSrc, sizes: '512x512', type: 'image/jpeg' },
          { src: `${window.location.origin}/pwa-192x192.png`, sizes: '192x192', type: 'image/png' },
        ],
      });
    } catch {
      // ignore
    }

    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // unsupported
      }
    };

    safeSet('play', () => {
      ensureAudioGraph();
      shouldAutoPlayRef.current = true;
      getActiveAudio()?.play().catch(() => {});
    });
    safeSet('pause', () => {
      shouldAutoPlayRef.current = false;
      getActiveAudio()?.pause();
    });
    safeSet('stop', () => {
      shouldAutoPlayRef.current = false;
      getActiveAudio()?.pause();
      setIsPlaying(false);
    });
    safeSet('nexttrack', () => nextTrack(true));
    safeSet('previoustrack', () => prevTrack());
    safeSet('seekto', (details) => {
      const audio = getActiveAudio();
      if (audio && typeof details.seekTime === 'number') {
        audio.currentTime = details.seekTime;
      }
    });
    safeSet('seekbackward', (details) => {
      const audio = getActiveAudio();
      if (audio) audio.currentTime = Math.max(0, audio.currentTime - (details.seekOffset || 10));
    });
    safeSet('seekforward', (details) => {
      const audio = getActiveAudio();
      if (audio) audio.currentTime = Math.min(audio.duration || 9999, audio.currentTime + (details.seekOffset || 10));
    });

    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('stop', null);
      safeSet('nexttrack', null);
      safeSet('previoustrack', null);
      safeSet('seekto', null);
      safeSet('seekbackward', null);
      safeSet('seekforward', null);
    };
  }, [currentTrack, ensureAudioGraph, getActiveAudio, nextTrack, prevTrack]);

  const togglePlay = useCallback(() => {
    const audio = getActiveAudio();
    if (!audio || !currentTrack) return;
    ensureAudioGraph();
    if (audio.paused) {
      shouldAutoPlayRef.current = true;
      setIsBuffering(audio.readyState < 3);
      audio
        .play()
        .then(() => onTrackStartedRef.current?.(currentTrack))
        .catch(() => setIsBuffering(false));
    } else {
      shouldAutoPlayRef.current = false;
      audio.pause();
    }
  }, [getActiveAudio, currentTrack, ensureAudioGraph]);

  const pausePlayback = useCallback(() => {
    shouldAutoPlayRef.current = false;
    const audio = getActiveAudio();
    if (audio && !audio.paused) {
      audio.pause();
    }
    setIsPlaying(false);
  }, [getActiveAudio]);

  const sleepFadeOutAndPause = useCallback(() => {
    shouldAutoPlayRef.current = false;
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    const audio = getActiveAudio();

    if (!audio || audio.paused) {
      setIsPlaying(false);
      return;
    }

    if (ctx && master) {
      const now = ctx.currentTime;
      const startVol = Math.max(0.01, stateRef.current.volume);
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(startVol, now);
      master.gain.linearRampToValueAtTime(0.001, now + 1.25);

      window.setTimeout(() => {
        const curAudio = getActiveAudio();
        if (curAudio && !curAudio.paused) curAudio.pause();
        setIsPlaying(false);
        if (audioCtxRef.current && masterGainRef.current) {
          const restoreAt = audioCtxRef.current.currentTime;
          masterGainRef.current.gain.cancelScheduledValues(restoreAt);
          masterGainRef.current.gain.setValueAtTime(stateRef.current.volume, restoreAt);
        }
      }, 1300);
      return;
    }

    audio.pause();
    setIsPlaying(false);
  }, [getActiveAudio]);

  const seekTo = useCallback(
    (seconds: number) => {
      const audio = getActiveAudio();
      if (!audio) return;
      audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || duration || 0));
    },
    [getActiveAudio, duration]
  );

  const playTrack = useCallback(
    (track: TrackItem, listContext?: TrackItem[]) => {
      ensureAudioGraph();
      shouldAutoPlayRef.current = true;
      const cur = stateRef.current.queue[stateRef.current.currentIndex];
      if (cur && cur.id === track.id && !listContext) {
        const active = getActiveAudio();
        if (active) {
          if (active.paused) {
            active.play().then(() => onTrackStartedRef.current?.(track)).catch(() => {});
          }
          return;
        }
      }
      loadedTrackOnActiveRef.current = null;
      if (listContext && listContext.length > 0) {
        const idx = listContext.findIndex((t) => t.id === track.id);
        setQueue(listContext);
        setCurrentIndex(idx >= 0 ? idx : 0);
        if (cur && cur.id === track.id) {
          const active = getActiveAudio();
          if (active && active.paused) {
            active.play().then(() => onTrackStartedRef.current?.(track)).catch(() => {});
          }
        }
        return;
      }
      setQueue((prev) => {
        const idx = prev.findIndex((t) => t.id === track.id);
        if (idx !== -1) {
          setCurrentIndex(idx);
          return prev;
        }
        const insertAt = Math.min(prev.length, stateRef.current.currentIndex + 1);
        const next = [...prev];
        next.splice(insertAt, 0, track);
        setCurrentIndex(insertAt);
        return next;
      });
    },
    [ensureAudioGraph, getActiveAudio]
  );

  const addToQueue = useCallback((track: TrackItem) => {
    setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
  }, []);

  const selectQueueIndex = useCallback(
    (index: number) => {
      ensureAudioGraph();
      shouldAutoPlayRef.current = true;
      loadedTrackOnActiveRef.current = null;
      if (index === stateRef.current.currentIndex) {
        const active = getActiveAudio();
        if (active) {
          active.currentTime = 0;
          active.play().catch(() => {});
        }
        return;
      }
      setCurrentIndex(index);
    },
    [ensureAudioGraph, getActiveAudio]
  );

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index);
      setCurrentIndex((cur) => {
        if (index < cur) return cur - 1;
        if (index === cur) return Math.min(cur, next.length - 1);
        return cur;
      });
      return next;
    });
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setQueue((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);

      setCurrentIndex((cur) => {
        if (cur === fromIndex) return toIndex;
        if (fromIndex < cur && toIndex >= cur) return cur - 1;
        if (fromIndex > cur && toIndex <= cur) return cur + 1;
        return cur;
      });
      return next;
    });
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const markTrackExplicit = useCallback((trackId: string) => {
    setQueue((prev) =>
      prev.map((t) => (t.id === trackId && !t.explicit ? { ...t, explicit: true } : t))
    );
  }, []);

  const activeAudioProxyRef = useRef<HTMLAudioElement | null>(null);
  activeAudioProxyRef.current = activeDeck === 'A' ? deckARef.current : deckBRef.current;

  return {
    activeAudioRef: activeAudioProxyRef,
    activeDeck,
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    isBuffering,
    duration,
    shuffle,
    repeat,
    autoplay,
    crossfadeEnabled,
    autoMixStyle,
    volume,
    nextPrefetchedId,
    togglePlay,
    seekTo,
    nextTrack,
    prevTrack,
    playTrack,
    addToQueue,
    selectQueueIndex,
    removeFromQueue,
    reorderQueue,
    stopAfterCurrent,
    setStopAfterCurrent,
    pausePlayback,
    sleepFadeOutAndPause,
    setShuffle,
    cycleRepeat,
    setAutoplay,
    setCrossfadeEnabled,
    setAutoMixStyle,
    setVolume,
    markTrackExplicit,
  };
}
