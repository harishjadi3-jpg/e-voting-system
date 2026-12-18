import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, GraduationCap } from 'lucide-react';
import { Alert } from '../components/ui.jsx';
import * as auth from '../services/authService.js';
import { errorMessage } from '../services/api.js';

export default function Register() {
  const [colleges, setColleges] = useState([]);
  const [form, setForm] = useState({ collegeName: '', collegeId: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    auth.listColleges().then((list) => {
      setColleges(list || []);
      if (list?.length === 1) setForm((f) => ({ ...f, collegeName: list[0].collegeName }));
    }).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (!form.collegeName.trim()) return setErr('Select or enter your college name.');
    if (!form.collegeId.trim()) return setErr('Enter your college ID.');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setErr('Enter the email your college has on file.');
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      return setErr('Password needs at least 8 characters, with a letter and a number.');
    }
    if (form.password !== form.confirm) return setErr('Passwords do not match.');
    setBusy(true);
    try {
      await auth.register({
        collegeName: form.collegeName.trim(),
        collegeId: form.collegeId.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      setOk(true);
    } catch (e2) {
      setErr(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  }

  if (ok) {
    return (
      <div className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <Alert tone="success" title="Student Account Activated">
          Your student profile is now active. Log in with your college email to view your college's elections.
        </Alert>
        <Link to="/login?role=student" className="btn-primary w-full">Go to Student Login</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-4 max-w-lg space-y-4">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Portal Home
      </Link>

      <form onSubmit={submit} className="card space-y-4 p-6 sm:p-7" noValidate>
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-0.5 text-xs font-semibold text-sky-300">
            <GraduationCap className="h-3.5 w-3.5" /> Student Voter Registration
          </span>
          <h1 className="text-2xl font-bold text-white">Activate Student Account</h1>
          <p className="text-sm text-slate-300">
            Select your college and verify your SPOC-registered Student ID and official email to set your password.
          </p>
        </div>

        <Alert tone="error">{err}</Alert>

        <div>
          <label className="label" htmlFor="cname">College / Institution Name</label>
          {colleges.length > 0 ? (
            <select id="cname" className="input" value={form.collegeName} onChange={set('collegeName')}>
              <option value="">-- Select your college --</option>
              {colleges.map((c) => (
                <option key={c.collegeKey} value={c.collegeName}>{c.collegeName}</option>
              ))}
            </select>
          ) : (
            <input id="cname" className="input" placeholder="e.g. RGUKT Basar" value={form.collegeName} onChange={set('collegeName')} />
          )}
        </div>

        <div>
          <label className="label" htmlFor="cid">Student ID / Roll No.</label>
          <input id="cid" className="input" placeholder="e.g. B200101" value={form.collegeId} onChange={set('collegeId')} />
        </div>

        <div>
          <label className="label" htmlFor="em">Official College Email</label>
          <input id="em" type="email" className="input" placeholder="student@college.edu" value={form.email} onChange={set('email')} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pw">New Password</label>
            <input id="pw" type="password" autoComplete="new-password" className="input" value={form.password} onChange={set('password')} />
          </div>
          <div>
            <label className="label" htmlFor="pw2">Confirm Password</label>
            <input id="pw2" type="password" autoComplete="new-password" className="input" value={form.confirm} onChange={set('confirm')} />
          </div>
        </div>

        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Activating…' : 'Activate Student Account'}
        </button>

        <p className="text-center text-sm text-slate-400">
          Already activated?{' '}
          <Link className="font-semibold text-sky-400 hover:underline" to="/login?role=student">
            Student Login
          </Link>
        </p>
      </form>
    </div>
  );
}
