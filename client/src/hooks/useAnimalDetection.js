import { useEffect, useRef, useState } from 'react';
import { getApiError } from '../services/api.js';
import detectionApi from '../services/detectionApi.js';

const configuredInterval = Number(import.meta.env.VITE_DRIVER_SAMPLE_INTERVAL_MS);
const configuredThreshold = Number(import.meta.env.VITE_DRIVER_CONFIDENCE_THRESHOLD);
const configuredStability = Number(import.meta.env.VITE_DRIVER_STABILITY_FRAMES);
const configuredClearFrames = Number(import.meta.env.VITE_DRIVER_CLEAR_FRAMES);

export const DRIVER_SAMPLE_INTERVAL_MS =
  Number.isSafeInteger(configuredInterval) && configuredInterval >= 500
    ? configuredInterval
    : 1500;
export const DRIVER_CONFIDENCE_THRESHOLD =
  Number.isFinite(configuredThreshold) &&
  configuredThreshold >= 0 &&
  configuredThreshold <= 1
    ? configuredThreshold
    : 0.65;
export const DRIVER_STABILITY_FRAMES =
  Number.isSafeInteger(configuredStability) && configuredStability > 0
    ? configuredStability
    : 2;
export const DRIVER_CLEAR_FRAMES =
  Number.isSafeInteger(configuredClearFrames) && configuredClearFrames > 0
    ? configuredClearFrames
    : 2;

const createPresenceTracker = () => ({
  active: new Set(),
  stableFrames: new Map(),
  missingFrames: new Map(),
});

const captureFrame = (video, canvas) =>
  new Promise((resolve, reject) => {
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    if (!sourceWidth || !sourceHeight) {
      reject(new Error('The video frame is not ready yet.'));
      return;
    }

    const scale = Math.min(1, 640 / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    context.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('The current video frame could not be encoded.'));
          return;
        }
        resolve({ blob, width, height });
      },
      'image/jpeg',
      0.82,
    );
  });

const getSafeErrorMessage = (error) => {
  if (error.code === 'ECONNABORTED') {
    return 'Analysis is taking too long. Sampling will resume when the request ends.';
  }
  return getApiError(error).message;
};

function useAnimalDetection({
  videoRef,
  mode,
  sessionId,
  isSampling,
  onEvents,
}) {
  const [frameResult, setFrameResult] = useState(null);
  const [framesAnalyzed, setFramesAnalyzed] = useState(0);
  const [averageInferenceMs, setAverageInferenceMs] = useState(0);
  const [serviceStatus, setServiceStatus] = useState('unknown');
  const [error, setError] = useState('');
  const videoCanvasRef = useRef(null);
  const requestRef = useRef(null);
  const activeSessionRef = useRef(null);
  const latestFrameUrlRef = useRef(null);
  const expiryTimerRef = useRef(null);
  const sequenceRef = useRef(0);
  const metricsRef = useRef({ frames: 0, totalMs: 0 });
  const retryRef = useRef({ failures: 0, retryAt: 0 });
  const presenceRef = useRef(createPresenceTracker());
  const onEventsRef = useRef(onEvents);

  useEffect(() => {
    onEventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    const clearOverlay = () => {
      if (expiryTimerRef.current !== null) {
        window.clearTimeout(expiryTimerRef.current);
        expiryTimerRef.current = null;
      }
      if (latestFrameUrlRef.current) {
        URL.revokeObjectURL(latestFrameUrlRef.current);
        latestFrameUrlRef.current = null;
      }
      setFrameResult(null);
    };

    if (!sessionId) {
      activeSessionRef.current = null;
      setServiceStatus('unknown');
      setError('');
      requestRef.current?.abort();
      requestRef.current = null;
      presenceRef.current = createPresenceTracker();
      clearOverlay();
      return undefined;
    }

    if (activeSessionRef.current !== sessionId) {
      activeSessionRef.current = sessionId;
      metricsRef.current = { frames: 0, totalMs: 0 };
      presenceRef.current = createPresenceTracker();
      setFramesAnalyzed(0);
      setAverageInferenceMs(0);
      setServiceStatus('unknown');
      setError('');
      retryRef.current = { failures: 0, retryAt: 0 };
      clearOverlay();
    }

    if (!isSampling) {
      requestRef.current?.abort();
      requestRef.current = null;
      clearOverlay();
      return undefined;
    }

    let cancelled = false;
    const sampleFrame = async () => {
      const video = videoRef.current;
      if (
        cancelled ||
        requestRef.current ||
        Date.now() < retryRef.current.retryAt ||
        !video ||
        video.seeking ||
        video.paused ||
        video.ended ||
        video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
      ) {
        return;
      }

      const controller = new AbortController();
      requestRef.current = controller;
      let frameUrl = null;
      try {
        const canvas = videoCanvasRef.current || document.createElement('canvas');
        videoCanvasRef.current = canvas;
        const capturedAt = Date.now();
        const frame = await captureFrame(video, canvas);
        if (controller.signal.aborted) return;

        frameUrl = URL.createObjectURL(frame.blob);
        const result = await detectionApi.analyzeFrame(
          frame.blob,
          mode,
          controller.signal,
        );
        if (
          cancelled ||
          controller.signal.aborted ||
          activeSessionRef.current !== sessionId
        ) {
          URL.revokeObjectURL(frameUrl);
          return;
        }

        setServiceStatus('online');
        setError('');
        retryRef.current = { failures: 0, retryAt: 0 };
        metricsRef.current.frames += 1;
        metricsRef.current.totalMs += result.processingTimeMs;
        setFramesAnalyzed(metricsRef.current.frames);
        setAverageInferenceMs(
          metricsRef.current.totalMs / metricsRef.current.frames,
        );

        if (latestFrameUrlRef.current) {
          URL.revokeObjectURL(latestFrameUrlRef.current);
        }
        latestFrameUrlRef.current = frameUrl;
        sequenceRef.current += 1;
        const sampleId = sequenceRef.current;
        const visibleDetections = result.detections.filter(
          (detection) =>
            detection.confidence >= DRIVER_CONFIDENCE_THRESHOLD,
        );
        setFrameResult({
          ...result,
          frameUrl,
          detections: visibleDetections,
          sampledAt: capturedAt,
          sampleId,
          expired: false,
        });

        if (expiryTimerRef.current !== null) {
          window.clearTimeout(expiryTimerRef.current);
        }
        expiryTimerRef.current = window.setTimeout(() => {
          setFrameResult((current) =>
            current?.sampleId === sampleId
              ? {
                  ...current,
                  animalDetected: false,
                  animalCount: 0,
                  animalCountsByType: {},
                  detections: [],
                  expired: true,
                }
              : current,
          );
        }, Math.max(DRIVER_SAMPLE_INTERVAL_MS * 2, 3000));

        const tracker = presenceRef.current;
        const presentTypes = new Set(
          result.detections
            .filter(
              (detection) =>
                detection.confidence >= DRIVER_CONFIDENCE_THRESHOLD,
            )
            .map(({ animalType }) => animalType),
        );
        const started = [];
        const ended = [];

        for (const animalType of presentTypes) {
          tracker.missingFrames.delete(animalType);
          if (tracker.active.has(animalType)) continue;
          const stableFrames =
            (tracker.stableFrames.get(animalType) || 0) + 1;
          tracker.stableFrames.set(animalType, stableFrames);
          if (stableFrames >= DRIVER_STABILITY_FRAMES) {
            tracker.active.add(animalType);
            tracker.stableFrames.delete(animalType);
            started.push(animalType);
          }
        }

        for (const animalType of tracker.active) {
          if (presentTypes.has(animalType)) continue;
          const missingFrames =
            (tracker.missingFrames.get(animalType) || 0) + 1;
          tracker.missingFrames.set(animalType, missingFrames);
          if (missingFrames >= DRIVER_CLEAR_FRAMES) {
            tracker.active.delete(animalType);
            tracker.missingFrames.delete(animalType);
            tracker.stableFrames.delete(animalType);
            ended.push(animalType);
          }
        }
        for (const animalType of tracker.stableFrames.keys()) {
          if (!presentTypes.has(animalType)) {
            tracker.stableFrames.set(animalType, 0);
          }
        }

        const types = [...presentTypes].filter((type) => tracker.active.has(type));
        onEventsRef.current?.({ started, ended, types, result, capturedAt });
      } catch (requestError) {
        if (frameUrl) URL.revokeObjectURL(frameUrl);
        if (!cancelled && !controller.signal.aborted) {
          onEventsRef.current?.({ started: [], ended: [], types: [], result: {} });
          presenceRef.current.stableFrames.clear();
          retryRef.current.failures += 1;
          retryRef.current.retryAt =
            Date.now() +
            Math.min(
              30000,
              DRIVER_SAMPLE_INTERVAL_MS * 2 ** (retryRef.current.failures - 1),
            );
          setServiceStatus('unavailable');
          setError(getSafeErrorMessage(requestError));
        }
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
        }
      }
    };

    const intervalId = window.setInterval(
      sampleFrame,
      DRIVER_SAMPLE_INTERVAL_MS,
    );
    sampleFrame();

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      if (requestRef.current) {
        requestRef.current.abort();
        requestRef.current = null;
      }
      clearOverlay();
    };
  }, [isSampling, mode, sessionId, videoRef]);

  useEffect(
    () => () => {
      requestRef.current?.abort();
      if (latestFrameUrlRef.current) {
        URL.revokeObjectURL(latestFrameUrlRef.current);
      }
      if (expiryTimerRef.current !== null) {
        window.clearTimeout(expiryTimerRef.current);
      }
    },
    [],
  );

  return {
    frameResult,
    framesAnalyzed,
    averageInferenceMs,
    serviceStatus,
    error,
  };
}

export default useAnimalDetection;
