export function monitorPreview(video, stream, ready, fail) {
  let active = true;
  const reject = message => {
    if (!active) return;
    active = false;
    fail(message);
  };
  const tracks = stream.getVideoTracks();
  const disconnected = () => {
    reject('Camera disconnected. Reconnect and enable the camera again.');
  };
  const failed = () => {
    reject('Camera playback failed. Check the device and retry.');
  };
  tracks.forEach(track => track.addEventListener('ended', disconnected));
  video.addEventListener('error', failed);
  video.srcObject = stream;
  if (!tracks.length || tracks.some(t => t.readyState === 'ended')) disconnected();
  else video.play().then(() => { if (active) ready(); }, failed);
  return () => {
    active = false;
    tracks.forEach(track => track.removeEventListener('ended', disconnected));
    video.removeEventListener('error', failed);
    video.pause();
    video.srcObject = null;
  };
}
