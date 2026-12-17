import { randomUUID } from 'node:crypto';

const readPositiveInteger = (value, fallback) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const createDetectionReferenceStore = ({
  ttlMs,
  maxEntries,
  now = Date.now,
  createId = randomUUID,
}) => {
  const references = new Map();

  const pruneExpired = () => {
    const currentTime = now();
    for (const [id, reference] of references) {
      if (reference.expiresAt <= currentTime && reference.reportState !== 'reporting') {
        references.delete(id);
      }
    }
  };

  const get = (id) => {
    const reference = references.get(id);
    if (!reference) {
      return null;
    }
    if (
      reference.expiresAt <= now() &&
      reference.reportState !== 'reporting'
    ) {
      references.delete(id);
      return null;
    }
    return reference;
  };

  return {
    create({ detection, mode, observedAt=new Date(now()) }) {
      pruneExpired();
      while (references.size >= maxEntries) {
        const oldestId = [...references].find(
          ([, reference]) => reference.reportState !== 'reporting',
        )?.[0];
        if (!oldestId) return null;
        references.delete(oldestId);
      }

      const id = createId();
      references.set(id, {
        detection,
        mode,
        observedAt,
        expiresAt: now() + ttlMs,
        reportState: 'ready',
        reportResult: null,
      });
      return id;
    },
    get,
    beginReport(id) {
      const reference = get(id);
      if (!reference) {
        return { state: 'missing' };
      }
      if (reference.reportState === 'reporting') {
        return { state: 'reporting' };
      }
      if (reference.reportState === 'reported') {
        return { state: 'reported', result: reference.reportResult };
      }

      reference.reportState = 'reporting';
      return { state: 'claimed', reference };
    },
    completeReport(id, result) {
      const reference = get(id);
      if (!reference) return;
      reference.reportState = 'reported';
      reference.reportResult = result;
    },
    releaseReport(id) {
      const reference = get(id);
      if (reference?.reportState === 'reporting') {
        reference.reportState = 'ready';
      }
    },
    clear() {
      references.clear();
    },
    get size() {
      pruneExpired();
      return references.size;
    },
  };
};

const createReportCooldownGate = ({ cooldownMs, maxEntries, now = Date.now }) => {
  const cooldowns = new Map();
  const pending = new Set();

  const pruneExpired = () => {
    const currentTime = now();
    for (const [key, expiresAt] of cooldowns) {
      if (expiresAt <= currentTime) {
        cooldowns.delete(key);
      }
    }
  };

  return {
    reserve(keys) {
      pruneExpired();
      const available = keys.filter((key) => !cooldowns.has(key));
      if (available.some((key) => pending.has(key))) return null;
      for (const key of available) pending.add(key);
      return available;
    },
    commit(key) {
      pending.delete(key);
      cooldowns.set(key, now() + cooldownMs);
      while (cooldowns.size > maxEntries) {
        const oldestKey = cooldowns.keys().next().value;
        if (!oldestKey) break;
        cooldowns.delete(oldestKey);
      }
    },
    release(key) {
      pending.delete(key);
    },
    clear() {
      pending.clear();
      cooldowns.clear();
    },
  };
};

const referenceTtlMs = readPositiveInteger(
  process.env.DETECTION_REFERENCE_TTL_MS,
  120000,
);
const maxReferenceEntries = readPositiveInteger(
  process.env.DETECTION_REFERENCE_MAX_ENTRIES,
  500,
);
const reportCooldownMs = readPositiveInteger(
  process.env.DRIVER_REPORT_COOLDOWN_MS,
  60000,
);

const detectionReferenceStore = createDetectionReferenceStore({
  ttlMs: referenceTtlMs,
  maxEntries: maxReferenceEntries,
});
const reportCooldownGate = createReportCooldownGate({
  cooldownMs: reportCooldownMs,
  maxEntries: maxReferenceEntries,
});

export {
  createDetectionReferenceStore,
  createReportCooldownGate,
  detectionReferenceStore,
  reportCooldownGate,
};
