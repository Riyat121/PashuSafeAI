import { useCallback, useEffect, useRef, useState } from 'react';

const configuredCooldown = Number(
  import.meta.env.VITE_DRIVER_ALERT_COOLDOWN_MS,
);
const ALERT_COOLDOWN_MS =
  Number.isSafeInteger(configuredCooldown) && configuredCooldown >= 0
    ? configuredCooldown
    : 30000;

const speciesLabels = {
  cow: 'cattle',
  buffalo: 'cattle',
  dog: 'dog',
  goat: 'goat',
  horse: 'horse',
  sheep: 'sheep',
};

function useVoiceAlert() {
  const [enabled, setEnabled] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const lastSpeech = useRef(0);
  const nearbySpeaking = useRef(false);
  const announcedAtRef = useRef(new Map());

  const cancel = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const enable = useCallback(() => {
    if (
      typeof window === 'undefined' ||
      !window.speechSynthesis ||
      typeof window.SpeechSynthesisUtterance !== 'function'
    ) {
      setUnsupported(true);
      return false;
    }
    setUnsupported(false);
    setEnabled(true);
    return true;
  }, []);

  const disable = useCallback(() => {
    setEnabled(false);
    cancel();
  }, [cancel]);

  const announce = useCallback(
    (animalTypes) => {
      if (!enabled || !window.speechSynthesis) return false;
      const types = [...new Set(animalTypes)].sort();
      if (types.length === 0) return false;

      const now = Date.now();
      if (now - lastSpeech.current < 5500 || window.speechSynthesis.speaking) return false;
      const key = types.join(',');
      const lastAnnouncement = announcedAtRef.current.get(key) || 0;
      if (now - lastAnnouncement < ALERT_COOLDOWN_MS) return false;

      nearbySpeaking.current = false;
      lastSpeech.current = now;
      announcedAtRef.current.set(key, now);
      const labels = [...new Set(types.map((type) => speciesLabels[type] || 'animal'))];
      const message =
        labels.length === 1
          ? `Caution. ${labels[0]} detected.`
          : `Caution. ${labels.join(' and ')} detected.`;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(
        new window.SpeechSynthesisUtterance(message),
      );
      return true;
    },
    [enabled],
  );

  const speakNearby = useCallback(message => {
    if (!enabled || !window.speechSynthesis || window.speechSynthesis.speaking ||
        Date.now() - lastSpeech.current < 5500) return false;
    lastSpeech.current = Date.now();
    nearbySpeaking.current = true;
    window.speechSynthesis.speak(new window.SpeechSynthesisUtterance(message));
    return true;
  }, [enabled]);
  const cancelNearby = useCallback(() => {
    if (nearbySpeaking.current) cancel();
    nearbySpeaking.current = false;
  }, [cancel]);

  const resetForSpecies = useCallback((endedTypes) => {
    const ended = new Set(endedTypes);
    for (const key of announcedAtRef.current.keys()) {
      if (key.split(',').some((type) => ended.has(type))) {
        announcedAtRef.current.delete(key);
      }
    }
  }, []);

  const reset = useCallback(() => {
    announcedAtRef.current.clear();
  }, []);

  useEffect(() => () => cancel(), [cancel]);

  return {
    enabled,
    unsupported,
    enable,
    disable,
    announce, speakNearby, cancelNearby,
    resetForSpecies,
    reset,
    cancel,
  };
}

export default useVoiceAlert;
