import { Camera, CircleStop, Film, Volume2, VolumeX, Play, ShieldAlert } from 'lucide-react';
import Button from '../common/Button.jsx';

function JourneyControls({
  mode,
  isRunning,
  voiceEnabled,
  voiceUnsupported,
  canStart,
  startReason,
  onSelectLive,
  onSelectSimulation,
  onStart,
  onStop,
  onToggleVoice,
}) {
  const modeButton = (value, label, Icon, onClick) => (
    <button
      type="button"
      disabled={isRunning}
      onClick={onClick}
      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        mode === value
          ? 'border-orange-400 bg-orange-500/15 text-orange-200'
          : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-white'
      }`}
      aria-pressed={mode === value}
    >
      <Icon size={15} /> {label}
    </button>
  );

  return (
    <section className="rounded-lg border border-slate-700 bg-slate-900/80 p-4">
      <div className="flex items-center gap-2">
        <ShieldAlert size={16} className="text-orange-400" />
        <h2 className="text-sm font-semibold text-slate-100">Journey controls</h2>
      </div>
      <p className="mt-1 text-[11px] leading-5 text-slate-500">Choose an input source before starting.</p>

      <div className="mt-4 flex gap-2">
        {modeButton('live', 'Live camera', Camera, onSelectLive)}
        {modeButton('simulation', 'Video simulation', Film, onSelectSimulation)}
      </div>

      <div className={isRunning ? 'driving-actions' : ''}>
      <Button
        type="button"
        variant="secondary"
        className={`mt-3 w-full border-slate-700 bg-slate-950 text-xs text-slate-200 hover:bg-slate-800 ${
          voiceEnabled ? 'border-emerald-500/50 text-emerald-200' : ''
        }`}
        onClick={onToggleVoice}
        aria-pressed={voiceEnabled}
      >
        {voiceEnabled ? <Volume2 size={15} /> : voiceUnsupported ? <VolumeX size={15} /> : <Volume2 size={15} />}
        {voiceUnsupported
          ? 'Voice unavailable · visual alerts on'
          : voiceEnabled
            ? 'Disable voice alerts'
            : 'Enable voice alerts'}
      </Button>

      {!isRunning ? (
        <Button
          type="button"
          className="mt-3 w-full bg-orange-500 text-white hover:bg-orange-600 focus-visible:ring-orange-300"
          disabled={!canStart}
          onClick={onStart}
        >
          <Play size={15} /> Start journey
        </Button>
      ) : (
        <Button
          type="button"
          variant="danger"
          className="mt-3 w-full"
          onClick={onStop}
        >
          <CircleStop size={16} /> Stop journey
        </Button>
      )}
      </div>
      {!isRunning && !canStart && startReason ? (
        <p className="mt-2 text-center text-[11px] leading-5 text-slate-500">{startReason}</p>
      ) : null}
      {isRunning ? (
        <p className="mt-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-orange-300">
          Journey active · keep the device stationary
        </p>
      ) : null}
    </section>
  );
}

export default JourneyControls;
