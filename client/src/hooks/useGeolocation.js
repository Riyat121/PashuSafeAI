import { useCallback, useEffect, useRef, useState } from 'react';

const initialState = {
  position: null,
  status: 'idle',
  error: '',
};

function useGeolocation() {
  const watchIdRef = useRef(null);
  const [state, setState] = useState(initialState);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    setState(initialState);
  }, []);

  const startWatching = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState({ position: null, status: 'unavailable', error: 'Geolocation is not supported by this browser.' });
      return false;
    }
    if (!window.isSecureContext) {
      setState({ position: null, status: 'unavailable', error: 'Location access requires HTTPS or localhost.' });
      return false;
    }
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = null;

    setState((current) => ({ ...current, status: 'requesting', error: '' }));
    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        ({ coords, timestamp }) => {
          setState({
            status: 'ready',
            error: '',
            position: {
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
              timestamp,
              heading: coords.heading,
              speed: coords.speed,
            },
          });
        },
        (geoError) => {
          const message =
            geoError.code === geoError.PERMISSION_DENIED
              ? 'Location permission was denied. Detection will continue without automatic reporting.'
              : 'GPS position is unavailable. Detection will continue without automatic reporting.';
          setState({ position: null, status: 'unavailable', error: message });
          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
      );
      return true;
    } catch {
      watchIdRef.current = null;
      setState({
        position: null,
        status: 'unavailable',
        error: 'Browser location access could not be started.',
      });
      return false;
    }
  }, []);

  useEffect(
    () => () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    },
    [],
  );

  // Stationary browsers may keep the same fix indefinitely. Permit a fresh watch.
  useEffect(() => {
    if (!state.position) return;
    const remaining = state.position.timestamp + 15000 - Date.now();
    const timer = window.setTimeout(() => {
      setState(current => current.position === state.position
        ? { position: null, status: 'unavailable', error: 'GPS fix expired. Waiting for a new fix or retry GPS.' }
        : current);
    }, Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [state.position]);

  return { ...state, startWatching, stopWatching };
}

export default useGeolocation;
