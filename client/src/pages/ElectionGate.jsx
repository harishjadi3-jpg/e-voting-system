import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Camera, Fingerprint, ShieldCheck, Check } from 'lucide-react';
import FaceBlinkScanner from '../components/FaceBlinkScanner.jsx';
import FingerprintScanner from '../components/FingerprintScanner.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { Alert } from '../components/ui.jsx';
import { getEligibility } from '../services/electionService.js';
import { authorize } from '../services/votingService.js';
import { errorMessage } from '../services/api.js';

const FACE = { k: 'face', label: 'Face check', Icon: Camera };
const DEVICE = { k: 'device', label: 'Device check', Icon: Fingerprint };
const TOKEN = { k: 'token', label: 'Ballot access', Icon: ShieldCheck };

// The set of required factors comes from the SERVER (eligibility.requirements.faceVerification).
// Face verification is a future module: when it is not enabled, the step is not shown and nothing is simulated.
export default function ElectionGate() {
  const { id } = useParams();
  const nav = useNavigate();
  const [elig, setElig] = useState(null);
  const [step, setStep] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { getEligibility(id).then(setElig).catch((e) => setError(errorMessage(e))); }, [id]);

  const face = elig?.requirements?.faceVerification;
  const faceRequired = !!face?.required;
  const steps = faceRequired ? [FACE, DEVICE, TOKEN] : [DEVICE, TOKEN];
  const current = step ?? steps[0].k;

  async function getAccess() {
    setStep('token'); setError('');
    try { await authorize(id); nav(`/elections/${id}/vote`, { replace: true }); }
    catch (e) { setError(errorMessage(e)); setStep(steps[0].k); }
  }

  if (!elig && !error) return <LoadingSpinner label="Checking eligibility" />;
  if (!elig) return <div className="mx-auto max-w-lg space-y-4"><Alert tone="error" title="Could not load this election">{error}</Alert><Link className="btn-secondary" to={`/elections/${id}`}>Back to election</Link></div>;

  const blocker =
    elig.blockers[0]?.message ||
    (faceRequired && face.status === 'not_configured' && 'Face verification is required but the service is not configured. Voting is blocked.') ||
    (faceRequired && !elig.requirements.hasReferencePhoto && 'No official ID photo is on file.') ||
    null;
  if (!elig.canVote || blocker)
    return <div className="mx-auto max-w-lg space-y-4"><Alert tone="error" title="You can't vote in this election right now">{blocker}</Alert><Link className="btn-secondary" to={`/elections/${id}`}>Back to election</Link></div>;

  const idx = steps.findIndex((s) => s.k === current);
  return (
    <div className="mx-auto max-w-xl">
      <ol className="mb-6 flex items-center justify-between gap-2" aria-label="Verification steps">
        {steps.map((s, i) => (
          <li key={s.k} className="flex flex-1 items-center gap-2" aria-current={i === idx ? 'step' : undefined}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${i < idx ? 'bg-ok text-white' : i === idx ? 'bg-ink-700 text-white' : 'bg-ink-100 text-text-soft'}`}>
              {i < idx ? <Check className="h-4 w-4" /> : <s.Icon className="h-4 w-4" />}
            </span>
            <span className={`hidden text-sm sm:inline ${i === idx ? 'font-semibold' : 'text-text-soft'}`}>{s.label}</span>
          </li>
        ))}
      </ol>
      {!faceRequired && (
        <Alert tone="info" className="mb-4" title="Face verification is not configured">
          This deployment does not use face verification yet. Voting is protected by device verification (passkey) only.
        </Alert>
      )}
      <div className="card p-5 sm:p-6">
        <Alert tone="error" className="mb-4">{error}</Alert>
        {current === 'face' && <><h1 className="mb-4 text-xl font-bold">Step 1: Face check</h1><FaceBlinkScanner electionId={id} onVerified={() => setStep('device')} /></>}
        {current === 'device' && <><h1 className="mb-4 text-xl font-bold">{faceRequired ? 'Step 2: ' : ''}Device check</h1><FingerprintScanner electionId={id} onVerified={getAccess} /></>}
        {current === 'token' && <LoadingSpinner label="Preparing your ballot" />}
      </div>
      <p className="mt-4 text-center text-xs text-text-soft">Your device checks your fingerprint, face or PIN locally and only sends this site a signed confirmation. This site never receives your fingerprint or face data.</p>
    </div>
  );
}
