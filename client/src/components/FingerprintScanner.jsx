import { useEffect, useState } from 'react';
import { Fingerprint, CheckCircle2, ShieldPlus } from 'lucide-react';
import { Alert } from './ui.jsx';
import { authenticateDevice, listCredentials, registerDevice, webauthnSupport } from '../services/biometricService.js';
import { errorMessage } from '../services/api.js';

// Real WebAuthn. The browser asks the device authenticator (fingerprint, face unlock, or screen-lock PIN,
// whatever the device offers). The website never receives biometric data, only a signed assertion.
export default function FingerprintScanner({ electionId, onVerified }) {
  const [support, setSupport] = useState(null);
  const [hasDevice, setHasDevice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    webauthnSupport().then(setSupport);
    listCredentials().then((c) => setHasDevice(c.length > 0)).catch((e) => setError(errorMessage(e)));
  }, []);

  const friendly = (e) => {
    if (e?.name === 'NotAllowedError') return 'The device prompt was cancelled or timed out. Try again.';
    if (e?.name === 'InvalidStateError') return 'This device is already registered. Use "Verify with this device".';
    return errorMessage(e);
  };

  async function register() {
    setBusy(true); setError('');
    try { await registerDevice(navigator.platform || 'This device'); setHasDevice(true); }
    catch (e) { setError(friendly(e)); } finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true); setError('');
    try { await authenticateDevice(electionId); setDone(true); onVerified?.(); }
    catch (e) { setError(friendly(e)); } finally { setBusy(false); }
  }

  if (support && !support.supported) return <Alert tone="error" title="Device verification is not supported">Use a current version of Chrome, Edge, Safari or Firefox over HTTPS.</Alert>;
  if (done) return <div className="flex flex-col items-center gap-2 py-6 text-ok"><CheckCircle2 className="h-12 w-12" /><p className="font-semibold">Device verified</p></div>;

  return (
    <div className="mx-auto max-w-md text-center">
      <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-ink-50 text-ink-700">
        <Fingerprint className={`h-12 w-12 ${busy ? 'animate-pulse' : ''}`} aria-hidden="true" />
      </div>
      {hasDevice === false ? (
        <>
          <h3 className="text-lg font-bold">Set up this device first</h3>
          <p className="mt-1 text-sm text-text-soft">One-time step. Your device will ask for your fingerprint, face unlock or screen lock. Only a public key is saved on the server.</p>
          <button className="btn-primary mt-4" onClick={register} disabled={busy || hasDevice === null}><ShieldPlus className="h-4 w-4" /> {busy ? 'Waiting for device…' : 'Register this device'}</button>
        </>
      ) : (
        <>
          <h3 className="text-lg font-bold">Confirm it's you</h3>
          <p className="mt-1 text-sm text-text-soft">Your device will ask you to unlock with your fingerprint, face or PIN.</p>
          <button className="btn-primary mt-4" onClick={verify} disabled={busy || hasDevice === null}><Fingerprint className="h-4 w-4" /> {busy ? 'Waiting for device…' : 'Verify with this device'}</button>
        </>
      )}
      <Alert tone="error" className="mt-4 text-left">{error}</Alert>
    </div>
  );
}
