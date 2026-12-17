import { useEffect, useRef } from 'react';
import { CheckCircle2, Clock3, Eye, ScanSearch } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../common/EmptyState.jsx';
import ErrorState from '../common/ErrorState.jsx';
import Loader from '../common/Loader.jsx';
import Button from '../common/Button.jsx';
import StatusBadge from '../common/StatusBadge.jsx';

function AnnotatedPreview({ previewUrl, detections, imageWidth, imageHeight }) {
  const imageRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const image = imageRef.current;
    const canvas = canvasRef.current;
    if (!image || !canvas || !previewUrl) return undefined;

    const draw = () => {
      if (!image.complete || image.clientWidth === 0 || image.clientHeight === 0) return;
      const width = image.clientWidth;
      const height = image.clientHeight;
      const pixelRatio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const context = canvas.getContext('2d');
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, width, height);
      const sourceWidth = Number(imageWidth) || image.naturalWidth;
      const sourceHeight = Number(imageHeight) || image.naturalHeight;
      if (!sourceWidth || !sourceHeight) return;

      const scaleX = width / sourceWidth;
      const scaleY = height / sourceHeight;
      context.font = '600 12px Inter, sans-serif';
      context.lineWidth = Math.max(2, Math.min(3, width / 180));
      context.textBaseline = 'top';

      detections.forEach((detection) => {
        const box = detection.boundingBox;
        if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return;
        const [x1, y1, x2, y2] = box;
        const left = x1 * scaleX;
        const top = y1 * scaleY;
        const boxWidth = (x2 - x1) * scaleX;
        const boxHeight = (y2 - y1) * scaleY;
        if (boxWidth <= 0 || boxHeight <= 0) return;

        const label = `${detection.animalType} ${Math.round(detection.confidence * 100)}%`;
        const labelWidth = context.measureText(label).width + 12;
        const labelHeight = 22;
        const labelTop = Math.max(0, top - labelHeight);
        context.strokeStyle = '#4f46e5';
        context.fillStyle = 'rgba(79, 70, 229, 0.08)';
        context.strokeRect(left, top, boxWidth, boxHeight);
        context.fillRect(left, top, boxWidth, boxHeight);
        context.fillStyle = '#312e81';
        context.fillRect(left, labelTop, labelWidth, labelHeight);
        context.fillStyle = '#ffffff';
        context.fillText(label, left + 6, labelTop + 5);
      });
    };

    const observer = new ResizeObserver(draw);
    observer.observe(image);
    image.addEventListener('load', draw);
    draw();
    return () => {
      observer.disconnect();
      image.removeEventListener('load', draw);
    };
  }, [detections, imageHeight, imageWidth, previewUrl]);

  return (
    <div className="flex min-h-[180px] items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-950 p-2">
      <div className="relative inline-block max-w-full">
        <img
          ref={imageRef}
          src={previewUrl}
          alt="Detection preview with model bounding boxes"
          className="block max-h-[420px] max-w-full object-contain"
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute left-0 top-0"
          aria-label="Animal detection bounding boxes"
        />
      </div>
    </div>
  );
}

function DetectionResults({
  result,
  incidents,
  previewUrl,
  loading,
  error,
  onRetry,
  onDetectAnother,
}) {
  const species = result?.animalCountsByType || {};
  const hasResult = Boolean(result);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-brand">
          <ScanSearch size={18} aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Detection results</h2>
          <p className="mt-1 text-xs text-slate-500">Analysis and incident creation status</p>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[360px] flex-col items-center justify-center gap-4">
          <Loader label="Analyzing image and submitting report…" />
          <p className="max-w-sm text-center text-xs leading-5 text-slate-400">
            The model checks supported animal classes. This may take a few seconds.
          </p>
        </div>
      ) : error ? (
        <div className="mt-4 rounded-md border border-red-100 bg-red-50/40">
          <ErrorState
            title={error.title}
            message={error.message}
            onRetry={onRetry}
          />
        </div>
      ) : !hasResult ? (
        <div className="mt-4">
          <EmptyState
            icon={Eye}
            title="Results will appear here"
            description="Choose an image and provide its location to run the animal detection model."
          />
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {previewUrl && result.animalDetected ? (
            <AnnotatedPreview
              previewUrl={previewUrl}
              detections={result.detections}
              imageWidth={result.imageWidth}
              imageHeight={result.imageHeight}
            />
          ) : null}
          <div className={`rounded-md border p-4 ${result.animalDetected ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50'}`}>
            <div className="flex items-start gap-3">
              <CheckCircle2
                size={18}
                className={result.animalDetected ? 'mt-0.5 text-emerald-700' : 'mt-0.5 text-slate-500'}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  {result.animalDetected ? 'Supported animal detected' : 'No supported animal detected'}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {result.animalDetected
                    ? `${result.animalCount} detection${result.animalCount === 1 ? '' : 's'} found. Detection alone does not confirm a traffic obstruction.`
                    : 'No incident was created. You can try another clear image.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-md border border-slate-200 p-3">
              <p className="text-[11px] font-medium text-slate-500">Animal count</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{result.animalCount}</p>
            </div>
            <div className="rounded-md border border-slate-200 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Clock3 size={12} /> Processing time
              </p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{Math.round(result.processingTimeMs || 0)}<span className="ml-1 text-xs font-medium text-slate-500">ms</span></p>
            </div>
          </div>

          {Object.keys(species).length > 0 ? (
            <div>
              <h3 className="text-xs font-semibold text-slate-800">Species breakdown</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(species).map(([animal, count]) => (
                  <span key={animal} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs capitalize text-slate-700">
                    <strong className="font-semibold">{animal}</strong><span className="ml-1.5 text-slate-500">× {count}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {result.detections.length > 0 ? (
            <div>
              <h3 className="text-xs font-semibold text-slate-800">Individual detections</h3>
              <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                {result.detections.map((detection, index) => (
                  <li key={`${detection.animalType}-${index}`} className="flex items-center justify-between px-3 py-2.5 text-xs">
                    <span className="font-medium capitalize text-slate-700">{detection.animalType}</span>
                    <span className="text-slate-500">{Math.round(detection.confidence * 100)}% confidence</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {incidents.length > 0 ? (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800">Associated incidents</h3>
                <span className="text-[11px] text-slate-500">{incidents.length} record{incidents.length === 1 ? '' : 's'}</span>
              </div>
              <div className="space-y-2">
                {incidents.map((incident) => (
                  <div key={incident._id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold capitalize text-slate-800">{incident.animalType} · {incident.latestAnimalCount ?? incident.animalCount} / Reports {incident.reportCount ?? 1}</p>
                      <p className="mt-1 truncate font-mono text-[10px] text-slate-500">{incident._id}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={incident.status} expiresAt={incident.expiresAt} />
                      <Link
                        to={`/incidents?incident=${encodeURIComponent(incident._id)}`}
                        className="text-xs font-semibold text-brand hover:text-indigo-800"
                      >
                        View incident
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                A sighting may join an existing case. Only an officer can verify a hazard.
              </p>
            </div>
          ) : null}

          <Button type="button" variant="secondary" className="w-full" onClick={onDetectAnother}>
            Detect another image
          </Button>
        </div>
      )}
    </section>
  );
}

export default DetectionResults;
