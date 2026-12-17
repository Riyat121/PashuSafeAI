import { useEffect, useRef, useState } from 'react';
import useAnimalDetection from '../../hooks/useAnimalDetection.js';
import DetectionOverlay from './DetectionOverlay.jsx';

export default function ReportingVehicle({ send, locked }) {
  const videoRef = useRef(null);
  const [url,setUrl] = useState('');
  const [session,setSession] = useState(null);
  const [candidate,setCandidate] = useState(null);
  const [error,setError] = useState('');
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const analysis = useAnimalDetection({
    videoRef, mode:'simulation', sessionId:session, isSampling:Boolean(session),
    onEvents: ({ result,types }) => {
      const match = result.detections?.find(d => types.includes(d.animalType) && d.confidence >= 0.65);
      setCandidate(match && { species:match.animalType, detectionId:result.detectionId, expiresAt:result.expiresAt });
    },
  });
  async function start() {
    setError('');
    try {
      await videoRef.current.play();
      setSession(Date.now());
    } catch { setError('Choose a playable MP4 or WebM.'); }
  }
  function stop() {
    videoRef.current?.pause();
    setSession(null);
    setCandidate(null);
  }
  return <>
    <label>Road footage
      <input type="file" accept="video/mp4,video/webm" onChange={e => {
        const file = e.target.files[0];
        if (!file) return;
        stop();
        setUrl(URL.createObjectURL(file));
        setError('');
      }}/>
    </label>
    {url && <video ref={videoRef} src={url} muted loop playsInline className="w-full max-h-40 rounded-lg bg-black"
      onError={() => { stop(); setError('Cannot decode video. Try another recording.'); }}/>}
    <button disabled={!url} onClick={session ? stop : start}>{session ? 'Stop detection' : 'Start detection'}</button>
    {session && <DetectionOverlay frameResult={analysis.frameResult}/>}
    {(analysis.error || error) && <p role="alert">{analysis.error || error}</p>}
    <button className="primary" disabled={locked || !candidate || candidate.expiresAt <= Date.now() || analysis.frameResult?.expired}
      onClick={() => send('detect',{species:candidate.species, detectionId:candidate.detectionId})}>
      Report AI detection{candidate ? ' · ' + candidate.species : ''}
    </button>
    <button disabled={locked} onClick={() => send('manual')}>Manual demo hazard · cow</button>
    <small>Only sampled frames go to YOLO. Two stable samples are required by default. Reports stay in this room.</small>
  </>;
}
