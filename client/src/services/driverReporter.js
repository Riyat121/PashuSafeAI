const GPS_MAX_AGE = 15000;
const delays = [1000, 2000, 4000];

export function freshPosition(position, now) {
  return position && Number.isFinite(position.timestamp) &&
    position.timestamp <= now && now - position.timestamp <= GPS_MAX_AGE &&
    Number.isFinite(position.latitude) && Math.abs(position.latitude) <= 90 &&
    Number.isFinite(position.longitude) && Math.abs(position.longitude) <= 180;
}

// One coordinator per journey. Refresh the waiting frame, but pin a submitted
// reference and its coordinates across retries in case a response was lost.
export function createDriverReporter({
  send, notify, saved, cooldownMs, presenceMs, simulation,
  now = Date.now, schedule = setTimeout, cancel = clearTimeout,
}) {
  // Scope server cooldowns to one journey without retaining an identifier.
  const journeyId=crypto.getRandomValues(new Uint32Array(4)).join('-');
  let latest;
  let position;
  let job;
  let stopped = false;
  // One bounded attempt sequence per continuous sighting in a location.
  // Only confirmed writes start a time-based cooldown across sightings.
  const handled = new Map();
  const cooldowns = new Map();
  const key = (type, point) => [type, point.latitude.toFixed(3), point.longitude.toFixed(3)].join(':');

  function present() {
    return latest && latest.until > now() && latest.expiresAt > now();
  }

  function pump() {
    if (stopped || job || !present() || latest.consumed || !latest.types.length) return;
    if (!simulation && !freshPosition(position, now())) {
      notify('Detection continues while waiting for a fresh GPS fix.');
      return;
    }
    if (!position) return;
    const { latitude, longitude, timestamp } = position;
    for (const [id, expiry] of cooldowns) if (expiry <= now()) cooldowns.delete(id);
    const animalTypes = latest.types.filter(type =>
      handled.get(type) !== key(type, position) && !cooldowns.has(key(type, position)));
    if (!animalTypes.length) return;
    const payload = { detectionId: latest.id, latitude, longitude, animalTypes };
    if (!simulation) Object.assign(payload,{locationTimestamp:timestamp,journeyId});
    latest.consumed = true;
    for (const type of animalTypes) handled.set(type, key(type, position));
    job = { payload, expiresAt: latest.expiresAt, attempt: 0, controller: new AbortController() };
    attempt(job);
  }

  async function attempt(current) {
    if (stopped || job !== current) return;
    const { payload, controller } = current;
    if (!present() || current.expiresAt <= now() ||
        !payload.animalTypes.every(type => latest.types.includes(type)) ||
        (!simulation && !freshPosition({ ...payload, timestamp: payload.locationTimestamp }, now()))) {
      job = null;
      notify('Report stopped because the sighting or GPS fix is no longer current.');
      pump();
      return;
    }
    notify(simulation ? 'Checking simulation report...' : 'Submitting sighting...');
    try {
      const data = await send(payload, controller.signal);
      if (stopped || job !== current) return;
      for (const incident of data.incidents) {
        cooldowns.set(key(incident.animalType, payload), now() + cooldownMs);
      }
      // An acknowledged replay can be our first confirmation after a lost response.
      if (data.incidents.length && (!data.duplicate || current.attempt > 0)) {
        saved(data.incidents.length);
      }
      notify(data.dryRun ? 'Simulation complete. No incident was saved.' :
        data.cooldownSuppressed ? 'A similar incident was recently saved here.' :
        data.incidents.length ? 'Sighting recorded.' : 'No eligible incident.');
    } catch (error) {
      if (stopped || job !== current) return;
      const status = error.response?.status ?? error.status;
      const transient = !status || [408, 409, 429, 500, 502, 503, 504].includes(status);
      const delay = delays[current.attempt++];
      if (transient && delay && now() + delay < current.expiresAt) {
        notify('Report interrupted. Retrying shortly...');
        current.timer = schedule(() => attempt(current), delay);
        return;
      }
      notify(status === 404 ? 'Detection reference expired.' : 'Report failed. Detection continues.', true);
    }
    job = null;
    pump();
  }

  return {
    frame({ result, types, ended, capturedAt = now() }) {
      for (const type of ended) handled.delete(type);
      latest = { id: result.detectionId, expiresAt: result.expiresAt,
        until: capturedAt + presenceMs, types };
      if (!latest.id) latest = null;
      pump();
    },
    locate(point) {
      position = point;
      pump();
    },
    stop() {
      stopped = true;
      if (job) {
        cancel(job.timer);
        job.controller.abort();
      }
      latest = job = null;
    },
  };
}
