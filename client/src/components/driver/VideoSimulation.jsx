import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Maximize2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Square,
  Upload,
} from 'lucide-react';
import Button from '../common/Button.jsx';

const videoExtensionPattern = /\.(mp4|webm)$/i;
const allowedVideoTypes = new Set(['video/mp4', 'video/webm']);

function VideoSimulation({
  videoRef,
  location,
  onLocationChange,
  onPlaybackChange,
  onRestart,
  onFinish,
  onVideoReady,
  onFullscreen,
  journeyActive,
}) {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) {
      setVideoUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseVideo = (nextFile) => {
    if (!nextFile) return;
    const hasSupportedExtension = videoExtensionPattern.test(nextFile.name);
    const hasSupportedType =
      !nextFile.type || allowedVideoTypes.has(nextFile.type);
    if (!hasSupportedExtension || !hasSupportedType) {
      setError('Choose a browser-compatible MP4 or WebM video.');
      return;
    }
    setError('');
    setFile(nextFile);
    onVideoReady(false);
    onPlaybackChange(false);
  };

  const playVideo = async () => {
    if (!videoRef.current) return;
    try {
      await videoRef.current.play();
      onPlaybackChange(true);
    } catch {
      setError('This video could not be played by the browser.');
      onPlaybackChange(false);
    }
  };

  const pauseVideo = () => {
    videoRef.current?.pause();
    onPlaybackChange(false);
  };

  const restartVideo = async () => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = 0;
    if (journeyActive) onRestart();
    await playVideo();
  };

  const stopVideo = () => {
    if (!videoRef.current) return;
    if (journeyActive) return onFinish();
    videoRef.current.pause();
    videoRef.current.currentTime = 0;
    onPlaybackChange(false);
  };

  return (
    <section className="overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
      <div className={`relative flex w-full min-w-0 ${videoUrl ? 'aspect-video' : 'min-h-64'} items-center justify-center bg-black`}>
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            preload="metadata"
            aria-label="Prerecorded road video simulation"
            className="h-full w-full object-contain"
            onLoadedMetadata={() => {
              setError('');
              onVideoReady(true);
            }}
            onPlay={() => onPlaybackChange(true)}
            onPause={() => onPlaybackChange(false)}
            onEnded={() => {
              onPlaybackChange(false);
              if (journeyActive) onFinish();
            }}
            onError={() => {
              setError('The selected video could not be decoded. Try a different MP4 or WebM file.');
              if (journeyActive) onFinish();
              onVideoReady(false);
              onPlaybackChange(false);
            }}
          />
        ) : (
          <div className="flex flex-col items-center px-4 py-5 text-center">
            <div className="flex size-14 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-400">
              <Film size={23} />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-100">Choose prerecorded road footage</h3>
            <p className="mt-2 text-sm text-slate-400">MP4 or WebM · sampled frames are sent for analysis</p>
            <Button type="button" className="mt-5" onClick={() => fileInputRef.current?.click()}>
              <Upload size={15} /> Select video
            </Button>
          </div>
        )}
        {videoUrl ? (
          <span className="absolute left-3 top-3 rounded bg-orange-500 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white">
            Simulation
          </span>
        ) : null}
        {videoUrl ? (
          <button
            type="button"
            className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-md border border-white/15 bg-black/60 text-white hover:bg-black/80"
            onClick={onFullscreen}
            aria-label="Toggle fullscreen feed"
          >
            <Maximize2 size={16} />
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 p-3">
        <Button type="button" variant="secondary" className="min-h-9 border-slate-700 bg-slate-900 px-3 text-xs text-slate-100 hover:bg-slate-800" disabled={!videoUrl} onClick={playVideo}>
          <Play size={14} /> {journeyActive ? 'Resume' : 'Play'}
        </Button>
        <Button type="button" variant="secondary" className="min-h-9 border-slate-700 bg-slate-900 px-3 text-xs text-slate-100 hover:bg-slate-800" disabled={!videoUrl} onClick={pauseVideo}>
          <Pause size={14} /> Pause
        </Button>
        <Button type="button" variant="secondary" className="min-h-9 border-slate-700 bg-slate-900 px-3 text-xs text-slate-100 hover:bg-slate-800" disabled={!videoUrl} onClick={restartVideo}>
          <RotateCcw size={14} /> Restart
        </Button>
        <Button type="button" variant="secondary" className="min-h-9 border-slate-700 bg-slate-900 px-3 text-xs text-slate-100 hover:bg-slate-800" disabled={!videoUrl} onClick={stopVideo}>
          <Square size={13} /> Stop
        </Button>
        <Button type="button" variant="subtle" className="min-h-9 bg-slate-900 px-3 text-xs text-slate-300 hover:bg-slate-800 hover:text-white" disabled={journeyActive} onClick={() => fileInputRef.current?.click()}>
          Select another
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,.mp4,.webm"
          className="sr-only"
          aria-label="Select MP4 or WebM road video"
          disabled={journeyActive}
          onChange={(event) => {
            chooseVideo(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <span className="ml-auto text-[11px] text-slate-500">{file?.name || 'No video selected'}</span>
      </div>

      <div className="border-t border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-200">
          <MapPin size={14} className="text-orange-400" />
          Simulated report location
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-400">
            Latitude
            <input
              type="number"
              min="-90"
              max="90"
              step="any"
              value={location.latitude}
              disabled={journeyActive}
              onChange={(event) => onLocationChange('latitude', event.target.value)}
              className="mt-1.5 h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              placeholder="Required before starting"
            />
          </label>
          <label className="text-xs text-slate-400">
            Longitude
            <input
              type="number"
              min="-180"
              max="180"
              step="any"
              value={location.longitude}
              disabled={journeyActive}
              onChange={(event) => onLocationChange('longitude', event.target.value)}
              className="mt-1.5 h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              placeholder="Required before starting"
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-orange-200/80">
          Simulation coordinates are fictional test inputs. They are never read from GPS or saved to MongoDB.
        </p>
        {error ? <p className="mt-2 text-xs text-red-300" role="status">{error}</p> : null}
      </div>
    </section>
  );
}

export default VideoSimulation;
