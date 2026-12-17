import useHazardAlerts from '../hooks/useHazardAlerts.js';
import { formatDistance } from '../utils/mapUtils.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cloud,
  Cpu,
  Expand,
  MapPin,
  Wifi,
  WifiOff,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import CameraFeed from '../components/driver/CameraFeed.jsx';
import DetectionOverlay from '../components/driver/DetectionOverlay.jsx';
import DriverAlert from '../components/driver/DriverAlert.jsx';
import JourneyControls from '../components/driver/JourneyControls.jsx';
import JourneyStats from '../components/driver/JourneyStats.jsx';
import VideoSimulation from '../components/driver/VideoSimulation.jsx';
import useAnimalDetection, {
  DRIVER_CONFIDENCE_THRESHOLD,
  DRIVER_SAMPLE_INTERVAL_MS,
} from '../hooks/useAnimalDetection.js';
import useCamera from '../hooks/useCamera.js';
import useGeolocation from '../hooks/useGeolocation.js';
import useVoiceAlert from '../hooks/useVoiceAlert.js';
import { useOutletContext } from 'react-router-dom';
import { createDriverReporter } from '../services/driverReporter.js';
import detectionApi from '../services/detectionApi.js';

const configuredReportCooldown = Number(
  import.meta.env.VITE_DRIVER_REPORT_COOLDOWN_MS,
);
const REPORT_COOLDOWN_MS =
  Number.isSafeInteger(configuredReportCooldown) &&
  configuredReportCooldown >= 0
    ? configuredReportCooldown
    : 60000;

const emptySimulationLocation = { latitude: '', longitude: '' };

function formatDuration(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

function getSimulationCoordinates(location) {
  const latitudeText = location.latitude.trim();
  const longitudeText = location.longitude.trim();
  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);

  if (
    !latitudeText ||
    !longitudeText ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return { latitude, longitude };
}

function StatusIndicator({ label, value, tone = 'neutral', detail }) {
  const tones = {
    positive: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200',
    warning: 'border-orange-500/25 bg-orange-500/10 text-orange-200',
    danger: 'border-red-500/25 bg-red-500/10 text-red-200',
    neutral: 'border-slate-700 bg-slate-900 text-slate-300',
  };
  const dots = {
    positive: 'bg-emerald-400',
    warning: 'bg-orange-400',
    danger: 'bg-red-400',
    neutral: 'bg-slate-500',
  };

  return (
    <div
      className={`min-w-0 rounded-md border px-3 py-2 ${tones[tone]}`}
      title={detail}
      role="status"
    >
      <div className="flex items-center gap-2">
        <span className={`size-1.5 shrink-0 rounded-full ${dots[tone]}`} />
        <span className="truncate text-[10px] font-semibold uppercase tracking-[0.1em] opacity-70">
          {label}
        </span>
      </div>
      <p className="mt-1 truncate text-xs font-semibold">{value}</p>
    </div>
  );
}

function DriverMode() {
  const [mode, setMode] = useState('live');
  const [journeyActive, setJourneyActive] = useState(false);
  const [journeySessionId, setJourneySessionId] = useState(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [simulationLocation, setSimulationLocation] = useState(
    emptySimulationLocation,
  );
  const [journeyDurationMs, setJourneyDurationMs] = useState(0);
  const [journeyStartedAt, setJourneyStartedAt] = useState(0);
  const [detectionEvents, setDetectionEvents] = useState(0);
  const [voiceWarnings, setVoiceWarnings] = useState(0);
  const [incidentsReported, setIncidentsReported] = useState(0);
  const [reportMessage, setReportMessage] = useState('');
  const [reportError, setReportError] = useState('');
  const [networkOnline, setNetworkOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine,
  );
  const backendStatus = useOutletContext();
  const [fullscreenError, setFullscreenError] = useState('');

  const videoRef = useRef(null);
  const feedPanelRef = useRef(null);
  const journeyActiveRef = useRef(false);
  const reporter = useRef(null);
  const journeyStartTimeRef = useRef(0);

  const camera = useCamera();
  const geolocation = useGeolocation();
  const voice = useVoiceAlert();
  const isSampling =
    journeyActive &&
    (mode === 'live' ? Boolean(camera.stream) : videoPlaying);

  const simulationCoordinates = useMemo(
    () => getSimulationCoordinates(simulationLocation),
    [simulationLocation],
  );

  useEffect(() => {
    if (!journeySessionId) return;
    const current = createDriverReporter({
      simulation: mode === 'simulation',
      cooldownMs: REPORT_COOLDOWN_MS,
      presenceMs: Math.max(3000, DRIVER_SAMPLE_INTERVAL_MS * 2),
      send: detectionApi.reportDetection,
      saved: (count) => setIncidentsReported((total) => total + count),
      notify(message, failed = false) {
        setReportMessage(failed ? '' : message);
        setReportError(failed ? message : '');
      },
    });
    reporter.current = current;
    return () => {
      current.stop();
      reporter.current = null;
    };
  }, [journeySessionId, mode]);

  useEffect(() => {
    reporter.current?.locate(mode === 'live' ? geolocation.position : simulationCoordinates);
  }, [journeySessionId, mode, geolocation.position, simulationCoordinates]);

  const handleDetectionEvents = (event) => {
    if (!journeyActiveRef.current) return;
    const { started, ended } = event;
    reporter.current?.frame(event);
    if (ended.length) voice.resetForSpecies(ended);
    if (started.length) {
      setDetectionEvents((count) => count + 1);
      if (voice.announce(started)) setVoiceWarnings((count) => count + 1);
    }
  };

  const detection = useAnimalDetection({
    videoRef,
    mode,
    sessionId: journeySessionId,
    isSampling,
    onEvents: handleDetectionEvents,
  });

  useEffect(() => {
    const updateNetwork = () => setNetworkOnline(navigator.onLine);
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    return () => {
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
    };
  }, []);

  useEffect(() => {
    if (!journeyActive || !journeyStartedAt) return undefined;
    const updateDuration = () =>
      setJourneyDurationMs(Date.now() - journeyStartTimeRef.current);
    const timer = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timer);
  }, [journeyActive, journeyStartedAt]);

  useEffect(
    () => () => {
      journeyActiveRef.current = false;
      reporter.current?.stop();
      voice.cancel();
    },
    [voice.cancel],
  );

  const canStart =
    mode === 'live'
      ? Boolean(camera.stream && camera.status === 'ready')
      : Boolean(videoReady && simulationCoordinates);
  const startReason =
    mode === 'live'
      ? camera.status === 'unavailable'
        ? 'Camera unavailable. Check permission or use a local test video.'
        : 'Select Live camera and allow camera access before starting.'
      : !videoReady
        ? 'Select a playable MP4 or WebM video first.'
        : 'Enter valid simulated coordinates before starting.';

  const handleSelectLive = () => {
    videoRef.current?.pause();
    setVideoPlaying(false);
    setVideoReady(false);
    setMode('live');
    void camera.startCamera();
  };

  const handleSelectSimulation = () => {
    if (mode === 'simulation') return;
    videoRef.current?.pause();
    setVideoPlaying(false);
    setVideoReady(false);
    camera.stopCamera();
    geolocation.stopWatching();
    setMode('simulation');
  };

  const handleStartJourney = async () => {
    if (!canStart || journeyActive) return;
    if (mode === 'simulation' && videoRef.current?.paused) {
      try {
        await videoRef.current.play();
        setVideoPlaying(true);
      } catch {
        setReportError('The selected video could not be played.');
        return;
      }
    }

    resetJourney();
  };

  const resetJourney = () => {
    reporter.current?.stop();
    voice.cancel();
    const newSessionId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    journeyActiveRef.current = true;
    journeyStartTimeRef.current = Date.now();
    setJourneyStartedAt(journeyStartTimeRef.current);
    setJourneyDurationMs(0);
    setDetectionEvents(0);
    setVoiceWarnings(0);
    setIncidentsReported(0);
    setReportMessage('');
    setReportError('');
    voice.reset();
    setJourneySessionId(newSessionId);
    setJourneyActive(true);
  };

  const handleStopJourney = () => {
    journeyActiveRef.current = false;
    setJourneyDurationMs(Date.now() - journeyStartTimeRef.current);
    setJourneyActive(false);
    setJourneySessionId(null);
    reporter.current?.stop();
    setReportError('');
    setReportMessage('');
    if (camera.status !== "unavailable") camera.stopCamera();
    geolocation.stopWatching();
    voice.cancel();
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    setVideoPlaying(false);
  };

  useEffect(() => {
    if (mode === 'live' && camera.status === 'unavailable' && journeyActive) handleStopJourney();
  }, [camera.status, mode, journeyActive]);

  const toggleVoiceAlerts = () => {
    if (voice.enabled) voice.disable();
    else voice.enable();
  };

  const enableGps = () => {
    setReportMessage('');
    geolocation.startWatching();
  };

  const toggleFullscreen = async () => {
    setFullscreenError('');
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (feedPanelRef.current?.requestFullscreen) {
        await feedPanelRef.current.requestFullscreen();
      } else {
        setFullscreenError('Fullscreen is not supported by this browser.');
      }
    } catch {
      setFullscreenError('Fullscreen could not be enabled.');
    }
  };

  const detections = detection.frameResult?.detections || [];
  const currentConfidence = detections.length
    ? Math.max(...detections.map(({ confidence }) => confidence))
    : null;
  const fix = mode === 'live' ? geolocation.position : simulationCoordinates;
  const nearby = useHazardAlerts(isSampling ? fix : null, journeySessionId, voice, detections);
  const cameraLabel =
    mode === 'simulation'
      ? 'Not used'
      : camera.status === 'ready'
        ? journeyActive
          ? 'Live'
          : 'Ready'
        : camera.status === 'starting' ? 'Starting preview' : camera.status === 'requesting'
          ? 'Permission…'
          : camera.status === 'unavailable'
            ? 'Unavailable'
            : 'Not started';
  const backendLabel =
    backendStatus === 'online'
      ? 'Connected'
      : backendStatus === 'database'
        ? 'Database unavailable'
        : backendStatus === 'offline'
          ? 'Unavailable'
          : 'Checking';
  const aiLabel =
    detection.serviceStatus === 'online'
      ? 'Connected'
      : detection.serviceStatus === 'unavailable'
        ? 'Unavailable'
        : 'Waiting for frame';
  const gpsLabel =
    mode === 'simulation'
      ? simulationCoordinates
        ? 'Simulated'
        : 'Not configured'
      : geolocation.status === 'ready'
        ? 'Available'
        : geolocation.status === 'requesting'
          ? 'Waiting for permission'
          : geolocation.status === 'unavailable'
            ? 'Unavailable'
            : 'Not enabled';
  const statusTone = (state) =>
    ['Live', 'Ready', 'Connected', 'Available', 'Simulated', 'Online'].includes(state)
      ? 'positive'
      : ['Unavailable', 'Database unavailable'].includes(state)
        ? 'danger'
        : ['Permission…', 'Waiting for permission', 'Waiting for frame'].includes(state)
          ? 'warning'
          : 'neutral';

  return (
    <div ref={feedPanelRef} className="driver-view -mx-4 -my-6 min-h-[calc(100vh-72px)] bg-[#0b1220] px-4 py-5 text-slate-100 sm:-mx-7 sm:-my-8 sm:px-7 sm:py-7">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <p className="text-xs text-slate-300"><a className="font-semibold text-amber-300" href="/journey">Receive warnings without camera →</a> · Stationary preview · Camera access is opt-in. No microphone is requested.</p>

        <div className="flex items-start gap-3 rounded-md border border-red-500/35 bg-red-950/35 px-4 py-3.5">
          <AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-300" />
          <p className="text-xs leading-5 text-red-100">
            <strong className="font-semibold">Stationary testing only.</strong> Do not operate this prototype while driving or rely on it for safety decisions. Detection can be delayed, unavailable, or incorrect; no detection does not mean the road is safe.
          </p>
        </div>

            <section data-zone={nearby.alert?.zone} className="road-alert rounded-lg border border-slate-700 bg-slate-900 p-4" aria-live="polite">
              <h3 className="text-xs font-semibold text-slate-300">Nearby verified hazards</h3>
              <div className="my-2 text-sm font-semibold text-orange-200">
                {!isSampling ? 'Monitoring paused' : !fix ? 'Waiting for location' :
                  nearby.alert ?
                  [nearby.alert.zone, nearby.alert.animalType, formatDistance(nearby.alert.distance),
                    nearby.alert.trend === 'Unknown' ? null : nearby.alert.trend,nearby.alert.reportCount + (nearby.alert.reportCount === 1 ? ' report' : ' reports')].filter(Boolean).join(' \u00b7 ') : nearby.error ? 'Nearby service unavailable' : !nearby.ready ? 'Checking nearby reports…' : 'No active reports in the monitoring radius'}
              </div>
              {nearby.error && nearby.alert && <p role="alert">Refresh failed · Last known verified report</p>}
              <p className="text-xs text-slate-400">
                {mode === 'simulation' && 'Real reports near your simulated coordinates. '}
                Prototype thresholds only. Straight-line distance cannot distinguish parallel roads or opposite carriageways.
              </p>
            </section>
        <div className="driver-grid grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.75fr)]">
          <div className="min-w-0 space-y-4">
            <div className="min-w-0">
              {mode === 'live' ? (
                <CameraFeed
                  videoRef={videoRef}
                  playbackReady={camera.playbackReady} playbackFailed={camera.playbackFailed}
                  stream={camera.stream}
                  cameraStatus={camera.status}
                  cameraError={camera.error}
                  onEnableCamera={handleSelectLive}
                  onFullscreen={toggleFullscreen}
                />
              ) : (
                <VideoSimulation
                  videoRef={videoRef}
                  location={simulationLocation}
                  onLocationChange={(field, value) =>
                    setSimulationLocation((current) => ({
                      ...current,
                      [field]: value,
                    }))
                  }
                  onPlaybackChange={setVideoPlaying}
                  onRestart={resetJourney}
                  onFinish={handleStopJourney}
                  onVideoReady={setVideoReady}
                  onFullscreen={toggleFullscreen}
                  journeyActive={journeyActive}
                />
              )}
            </div>

            {fullscreenError ? (
              <p className="text-xs text-red-300" role="status">{fullscreenError}</p>
            ) : null}
            {mode === 'live' && geolocation.error ? (
              <p className="text-xs text-orange-200" role="status">{geolocation.error}</p>
            ) : null}


            <DriverAlert
              frameResult={detection.frameResult}
              detectionError={detection.error}
              reportError={reportError}
              reportMessage={reportMessage}
              voiceEnabled={voice.enabled}
              voiceUnsupported={voice.unsupported}
            />

          </div>

          <aside className="space-y-4">
            <JourneyControls
              mode={mode}
              isRunning={journeyActive}
              voiceEnabled={voice.enabled}
              voiceUnsupported={voice.unsupported}
              canStart={canStart}
              startReason={startReason}
              onSelectLive={handleSelectLive}
              onSelectSimulation={handleSelectSimulation}
              onStart={handleStartJourney}
              onStop={handleStopJourney}
              onToggleVoice={toggleVoiceAlerts}
            />

            {mode === 'live' ? (
              <section className="rounded-lg border border-slate-700 bg-slate-900/80 p-4">
                <div className="flex items-center gap-2">
                  <MapPin size={15} className="text-orange-300" />
                  <h3 className="text-xs font-semibold text-slate-100">Live GPS consent</h3>
                </div>
                <p className="mt-1.5 text-[11px] leading-5 text-slate-400">
                  Location is used only after you enable it. Detection continues without GPS, but automatic incident reporting is disabled.
                </p>
                {geolocation.position ? (
                  <div className="mt-3 rounded border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-300">
                    <p>{geolocation.position.latitude.toFixed(5)}, {geolocation.position.longitude.toFixed(5)}</p>
                    <p className="mt-1 text-slate-500">
                      Accuracy ±{Math.round(geolocation.position.accuracy)} m
                      {geolocation.position.heading !== null ? ` · heading ${Math.round(geolocation.position.heading)}°` : ''}
                      {geolocation.position.speed !== null ? ` · ${(geolocation.position.speed * 3.6).toFixed(1)} km/h` : ''}
                    </p>
                    <p className="mt-1 text-slate-500">Updated {new Date(geolocation.position.timestamp).toLocaleTimeString()}</p>
                  </div>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3 min-h-9 w-full border-slate-700 bg-slate-950 text-xs text-slate-200 hover:bg-slate-800"
                  disabled={geolocation.status === 'requesting' || geolocation.status === 'ready'}
                  onClick={enableGps}
                >
                  <MapPin size={14} />
                  {geolocation.status === 'requesting'
                    ? 'Waiting for permission…'
                    : geolocation.status === 'ready'
                      ? 'GPS enabled'
                      : geolocation.status === 'unavailable'
                        ? 'Retry GPS permission'
                        : 'Enable live GPS'}
                </Button>
              </section>
            ) : null}

            <div className="rounded-md border border-slate-800 bg-slate-900/50 px-4 py-3 text-[10px] leading-5 text-slate-500">
              AI detection depends on Express, the Python service, network latency, camera/video quality, and model confidence. Camera detections do not estimate distance or collision risk.
            </div>
          </aside>
        </div>

        <details className="rounded-lg border border-slate-700 p-4 space-y-4">
          <summary className="cursor-pointer font-semibold">Journey statistics &amp; diagnostics</summary>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          <StatusIndicator
            label="Camera"
            value={cameraLabel}
            tone={statusTone(cameraLabel)}
            detail={camera.error || undefined}
          />
          <StatusIndicator
            label="AI service"
            value={aiLabel}
            tone={statusTone(aiLabel)}
            detail="Status updates after the first frame analysis."
          />
          <StatusIndicator
            label="Backend / database"
            value={backendLabel}
            tone={statusTone(backendLabel)}
          />
          <StatusIndicator
            label="GPS"
            value={gpsLabel}
            tone={statusTone(gpsLabel)}
            detail={
              mode === 'live' && geolocation.position
                ? `Latest accuracy ${Math.round(geolocation.position.accuracy)} m`
                : mode === 'simulation'
                  ? 'Manual simulation location only'
                  : geolocation.error || 'GPS permission is requested only after you enable it.'
            }
          />
          <StatusIndicator
            label="Network"
            value={networkOnline ? 'Online' : 'Offline'}
            tone={networkOnline ? 'positive' : 'danger'}
          />
        </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-800 bg-slate-900/70 px-4 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Latest model output</p>
                <p className="mt-1 text-xs text-slate-200">
                  {currentConfidence === null
                    ? 'Confidence: —'
                    : `Highest confidence: ${Math.round(currentConfidence * 100)}%`}
                  <span className="mx-2 text-slate-600">·</span>
                  Processing: {detection.frameResult ? `${Math.round(detection.frameResult.processingTimeMs)} ms` : '—'}
                </p>
              </div>
              <p className="text-[10px] text-slate-500">
                Sampling every {Math.round(DRIVER_SAMPLE_INTERVAL_MS / 100) / 10}s · threshold {Math.round(DRIVER_CONFIDENCE_THRESHOLD * 100)}%
              </p>
            </div>

            <DetectionOverlay frameResult={detection.frameResult} />            <JourneyStats
              values={{
                duration: formatDuration(journeyDurationMs),
                framesAnalyzed: detection.framesAnalyzed.toLocaleString(),
                detectionEvents: detectionEvents.toLocaleString(),
                voiceWarnings: voiceWarnings.toLocaleString(),
                incidentsReported: incidentsReported.toLocaleString(),
                averageInferenceMs: Math.round(detection.averageInferenceMs).toLocaleString(),
              }}
            />

        </details>
        {camera.status === 'unavailable' && mode === 'live' ? (
          <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-950/25 p-3 text-xs text-red-200">
            <Camera size={15} className="mt-0.5 shrink-0" />
            {camera.error}
          </div>
        ) : null}
        {backendStatus === 'offline' || !networkOnline ? (
          <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-950/25 p-3 text-xs text-red-200" role="alert">
            {networkOnline ? <Cloud size={15} /> : <WifiOff size={15} />}
            {networkOnline
              ? 'Express is unavailable. No new frames can be analyzed.'
              : 'Browser reports offline. Local services may still be reachable.'}
          </div>
        ) : backendStatus === 'online' ? (
          <div className="sr-only" aria-live="polite">
            <CheckCircle2 size={1} />
            Backend connected
          </div>
        ) : (
          <div className="sr-only" aria-live="polite">
            <Wifi size={1} />
            Checking backend status
          </div>
        )}
      </div>
    </div>
  );
}

export default DriverMode;
