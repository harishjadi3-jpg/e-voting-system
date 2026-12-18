import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Alert } from '../components/ui.jsx';
import * as auth from '../services/authService.js';
import { errorMessage, fieldErrors } from '../services/api.js';

export default function RequestAdmin() {
  const [form, setForm] = useState({
    applicantName: '', email: '', adminEmployeeId: '', collegeName: '',
    department: 'Administration', designation: 'College SPOC / Election Officer', phone: '',
    password: '', confirm: '', reason: '',
  });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (!form.applicantName.trim() || !form.collegeName.trim() || !form.adminEmployeeId.trim()) {
      return setErr('Full name, college name, and employee/staff ID are required.');
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setErr('Enter a valid official email address.');
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      return setErr('Password needs at least 8 characters, with a letter and a number.');
    }
    if (form.password !== form.confirm) return setErr('Passwords do not match.');

    setBusy(true);
    try {
      await auth.submitAdminRequest({
        applicantName: form.applicantName.trim(),
        email: form.email.trim(),
        adminEmployeeId: form.adminEmployeeId.trim(),
        collegeName: form.collegeName.trim(),
        department: form.department.trim(),
        designation: form.designation.trim(),
        phone: form.phone.trim(),
        password: form.password,
        reason: form.reason.trim(),
      });
      setOk(true);
    } catch (e2) {
      setErr([errorMessage(e2), ...fieldErrors(e2).map((d) => `${d.field}: ${d.message}`)].join(' '));
    } finally {
      setBusy(false);
    }
  }

  if (ok) {
    return (
      <div className="card mx-auto mt-10 max-w-lg space-y-4 p-6">
        <Alert tone="success" title="College SPOC Application Submitted">
          Your SPOC verification request for <strong>{form.collegeName}</strong> has been sent to the Central Super Admin. Once approved, you can sign in with <strong>{form.email}</strong>.
        </Alert>
        <Link to="/login?role=spoc" className="btn-primary w-full">Go to SPOC Login</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-4 max-w-xl space-y-4">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Portal Home
      </Link>

      <form onSubmit={submit} className="card space-y-4 p-6 sm:p-7" noValidate>
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-0.5 text-xs font-semibold text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" /> 1-College-1-SPOC Governance
          </span>
          <h1 className="text-2xl font-bold text-white">Apply as College SPOC (Admin)</h1>
          <p className="text-sm text-slate-300">
            Strictly one verified SPOC is authorized per college. Submit your institutional credentials for Central Super Admin approval.
          </p>
        </div>

        <Alert tone="error">{err}</Alert>

        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="aname">Your Full Name</label><input id="aname" className="input" value={form.applicantName} onChange={set('applicantName')} required /></div>
          <div><label className="label" htmlFor="empid">Staff / Employee ID</label><input id="empid" className="input" placeholder="e.g. EMP101" value={form.adminEmployeeId} onChange={set('adminEmployeeId')} required /></div>
        </div>

        <div><label className="label" htmlFor="col">College / Institution Name</label><input id="col" className="input" placeholder="e.g. RGUKT Basar" value={form.collegeName} onChange={set('collegeName')} required /></div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="aemail">Official Email</label><input id="aemail" type="email" className="input" value={form.email} onChange={set('email')} required /></div>
          <div><label className="label" htmlFor="aphone">Phone Number</label><input id="aphone" className="input" value={form.phone} onChange={set('phone')} /></div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="adept">Department</label><input id="adept" className="input" value={form.department} onChange={set('department')} /></div>
          <div><label className="label" htmlFor="adesig">Designation</label><input id="adesig" className="input" value={form.designation} onChange={set('designation')} /></div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="apw">Password</label><input id="apw" type="password" className="input" value={form.password} onChange={set('password')} required /></div>
          <div><label className="label" htmlFor="apw2">Confirm Password</label><input id="apw2" type="password" className="input" value={form.confirm} onChange={set('confirm')} required /></div>
        </div>

        <div><label className="label" htmlFor="areason">Authorization &amp; Verification Notes</label><textarea id="areason" rows={2} className="input" placeholder="Briefly describe your authorization to conduct college elections" value={form.reason} onChange={set('reason')} /></div>

        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Submitting application…' : 'Submit College SPOC Application'}
        </button>

        <p className="text-center text-sm text-slate-400">
          Already verified?{' '}
          <Link className="font-semibold text-sky-400 hover:underline" to="/login?role=spoc">
            SPOC Login
          </Link>
        </p>
      </form>
    </div>
  );
}
