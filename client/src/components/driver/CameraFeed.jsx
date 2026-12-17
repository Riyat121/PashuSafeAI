import { monitorPreview } from '../../utils/preview.js';
import { useEffect } from 'react';
import { Camera, CircleOff, Maximize2 } from 'lucide-react';
import Button from '../common/Button.jsx';

function CameraFeed({
  videoRef,
  stream,
  cameraStatus,
  cameraError,
  onEnableCamera,
  onFullscreen, playbackReady, playbackFailed,
}) {
  useEffect(() => {
    if (stream && videoRef.current) return monitorPreview(videoRef.current, stream, playbackReady, playbackFailed);
  }, [stream, videoRef, playbackReady, playbackFailed]);

  return (
    <section className={`relative flex w-full min-w-0 ${stream ? 'aspect-video' : 'min-h-72 py-5'} items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-black`}>
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Live camera feed"
          className="h-full w-full object-contain"
        />
      ) : (
        <div className="flex max-w-md flex-col items-center px-6 text-center">
          <div className="flex size-14 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-400">
            {cameraStatus === 'unavailable' ? <CircleOff size={23} /> : <Camera size={23} />}
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-100">
            {cameraStatus === 'requesting' ? 'Waiting for camera permission' : 'Live camera is not active'}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            {cameraError || 'Enable the camera explicitly to start a local preview. Microphone access is not requested.'}
          </p>
          {cameraStatus !== 'requesting' ? (
            <Button
              type="button"
              className="mt-5 bg-orange-500 text-white hover:bg-orange-600 focus-visible:ring-orange-300"
              onClick={onEnableCamera}
            >
              <Camera size={16} /> Enable live camera
            </Button>
          ) : null}
        </div>
      )}
      {stream ? (
        <>
          <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded bg-black/70 px-2.5 py-1.5 text-[11px] font-semibold text-white">
            <span className="size-2 animate-pulse rounded-full bg-red-500" /> {cameraStatus === "ready" ? "LIVE" : "STARTING"}
          </div>
          <button
            type="button"
            className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-md border border-white/15 bg-black/60 text-white hover:bg-black/80"
            onClick={onFullscreen}
            aria-label="Toggle fullscreen feed"
          >
            <Maximize2 size={16} />
          </button>

        </>
      ) : null}
    </section>
  );
}

export default CameraFeed;
