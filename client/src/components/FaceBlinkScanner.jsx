import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw } from 'lucide-react';
import { Alert } from './ui.jsx';
import { verifyFace } from '../services/biometricService.js';
import { errorMessage, errorCode } from '../services/api.js';

const FRAMES = 3;
const GAP_MS = 600;
const WIDTH = 480;

// Captures 3 frames ~0.6 s apart and sends them to OUR backend. The backend calls the AI service and
// decides. Frames are held in memory only and dropped as soon as the request finishes.
export default function FaceBlinkScanner({ electionId, onVerified }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [phase, setPhase] = useState('idle'); // idle | ready | scanning | verifying | done | error
  const [shot, setShot] = useState(0);
  const [error, setError] = useState('');
  const [retryable, setRetryable] = useState(true);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  async function startCamera() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) { setPhase('error'); setError('This browser cannot access the camera. HTTPS is required outside localhost.'); setRetryable(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setPhase('ready');
    } catch (e) {
      setPhase('error'); setRetryable(true);
      setError(e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings and try again.' : 'No usable camera was found.');
    }
  }

  function grab() {
    const v = videoRef.current;
    const c = document.createElement('canvas');
    c.width = WIDTH; c.height = Math.round((WIDTH * v.videoHeight) / v.videoWidth) || 360;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }

  async function scan() {
    setError(''); setPhase('scanning'); setShot(0);
    const frames = [];
    for (let i = 0; i < FRAMES; i++) {
      if (i) await new Promise((r) => setTimeout(r, GAP_MS));
      frames.push(grab());
      setShot(i + 1);
    }
    setPhase('verifying');
    try {
      await verifyFace(electionId, frames);
      stop(); setPhase('done'); onVerified?.();
    } catch (e) {
      setPhase('error'); setError(errorMessage(e));
      setRetryable(!['FACE_SERVICE_UNAVAILABLE', 'FACE_SERVICE_INVALID', 'NO_REFERENCE_PHOTO', 'RATE_LIMITED'].includes(errorCode(e)));
    } finally { frames.length = 0; }
  }

  const busy = phase === 'scanning' || phase === 'verifying';
  return (
    <div>
      <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl border border-ink-100 bg-paper">
        <video ref={videoRef} playsInline muted className={`h-full w-full -scale-x-100 object-cover ${phase === 'idle' || phase === 'done' ? 'hidden' : ''}`} />
        {(phase === 'idle' || (phase === 'error' && !streamRef.current)) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-text-soft">
            <Camera className="h-10 w-10 text-ink-700" aria-hidden="true" />
            <span className="text-sm">Camera is off</span>
          </div>
        )}
        {phase === 'done' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ok/95 text-white">
            <CheckCircle2 className="h-12 w-12" />
            <span className="font-semibold">Face verified</span>
          </div>
        )}
        {(phase === 'ready' || busy) && (
          <div className="pointer-events-none absolute inset-6 rounded-[50%] border-2 border-dashed border-ink-700/85 shadow-[0_0_0_9999px_rgba(11,17,32,0.35)]" aria-hidden="true" />
        )}
        {busy && (
          <div className="absolute inset-x-0 bottom-0 border-t border-ink-100 bg-paper/90 p-3 text-center text-sm text-text backdrop-blur-sm" role="status">
            {phase === 'scanning' ? `Capturing ${shot} of ${FRAMES}. Keep still and blink naturally.` : 'Checking against your ID photo…'}
            <div className="mx-auto mt-2 flex w-24 justify-center gap-1.5">
              {Array.from({ length: FRAMES }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i < shot ? 'bg-ink-700' : 'bg-ink-100'}`} />
              ))}
            </div>
          </div>
        )}
      </div>

      <Alert tone="error" className="mt-4">{error}</Alert>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        {phase === 'idle' && <button className="btn-primary" onClick={startCamera}><Camera className="h-4 w-4" /> Turn on camera</button>}
        {phase === 'ready' && <button className="btn-primary" onClick={scan}>Start scan</button>}
        {phase === 'error' && retryable && <button className="btn-primary" onClick={() => (streamRef.current ? scan() : startCamera())}><RefreshCw className="h-4 w-4" /> Try again</button>}
      </div>
      {phase === 'ready' && <p className="mt-3 text-center text-sm text-text-soft">Face the camera in good light, remove glasses or masks if you can, then blink once or twice while it scans.</p>}
    </div>
  );
}