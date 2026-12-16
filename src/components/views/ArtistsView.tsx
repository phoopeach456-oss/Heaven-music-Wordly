import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Play, Search } from 'lucide-react';
import { enrichArtistProfile } from '../../data/artistMockCatalog';
import { useI18n } from '../../i18n/useTranslation';
import type {
  AlbumSummary,
  AnimationLevel,
  ArtistProfile,
  ArtistSummary,
  MusicVideoItem,
  TrackItem,
} from '../../types/music';
import { AlbumDetailView } from '../AlbumDetailView';
import { ArtistProfilePage } from '../ArtistProfilePage';
import { ArtworkImage } from '../ArtworkImage';
import { MusicVideoModal } from '../MusicVideoModal';
import { VerifiedBadge } from '../VerifiedBadge';

interface ArtistsViewProps {
  artists: ArtistSummary[];
  featuredTracks?: TrackItem[];
  selectedArtistName: string | null;
  batterySaver: boolean;
  animationLevel?: AnimationLevel;
  onSelectArtist: (name: string | null) => void;
  currentTrackId?: string;
  isPlaying: boolean;
  isFavorite: (id: string) => boolean;
  isOffline: (id: string) => boolean;
  downloadingIds: Set<string>;
  onPlayTrack: (track: TrackItem, listContext?: TrackItem[]) => void;
  onShuffleTracks: (tracks: TrackItem[]) => void;
  onAddToQueue: (track: TrackItem) => void;
  onToggleFavorite: (track: TrackItem) => void;
  onToggleOffline: (track: TrackItem) => void;
}

export const ArtistsView: React.FC<ArtistsViewProps> = ({
  artists,
  featuredTracks = [],
  selectedArtistName,
  batterySaver,
  animationLevel = 'rich',
  onSelectArtist,
  currentTrackId,
  isPlaying,
  isFavorite,
  isOffline,
  downloadingIds,
  onPlayTrack,
  onShuffleTracks,
  onAddToQueue,
  onToggleFavorite,
  onToggleOffline,
}) => {
  const { t, lang } = useI18n();
  const [profile, setProfile] = useState<ArtistProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [artistQuery, setArtistQuery] = useState('');
  const [selectedAlbum, setSelectedAlbum] = useState<AlbumSummary | null>(null);
  const [activeVideo, setActiveVideo] = useState<MusicVideoItem | null>(null);

  const reduceMotion = batterySaver || animationLevel === 'minimal';

  useEffect(() => {
    setSelectedAlbum(null);
    setActiveVideo(null);
    if (!selectedArtistName) {
      setProfile(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/artist?name=${encodeURIComponent(selectedArtistName)}&lang=${lang}`);
        if (!res.ok) throw new Error('Failed');
        const data: ArtistProfile = await res.json();
        if (!cancelled) setProfile(enrichArtistProfile(data, lang));
      } catch {
        if (!cancelled) setProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedArtistName, lang]);

  const directoryArtists = useMemo(() => {
    const seen = new Set<string>();
    return artists.filter((a) => {
      const key = a.name.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [artists]);

  const spotlightArtist = useMemo(() => {
    return directoryArtists.find((a) => Boolean(a.artwork)) || directoryArtists[0] || null;
  }, [directoryArtists]);

  const spotlightTracks = useMemo(() => {
    if (!spotlightArtist) return [];
    const nameLower = spotlightArtist.name.toLowerCase();
    const matched = featuredTracks.filter((item) => item.artist.toLowerCase().includes(nameLower));
    if (matched.length > 0) return matched;
    return [
      {
        id: `spot-${spotlightArtist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: `${spotlightArtist.name} Top Hits`,
        artist: spotlightArtist.name,
        album: 'Artist Essentials',
        duration: 210,
        artwork: spotlightArtist.artwork,
        source: 'resolve' as const,
        fallbackQuery: spotlightArtist.name,
      },
    ];
  }, [spotlightArtist, featuredTracks]);

  if (selectedArtistName && selectedAlbum) {
    return (
      <AlbumDetailView
        albumId={selectedAlbum.id}
        initialAlbum={selectedAlbum}
        batterySaver={batterySaver}
        backLabel={lang === 'en' ? `Back to ${selectedArtistName}` : `กลับไปหน้า ${selectedArtistName}`}
        onBack={() => setSelectedAlbum(null)}
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        isFavorite={isFavorite}
        isOffline={isOffline}
        downloadingIds={downloadingIds}
        onPlayTrack={onPlayTrack}
        onShufflePlay={onShuffleTracks}
        onAddToQueue={onAddToQueue}
        onToggleFavorite={onToggleFavorite}
        onToggleOffline={onToggleOffline}
        onArtistClick={(name) => {
          setSelectedAlbum(null);
          onSelectArtist(name);
        }}
      />
    );
  }

  if (selectedArtistName) {
    return (
      <>
        {loading ? (
          <div className="space-y-6 pb-24 md:pb-16 -mx-4 sm:-mx-6 lg:-mx-10 -mt-5">
            <div className="h-[56vh] min-h-[430px] sm:h-[62vh] lg:h-[68vh] xl:h-[72vh] max-h-[780px] bg-zinc-200 dark:bg-[#14141a] animate-pulse" />
            <div className="px-4 sm:px-6 lg:px-10 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 h-44 rounded-2xl bg-zinc-200 dark:bg-[#14141a] animate-pulse" />
                <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-14 rounded-xl bg-zinc-200 dark:bg-[#14141a] animate-pulse" />
                  ))}
                </div>
              </div>
              <div className="flex gap-4 overflow-hidden">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-44 w-44 shrink-0 rounded-2xl bg-zinc-200 dark:bg-[#14141a] animate-pulse"
                  />
                ))}
              </div>
            </div>
          </div>
        ) : profile ? (
          <ArtistProfilePage
            profile={profile}
            batterySaver={batterySaver}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            isFavorite={isFavorite}
            isOffline={isOffline}
            downloadingIds={downloadingIds}
            onBack={() => onSelectArtist(null)}
            onOpenAlbum={(alb) => setSelectedAlbum(alb)}
            onOpenVideo={(mv) => setActiveVideo(mv)}
            onPlayTrack={onPlayTrack}
            onShuffleTracks={onShuffleTracks}
            onAddToQueue={onAddToQueue}
            onToggleFavorite={onToggleFavorite}
            onToggleOffline={onToggleOffline}
          />
        ) : (
          <div className="space-y-4 py-16 text-center">
            <p className="text-sm text-zinc-600 dark:text-white/60">
              {lang === 'en'
                ? `Artist profile not found for "${selectedArtistName}"`
                : `ไม่พบข้อมูลของศิลปิน "${selectedArtistName}"`}
            </p>
            <button
              type="button"
              onClick={() => onSelectArtist(null)}
              className="inline-flex h-10 items-center rounded-full bg-zinc-200 dark:bg-white/10 px-5 text-xs font-semibold text-zinc-900 dark:text-white hover:bg-zinc-300 dark:hover:bg-white/20 transition-colors"
            >
              {t('backToArtists')}
            </button>
          </div>
        )}

        <MusicVideoModal
          video={activeVideo}
          batterySaver={batterySaver}
          onClose={() => setActiveVideo(null)}
          onPlayFullAudio={(track) => onPlayTrack(track, profile?.tracks)}
        />
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-7 pb-24 md:pb-16">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
          {t('artistsPageTitle')}
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-white/55">
          {t('artistsPageSub')} ({directoryArtists.length})
        </p>
      </div>

      {/* Artist Lookup Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (artistQuery.trim()) onSelectArtist(artistQuery.trim());
        }}
        className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#141419] border border-zinc-200/80 dark:border-white/[0.08] px-3.5 py-1.5 shadow-sm dark:shadow-none"
      >
        <Search size={17} className="text-zinc-400 dark:text-white/45 shrink-0" />
        <input
          type="text"
          value={artistQuery}
          onChange={(e) => setArtistQuery(e.target.value)}
          placeholder={t('artistSearchPlaceholder')}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-white/40 focus:outline-none"
        />
        <button
          type="submit"
          className="tactile-btn h-9 rounded-full bg-zinc-900 dark:bg-white/10 px-4 text-xs font-semibold text-white hover:bg-zinc-800 dark:hover:bg-white/20 transition-colors whitespace-nowrap"
        >
          {t('viewProfile')}
        </button>
      </form>

      {/* Wide Expansive Featured Real Artist Spotlight Banner */}
      {spotlightArtist && (
        <div
          className={`group relative overflow-hidden rounded-3xl bg-white dark:bg-[#131318] border border-zinc-200/80 dark:border-white/[0.08] shadow-md dark:shadow-none ${
            !reduceMotion ? 'animate-card-enter' : ''
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="relative md:col-span-6 lg:col-span-5 h-60 sm:h-72 md:h-auto min-h-[270px] sm:min-h-[310px] overflow-hidden bg-zinc-200 dark:bg-[#1a1a22]">
              <ArtworkImage
                src={spotlightArtist.artwork}
                alt={spotlightArtist.name}
                className="h-full w-full object-cover object-[50%_20%] group-hover:scale-[1.04] transition-transform duration-700"
                iconSize={48}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-transparent via-black/15 to-white dark:to-[#131318]"
              />
            </div>

            <div className="md:col-span-6 lg:col-span-7 flex flex-col justify-center p-6 sm:p-8 lg:p-10">
              <p className="text-xs font-semibold text-rose-500 dark:text-rose-400">
                {t('featuredArtistDay')} · {spotlightArtist.genre}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-white truncate">
                  {spotlightArtist.name}
                </h2>
                <VerifiedBadge size={20} title={t('verifiedArtist')} />
              </div>
              <p className="mt-2.5 text-xs sm:text-sm text-zinc-600 dark:text-white/65 leading-relaxed max-w-2xl">
                {lang === 'en'
                  ? `Explore full albums, singles, top songs, music videos, and artist playlists by ${spotlightArtist.name} in one place.`
                  : `สำรวจอัลบั้ม ซิงเกิล เพลงยอดนิยม มิวสิกวิดีโอ และเพลย์ลิสต์คัดสรรของ ${spotlightArtist.name} ได้ครบจบในหน้าเดียว`}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectArtist(spotlightArtist.name)}
                  className="tactile-btn inline-flex h-11 items-center gap-1.5 rounded-full bg-rose-500 px-6 text-xs sm:text-sm font-semibold text-white hover:bg-rose-600 transition-colors"
                >
                  <span>{t('openArtistPage')}</span>
                  <ChevronRight size={15} />
                </button>
                {spotlightTracks[0] && (
                  <button
                    type="button"
                    onClick={() => onPlayTrack(spotlightTracks[0], spotlightTracks)}
                    className="tactile-btn inline-flex h-11 items-center gap-1.5 rounded-full bg-zinc-100 dark:bg-white/10 px-5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white hover:bg-zinc-200 dark:hover:bg-white/18 transition-colors"
                  >
                    <Play size={14} className="fill-current" />
                    <span>{t('playTopHits')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Featured Artists Directory Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {directoryArtists.map((art, idx) => (
          <button
            key={art.id || art.name}
            type="button"
            onClick={() => onSelectArtist(art.name)}
            style={!reduceMotion ? { animationDelay: `${Math.min(idx, 12) * 35}ms` } : undefined}
            className={`group flex flex-col items-center rounded-2xl bg-white dark:bg-[#141419] border border-zinc-200/80 dark:border-white/[0.08] p-4 text-center hover:border-zinc-300 dark:hover:border-white/20 hover:-translate-y-1 transition-all duration-300 shadow-sm dark:shadow-none ${
              !reduceMotion ? 'animate-card-enter' : ''
            }`}
          >
            <div className="h-24 w-24 sm:h-28 sm:w-28 overflow-hidden rounded-full bg-zinc-200 dark:bg-[#1c1c24] border border-zinc-200 dark:border-white/10 group-hover:scale-[1.06] transition-transform duration-300">
              <ArtworkImage src={art.artwork} alt={art.name} className="h-full w-full" iconSize={32} />
            </div>
            <p className="mt-3 flex w-full items-center justify-center gap-1 text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-rose-500 dark:group-hover:text-rose-300 transition-colors">
              <span className="truncate">{art.name}</span>
              <VerifiedBadge size={13} title={t('verifiedArtist')} />
            </p>
            <p className="mt-0.5 w-full truncate text-xs text-zinc-500 dark:text-white/50">{art.genre}</p>
          </button>
        ))}
      </div>
    </div>
  );
};
