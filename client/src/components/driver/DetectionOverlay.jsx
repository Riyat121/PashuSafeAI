import { useEffect, useRef } from 'react';
import { ScanSearch } from 'lucide-react';

function DetectionOverlay({ frameResult }) {
  const imageRef = useRef(null);
  const canvasRef = useRef(null);
  const detections = frameResult?.detections || [];

  useEffect(() => {
    const image = imageRef.current;
    const canvas = canvasRef.current;
    if (!image || !canvas || !frameResult?.frameUrl) return undefined;

    const draw = () => {
      if (!image.complete || !image.clientWidth || !image.clientHeight) return;
      const width = image.clientWidth;
      const height = image.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const context = canvas.getContext('2d');
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      const sourceWidth = frameResult.imageWidth || image.naturalWidth;
      const sourceHeight = frameResult.imageHeight || image.naturalHeight;
      if (!sourceWidth || !sourceHeight) return;
      const scaleX = width / sourceWidth;
      const scaleY = height / sourceHeight;
      context.font = '600 12px Inter, sans-serif';
      context.lineWidth = 2;
      context.textBaseline = 'top';

      for (const detection of detections) {
        const [x1, y1, x2, y2] = detection.boundingBox || [];
        if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
        const left = x1 * scaleX;
        const top = y1 * scaleY;
        const boxWidth = (x2 - x1) * scaleX;
        const boxHeight = (y2 - y1) * scaleY;
        if (boxWidth <= 0 || boxHeight <= 0) continue;

        const label = `${detection.animalType} ${Math.round(detection.confidence * 100)}%`;
        const labelWidth = context.measureText(label).width + 12;
        const labelTop = Math.max(0, top - 22);
        context.strokeStyle = '#fb923c';
        context.fillStyle = 'rgba(249, 115, 22, 0.1)';
        context.strokeRect(left, top, boxWidth, boxHeight);
        context.fillRect(left, top, boxWidth, boxHeight);
        context.fillStyle = '#c2410c';
        context.fillRect(left, labelTop, labelWidth, 22);
        context.fillStyle = '#fff';
        context.fillText(label, left + 6, labelTop + 5);
      }
    };

    const observer = new ResizeObserver(draw);
    observer.observe(image);
    image.addEventListener('load', draw);
    draw();
    return () => {
      observer.disconnect();
      image.removeEventListener('load', draw);
    };
  }, [detections, frameResult?.frameUrl, frameResult?.imageHeight, frameResult?.imageWidth]);

  return (
    <section className="overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <ScanSearch size={15} className="text-orange-400" />
          Last analyzed frame
        </div>
        <span className="text-[10px] text-slate-500">
          {frameResult?.expired
            ? 'Overlay expired'
            : frameResult?.sampledAt
              ? new Date(frameResult.sampledAt).toLocaleTimeString()
              : ''}
        </span>
      </div>
      <div className="flex min-h-[150px] items-center justify-center overflow-hidden bg-black p-2">
        {frameResult?.frameUrl ? (
          <div className="relative inline-block max-w-full">
            <img
              ref={imageRef}
              src={frameResult.frameUrl}
              alt="Frozen frame analyzed by the model"
              className="block max-h-[280px] max-w-full object-contain"
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute left-0 top-0"
              aria-label="Animal detection boxes on the analyzed frame"
            />
          </div>
        ) : (
          <p className="px-5 text-center text-xs text-slate-500">
            The analyzed-frame preview appears after the first completed request.
          </p>
        )}
      </div>
      <div className="border-t border-slate-800 px-4 py-3 text-xs">
        {frameResult?.expired ? (
          <p className="text-slate-400">Previous boxes cleared; this is not a current detection.</p>
        ) : detections.length ? (
          <div className="flex flex-wrap gap-2">
            {detections.map((detection, index) => (
              <span key={`${detection.animalType}-${index}`} className="rounded border border-orange-500/30 bg-orange-500/10 px-2 py-1 capitalize text-orange-200">
                {detection.animalType} · {Math.round(detection.confidence * 100)}%
              </span>
            ))}
          </div>
        ) : frameResult ? (
          <p className="text-slate-400">
            No detections above the configured threshold in this sampled frame. This does not indicate that the road is safe.
          </p>
        ) : (
          <p className="text-slate-500">Detection boxes are drawn only on their matching frozen frame.</p>
        )}
      </div>
    </section>
  );
}

export default DetectionOverlay;
