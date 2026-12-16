import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Music2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useI18n } from '../i18n/useTranslation';
import type { MusicVideoItem, TrackItem } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface MusicVideoModalProps {
  video: MusicVideoItem | null;
  batterySaver: boolean;
  onClose: () => void;
  onPlayFullAudio?: (track: TrackItem) => void;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const MusicVideoModal: React.FC<MusicVideoModalProps> = ({
  video,
  batterySaver,
  onClose,
  onPlayFullAudio,
}) => {
  const { lang } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video?.duration || 210);

  useEffect(() => {
    if (!video) return;
    setIsPlaying(true);
    setCurrentTime(0);
    setDuration(video.duration || 210);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [video, onClose]);

  // Simulated timeline playback for showcase/fallback MVs when no direct video file URL exists
  useEffect(() => {
    if (!video || video.previewUrl || !isPlaying) return;
    const interval = window.setInterval(() => {
      setCurrentTime((prev) => {
        const maxDur = video.duration || 210;
        if (prev + 0.5 >= maxDur) {
          setIsPlaying(false);
          return maxDur;
        }
        return prev + 0.5;
      });
    }, 500);
    return () => window.clearInterval(interval);
  }, [video, isPlaying]);

  if (!video) return null;

  const togglePlay = () => {
    const vid = videoRef.current;
    if (video.previewUrl && vid) {
      if (vid.paused) {
        vid.play().catch(() => {});
        setIsPlaying(true);
      } else {
        vid.pause();
        setIsPlaying(false);
      }
      return;
    }
    setIsPlaying((p) => !p);
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (vid) vid.muted = !isMuted;
    setIsMuted((m) => !m);
  };

  const handleSeek = (val: number) => {
    const vid = videoRef.current;
    if (video.previewUrl && vid) {
      vid.currentTime = val;
    }
    setCurrentTime(val);
  };

  const handleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const safeDur = Math.max(1, duration);
  const pct = Math.min(100, (currentTime / safeDur) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        ref={stageRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl overflow-hidden rounded-3xl bg-[#111116] border border-white/10 shadow-2xl"
      >
        {/* Top Title Strip */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <p className="truncate font-display text-sm sm:text-base font-bold text-white">{video.title}</p>
            <p className="truncate text-xs text-white/55">
              {[video.artist, video.year, 'Music Video'].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close music video modal' : 'ปิดหน้าต่างมิวสิกวิดีโอ'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white/80 hover:bg-white/[0.16] hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 16:9 Widescreen Video Viewport */}
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          {video.previewUrl ? (
            <video
              ref={videoRef}
              src={video.previewUrl}
              poster={
                video.artwork.startsWith('/') || video.artwork.startsWith('data:')
                  ? video.artwork
                  : `/api/artwork?url=${encodeURIComponent(video.artwork)}`
              }
              autoPlay
              playsInline
              muted={isMuted}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                if (e.currentTarget.duration > 0) setDuration(e.currentTarget.duration);
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              className="h-full w-full object-contain bg-black"
            />
          ) : (
            <div className="relative h-full w-full overflow-hidden">
              <ArtworkImage
                src={video.artwork}
                alt={video.title}
                className={`h-full w-full transition-transform duration-[1800ms] ease-out ${
                  !batterySaver && isPlaying ? 'scale-105' : 'scale-100'
                }`}
                iconSize={48}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={
                    isPlaying
                      ? lang === 'en'
                        ? 'Pause video preview'
                        : 'หยุดตัวอย่างวิดีโอ'
                      : lang === 'en'
                      ? 'Play video preview'
                      : 'เล่นตัวอย่างวิดีโอ'
                  }
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-white hover:bg-white/30 transition-transform active:scale-95"
                >
                  {isPlaying ? (
                    <Pause size={26} className="fill-current" />
                  ) : (
                    <Play size={26} className="fill-current translate-x-[2px]" />
                  )}
                </button>
                <p className="text-xs sm:text-sm font-medium text-white/80">
                  {lang === 'en'
                    ? 'Music video preview · Play the full track below'
                    : 'ตัวอย่างภาพมิวสิกวิดีโอ · กดฟังเวอร์ชันเพลงเต็มได้ด้านล่าง'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Transport & Action Bar */}
        <div className="space-y-3 px-4 sm:px-6 py-4 bg-[#14141b]">
          <div className="flex items-center gap-3">
            <span className="font-mono-tabular text-xs text-white/55 w-10 shrink-0">
              {formatSec(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={safeDur}
              step={0.5}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label={lang === 'en' ? 'Seek video time' : 'เลื่อนเวลาวิดีโอ'}
              className="apple-slider flex-1"
              style={{
                background: `linear-gradient(to right, #f43f5e ${pct}%, rgba(255,255,255,0.16) ${pct}%)`,
                borderRadius: '9999px',
                height: '5px',
              }}
            />
            <span className="font-mono-tabular text-xs text-white/55 w-10 text-right shrink-0">
              {formatSec(safeDur)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-white/12 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors"
              >
                {isPlaying ? <Pause size={15} className="fill-current" /> : <Play size={15} className="fill-current" />}
                <span>
                  {isPlaying
                    ? lang === 'en'
                      ? 'Pause'
                      : 'หยุด'
                    : lang === 'en'
                    ? 'Play'
                    : 'เล่น'}
                </span>
              </button>

              {video.previewUrl && (
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={
                    isMuted
                      ? lang === 'en'
                        ? 'Unmute'
                        : 'เปิดเสียง'
                      : lang === 'en'
                      ? 'Mute'
                      : 'ปิดเสียง'
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 transition-colors"
                >
                  {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
              )}

              <button
                type="button"
                onClick={handleFullscreen}
                aria-label={lang === 'en' ? 'Fullscreen' : 'เต็มหน้าจอ'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 transition-colors"
              >
                <Maximize2 size={15} />
              </button>
            </div>

            {video.track && onPlayFullAudio && (
              <button
                type="button"
                onClick={() => {
                  onPlayFullAudio(video.track!);
                  onClose();
                }}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-rose-500 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-rose-600 transition-colors"
              >
                <Music2 size={15} />
                <span>
                  {lang === 'en' ? 'Listen to Full Track in Player' : 'ฟังเพลงเวอร์ชันเต็มในเครื่องเล่น'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
