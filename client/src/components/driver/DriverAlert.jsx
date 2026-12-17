import { AlertTriangle, Check, Radio, Volume2, VolumeX } from 'lucide-react';

function DriverAlert({
  frameResult,
  detectionError,
  reportError,
  reportMessage,
  voiceEnabled,
  voiceUnsupported,
}) {
  const detections = frameResult?.detections || [];
  const hasDetection = !frameResult?.expired && detections.length > 0;
  const isServiceError = Boolean(detectionError || reportError);

  return (
    <section
      className={`rounded-lg border p-4 ${
        isServiceError
          ? 'border-red-500/40 bg-red-950/50'
          : hasDetection
            ? 'border-orange-400/40 bg-orange-950/35'
            : 'border-slate-700 bg-slate-900/80'
      }`}
      aria-live="polite"
      role={isServiceError || hasDetection ? 'alert' : 'status'}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 ${isServiceError ? 'text-red-400' : hasDetection ? 'text-orange-300' : 'text-slate-500'}`}>
          {isServiceError || hasDetection ? <AlertTriangle size={18} /> : <Radio size={18} />}
        </div>
        <div className="min-w-0 flex-1">
          {hasDetection && <p className="text-2xl font-bold capitalize text-amber-300">{[...new Set(detections.map(d => d.animalType))].join(', ')} detected</p>}
          <p className="text-xs font-semibold text-slate-100">
            {isServiceError
              ? detectionError
                ? 'Detection temporarily unavailable'
                : 'Incident reporting unavailable'
              : hasDetection
                ? 'Animal detection warning'
                : 'Monitoring status'}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-300">
            {isServiceError
              ? [detectionError, reportError].filter(Boolean).join(" · ")
              : hasDetection
                ? `Caution. ${detections.map(({ animalType }) => animalType).join(', ')} detected in the latest analyzed frame.`
                : 'No qualifying detection in the latest analyzed frame. This does not mean the road is safe.'}
          </p>
          {reportMessage ? <p className="mt-2 text-[11px] leading-5 text-slate-400">{reportMessage}</p> : null}
          <div className="mt-3 flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
            {voiceUnsupported ? <VolumeX size={13} /> : voiceEnabled ? <Volume2 size={13} className="text-emerald-300" /> : <Check size={13} />}
            {voiceUnsupported
              ? 'Voice synthesis unavailable; visual alerts remain active.'
              : voiceEnabled
                ? 'Voice alerts enabled after user action.'
                : 'Visual alerts are active; voice is off.'}
          </div>
        </div>
      </div>
    </section>
  );
}

export default DriverAlert;
