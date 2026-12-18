import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { GraduationCap, ShieldCheck, Crown, ArrowLeft, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert } from '../components/ui.jsx';
import { homeForRole } from '../components/ProtectedRoute.jsx';
import { errorMessage } from '../services/api.js';

const PORTALS = {
  student: {
    key: 'student',
    label: 'Student Login',
    badge: 'College Student Portal',
    title: 'Student Voter Sign In',
    subtitle: 'Sign in with your activated college email to view and vote in your institution’s elections.',
    placeholder: 'student@college.edu',
    Icon: GraduationCap,
  },
  spoc: {
    key: 'spoc',
    label: 'SPOC Login',
    badge: 'College SPOC (Admin) Portal',
    title: 'College SPOC Sign In',
    subtitle: 'Access your college’s election management console, student roster, and result publication.',
    placeholder: 'spoc@college.edu',
    Icon: ShieldCheck,
  },
  super_admin: {
    key: 'super_admin',
    label: 'Super Admin',
    badge: 'Central Super Admin Portal',
    title: 'Central Super Admin Sign In',
    subtitle: 'Verify institution SPOC requests and enforce 1-College-1-SPOC governance across campuses.',
    placeholder: 'superadmin@evoting.edu',
    Icon: Crown,
  },
};

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialPortal = PORTALS[searchParams.get('role')] ? searchParams.get('role') : 'student';
  const [portal, setPortal] = useState(initialPortal);
  const [form, setForm] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const r = searchParams.get('role');
    if (r && PORTALS[r] && r !== portal) {
      setPortal(r);
    }
  }, [searchParams]);

  if (user) return <Navigate to={homeForRole(user.role)} replace />;

  const active = PORTALS[portal];
  const ActiveIcon = active.Icon;

  const selectPortal = (k) => {
    setPortal(k);
    setErr('');
    setSearchParams({ role: k }, { replace: true });
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setErr('Enter a valid email address.');
    if (!form.password) return setErr('Enter your password.');
    setBusy(true);
    try {
      const u = await login(form.email.trim(), form.password);
      nav(u.role === 'user' ? loc.state?.from || '/elections' : homeForRole(u.role), { replace: true });
    } catch (e2) {
      setErr(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto mt-4 max-w-5xl space-y-6">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Portal Home
        </Link>
      </div>

      {/* Role Switcher Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-sky-400/20 bg-[#0B1535]/85 p-1.5">
        {Object.values(PORTALS).map((p) => {
          const Icon = p.Icon;
          const isSelected = portal === p.key;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => selectPortal(p.key)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold transition-all ${
                isSelected
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-sky-500/25'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-8 md:grid-cols-5 md:items-center">
        <div className="space-y-4 md:col-span-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3.5 py-1 text-xs font-semibold text-sky-300">
            <ActiveIcon className="h-3.5 w-3.5" /> {active.badge}
          </span>
          <h1 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl">
            {active.title}
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">{active.subtitle}</p>
          <div className="rounded-xl border border-sky-400/15 bg-[#0B1535]/70 p-3.5 text-xs text-slate-300 space-y-1">
            <p className="font-semibold text-sky-300 flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> Protected Multi-College Access
            </p>
            <p>Your account role and college scope are verified automatically upon sign-in.</p>
          </div>
        </div>

        <form onSubmit={submit} className="card space-y-4 p-6 sm:p-7 md:col-span-3" noValidate>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-lg font-bold text-white">{active.label}</h2>
            <span className="text-xs font-medium text-sky-400">E-Voting System</span>
          </div>

          <Alert tone="error">{err}</Alert>

          <div>
            <label className="label" htmlFor="email">
              Official Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder={active.placeholder}
              className="input"
              value={form.email}
              onChange={set('email')}
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className="input"
              value={form.password}
              onChange={set('password')}
              required
            />
          </div>

          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Signing in…' : `Continue to ${active.label}`}
          </button>

          <div className="space-y-1.5 border-t border-slate-800 pt-3 text-center text-xs sm:text-sm text-slate-400">
            <p>
              First time student?{' '}
              <Link className="font-semibold text-sky-400 hover:underline" to="/register">
                Activate Student Account
              </Link>
            </p>
            <p>
              Representing a college?{' '}
              <Link className="font-semibold text-sky-400 hover:underline" to="/request-admin">
                Apply as College SPOC
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
