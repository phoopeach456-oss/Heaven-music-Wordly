import React, { useState } from 'react';
import { FolderInput, FolderPlus, Heart, ListMusic, Play, Trash2, WifiOff } from 'lucide-react';
import { useI18n } from '../../i18n/useTranslation';
import type { TrackItem, UserPlaylist } from '../../types/music';
import { ImportPlaylistModal } from '../ImportPlaylistModal';
import { TrackRow } from '../TrackRow';

interface LibraryViewProps {
  playlists: UserPlaylist[];
  favorites: TrackItem[];
  offlineTracks: TrackItem[];
  currentTrackId?: string;
  isPlaying: boolean;
  isFavorite: (id: string) => boolean;
  isOffline: (id: string) => boolean;
  downloadingIds: Set<string>;
  onCreatePlaylist: (name: string) => void;
  onImportPlaylist: (name: string, tracks: TrackItem[]) => UserPlaylist | null;
  onDeletePlaylist: (id: string) => void;
  onPlayTrack: (track: TrackItem, listContext?: TrackItem[]) => void;
  onAddToQueue: (track: TrackItem) => void;
  onToggleFavorite: (track: TrackItem) => void;
  onToggleOffline: (track: TrackItem) => void;
  onArtistClick: (artist: string) => void;
}

type LibrarySection = 'playlists' | 'favorites' | 'offline';

export const LibraryView: React.FC<LibraryViewProps> = ({
  playlists,
  favorites,
  offlineTracks,
  currentTrackId,
  isPlaying,
  isFavorite,
  isOffline,
  downloadingIds,
  onCreatePlaylist,
  onImportPlaylist,
  onDeletePlaylist,
  onPlayTrack,
  onAddToQueue,
  onToggleFavorite,
  onToggleOffline,
  onArtistClick,
}) => {
  const { t, lang } = useI18n();
  const [section, setSection] = useState<LibrarySection>('favorites');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;

  return (
    <div className="space-y-6 pb-24 md:pb-16 max-w-[1440px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            {t('navLibrary')}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-white/55">
            {lang === 'en'
              ? `${favorites.length} favorites · ${offlineTracks.length} offline · ${playlists.length} playlists`
              : `${favorites.length} เพลงโปรด · ${offlineTracks.length} เพลงออฟไลน์ · ${playlists.length} เพลย์ลิสต์`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsImportOpen(true)}
          className="tactile-btn inline-flex h-10 items-center gap-2 rounded-full bg-rose-500 px-4 text-xs font-semibold text-white hover:bg-rose-600 transition-colors shrink-0"
        >
          <FolderInput size={15} />
          <span>{lang === 'en' ? 'Import Playlist' : 'นำเข้าเพลย์ลิสต์'}</span>
        </button>
      </div>

      {/* Segmented Section Tabs */}
      <div className="inline-flex rounded-2xl bg-white dark:bg-[#141419] border border-zinc-200/80 dark:border-white/[0.08] p-1 gap-1 shadow-sm dark:shadow-none">
        <button
          type="button"
          onClick={() => {
            setSection('favorites');
            setSelectedPlaylistId(null);
          }}
          className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
            section === 'favorites'
              ? 'bg-rose-500 text-white'
              : 'text-zinc-600 dark:text-white/65 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <Heart size={14} />
          <span>{lang === 'en' ? 'Favorites' : 'เพลงที่ถูกใจ'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSection('offline');
            setSelectedPlaylistId(null);
          }}
          className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
            section === 'offline'
              ? 'bg-rose-500 text-white'
              : 'text-zinc-600 dark:text-white/65 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <WifiOff size={14} />
          <span>{lang === 'en' ? 'Offline' : 'ฟัง Offline'}</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('playlists')}
          className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
            section === 'playlists'
              ? 'bg-rose-500 text-white'
              : 'text-zinc-600 dark:text-white/65 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <ListMusic size={14} />
          <span>{lang === 'en' ? 'Playlists' : 'เพลย์ลิสต์'}</span>
        </button>
      </div>

      {/* Favorites Section */}
      {section === 'favorites' && (
        <div className="rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200/80 dark:border-white/[0.08] p-2 shadow-sm dark:shadow-none">
          {favorites.length > 0 ? (
            favorites.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrackId === track.id}
                isPlaying={isPlaying}
                isFavorite={isFavorite(track.id)}
                isOffline={isOffline(track.id)}
                isDownloading={downloadingIds.has(track.id)}
                onPlay={() => onPlayTrack(track, favorites)}
                onAddToQueue={() => onAddToQueue(track)}
                onToggleFavorite={() => onToggleFavorite(track)}
                onToggleOffline={() => onToggleOffline(track)}
                onArtistClick={onArtistClick}
              />
            ))
          ) : (
            <div className="py-14 text-center text-sm text-zinc-500 dark:text-white/50">
              {lang === 'en'
                ? 'No favorite tracks yet. Tap the heart icon on any song to save it here.'
                : 'ยังไม่มีเพลงที่ถูกใจ แตะรูปหัวใจที่เพลงใดก็ได้เพื่อบันทึกไว้ที่นี่'}
            </div>
          )}
        </div>
      )}

      {/* Offline Saved Tracks Section */}
      {section === 'offline' && (
        <div className="rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200/80 dark:border-white/[0.08] p-2 shadow-sm dark:shadow-none">
          {offlineTracks.length > 0 ? (
            offlineTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrackId === track.id}
                isPlaying={isPlaying}
                isFavorite={isFavorite(track.id)}
                isOffline={isOffline(track.id)}
                isDownloading={downloadingIds.has(track.id)}
                onPlay={() => onPlayTrack(track, offlineTracks)}
                onAddToQueue={() => onAddToQueue(track)}
                onToggleFavorite={() => onToggleFavorite(track)}
                onToggleOffline={() => onToggleOffline(track)}
                onArtistClick={onArtistClick}
              />
            ))
          ) : (
            <div className="py-14 text-center text-sm text-zinc-500 dark:text-white/50">
              {lang === 'en'
                ? 'No offline songs yet. Tap download on any song to listen without internet.'
                : 'ยังไม่มีเพลงที่บันทึกไว้ออฟไลน์ แตะไอคอนดาวน์โหลดบนเพลงที่ต้องการเพื่อเก็บไว้ฟังเมื่อไม่มีอินเทอร์เน็ต'}
            </div>
          )}
        </div>
      )}

      {/* Playlists Section */}
      {section === 'playlists' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPlaylistName.trim()) return;
              onCreatePlaylist(newPlaylistName);
              setNewPlaylistName('');
            }}
            className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#141419] border border-zinc-200/80 dark:border-white/[0.08] px-3.5 py-1.5 shadow-sm dark:shadow-none"
          >
            <FolderPlus size={18} className="text-rose-500 dark:text-rose-400 shrink-0" />
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder={lang === 'en' ? 'Create new playlist...' : 'สร้างเพลย์ลิสต์ใหม่...'}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-white/40 focus:outline-none"
            />
            <button
              type="submit"
              className="h-9 rounded-xl bg-rose-500 px-4 text-xs font-semibold text-white hover:bg-rose-600 transition-colors whitespace-nowrap"
            >
              {lang === 'en' ? 'Create' : 'สร้าง'}
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {playlists.map((pl) => {
              const displayPlName =
                lang === 'en' && pl.id === 'pl-favorites-mix' && pl.name === 'เพลย์ลิสต์โปรดของฉัน'
                  ? 'My Favorite Mix'
                  : lang === 'th' && pl.id === 'pl-favorites-mix' && pl.name === 'My Favorite Mix'
                  ? 'เพลย์ลิสต์โปรดของฉัน'
                  : pl.name;
              return (
                <div
                  key={pl.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#141419] border p-4 transition-colors shadow-sm dark:shadow-none ${
                    selectedPlaylistId === pl.id
                      ? 'border-rose-500/60'
                      : 'border-zinc-200/80 dark:border-white/[0.08]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylistId(pl.id === selectedPlaylistId ? null : pl.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[15px] font-semibold text-zinc-900 dark:text-white">{displayPlName}</p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-white/50 font-mono-tabular">
                      {pl.tracks.length} {t('tracksUnit')}
                    </p>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {pl.tracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onPlayTrack(pl.tracks[0], pl.tracks)}
                        aria-label={`${t('play')} ${displayPlName}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-200/80 dark:bg-white/10 text-zinc-900 dark:text-white hover:bg-rose-500 hover:text-white transition-colors"
                      >
                        <Play size={16} className="fill-current" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(pl.id)}
                      aria-label={`Delete ${displayPlName}`}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 dark:text-white/40 hover:bg-zinc-200/80 dark:hover:bg-white/10 hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {activePlaylist && (
            <div className="rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200/80 dark:border-white/[0.08] p-2 shadow-sm dark:shadow-none">
              {activePlaylist.tracks.length > 0 ? (
                activePlaylist.tracks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    isCurrent={currentTrackId === track.id}
                    isPlaying={isPlaying}
                    isFavorite={isFavorite(track.id)}
                    isOffline={isOffline(track.id)}
                    isDownloading={downloadingIds.has(track.id)}
                    onPlay={() => onPlayTrack(track, activePlaylist.tracks)}
                    onAddToQueue={() => onAddToQueue(track)}
                    onToggleFavorite={() => onToggleFavorite(track)}
                    onToggleOffline={() => onToggleOffline(track)}
                    onArtistClick={onArtistClick}
                  />
                ))
              ) : (
                <div className="py-10 text-center text-sm text-zinc-500 dark:text-white/50">
                  {lang === 'en'
                    ? 'This playlist is empty. Add songs from the player tools popover.'
                    : 'เพลย์ลิสต์นี้ยังว่างอยู่ เพิ่มเพลงจากเมนูเครื่องมือในหน้าเล่นเพลงได้เลย'}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ImportPlaylistModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onSavePlaylist={(name, tracks, playImmediately) => {
          const created = onImportPlaylist(name, tracks);
          setSection('playlists');
          if (created) {
            setSelectedPlaylistId(created.id);
            if (playImmediately && created.tracks.length > 0) {
              onPlayTrack(created.tracks[0], created.tracks);
            }
          }
        }}
      />
    </div>
  );
};
