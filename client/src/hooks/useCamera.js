import { useCallback, useEffect, useRef, useState } from 'react';

const cameraErrors = {
  NotAllowedError: 'Camera permission was denied. Allow camera access in the browser settings.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'The camera is already in use or could not be opened.',
  OverconstrainedError: 'The requested camera is not available.',
  SecurityError: 'Camera access is blocked in this browser context.',
};

function useCamera() {
  const streamRef = useRef(null);
  const requestIdRef = useRef(0);
  const requestingRef = useRef(false);
  const [stream, setStream] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    requestingRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
    setStatus('idle');
  }, []);

  const startCamera = useCallback(async () => {
    if (streamRef.current) return streamRef.current;
    if (requestingRef.current) return null;
    setError('');

    const secureContext =
      typeof window !== 'undefined' && window.isSecureContext;
    if (
      !secureContext ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      const message = !secureContext
        ? 'Camera access requires HTTPS or localhost.'
        : 'This browser does not support live camera access.';
      setError(message);
      setStatus('unavailable');
      return null;
    }

    setStatus('requesting');
    requestingRef.current = true;
    const requestId = ++requestIdRef.current;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (requestId !== requestIdRef.current) {
        nextStream.getTracks().forEach((track) => track.stop());
        return null;
      }
      streamRef.current = nextStream;
      setStream(nextStream);
      setStatus('starting');
      return nextStream;
    } catch (cameraError) {
      if (requestId !== requestIdRef.current) return null;
      const message =
        cameraErrors[cameraError.name] ||
        'The camera could not be started. Check browser permissions and try again.';
      setError(message);
      setStatus('unavailable');
      return null;
    } finally {
      if (requestId === requestIdRef.current) {
        requestingRef.current = false;
      }
    }
  }, []);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
      requestingRef.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    },
    [],
  );

  const playbackReady = useCallback(() => setStatus('ready'), []);
  const playbackFailed = useCallback(message => {
    stopCamera();
    setError(message);
    setStatus('unavailable');
  }, [stopCamera]);

  return { playbackReady, playbackFailed, stream, status, error, startCamera, stopCamera };
}

export default useCamera;
