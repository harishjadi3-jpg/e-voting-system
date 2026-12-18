import { Link, Navigate } from 'react-router-dom';
import {
  GraduationCap,
  ShieldCheck,
  Crown,
  Sparkles,
  ScanFace,
  Lock,
  Building2,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { homeForRole } from '../components/ProtectedRoute.jsx';

export default function LandingPortal() {
  const { user } = useAuth();

  if (user) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }

  return (
    <div className="mx-auto max-w-6xl py-4 sm:py-8 space-y-12">
      {/* Hero Section */}
      <section className="text-center space-y-5 pt-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300 shadow-sm">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          SIH-Style Single-SPOC Governance + DeepFace AI Liveness
        </div>

        <h1 className="mx-auto max-w-4xl text-3xl font-extrabold leading-tight text-white sm:text-5xl lg:text-[3.25rem]">
          Multi-College AI-Verified{' '}
          <span className="bg-gradient-to-r from-sky-300 via-sky-400 to-blue-400 bg-clip-text text-transparent">
            Online Voting System
          </span>
        </h1>

        <p className="mx-auto max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300">
          Eliminating fake election admins with verified 1-College-1-SPOC governance and live
          DeepFace + Eye-Blink liveness photo matching against SPOC-issued student ID photos.
        </p>

        {/* Trust / Security Pill Strip (inspired by Fintech Trust Bar) */}
        <div className="mx-auto grid max-w-3xl grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
          <div className="flex items-center justify-center gap-2.5 rounded-xl border border-sky-400/15 bg-[#0C1838]/80 px-4 py-2.5 text-xs font-medium text-slate-200">
            <ScanFace className="h-4 w-4 shrink-0 text-sky-400" />
            <span>DeepFace + Blink Liveness</span>
          </div>
          <div className="flex items-center justify-center gap-2.5 rounded-xl border border-sky-400/15 bg-[#0C1838]/80 px-4 py-2.5 text-xs font-medium text-slate-200">
            <Building2 className="h-4 w-4 shrink-0 text-sky-400" />
            <span>1-College-1-SPOC Isolation</span>
          </div>
          <div className="flex items-center justify-center gap-2.5 rounded-xl border border-sky-400/15 bg-[#0C1838]/80 px-4 py-2.5 text-xs font-medium text-slate-200">
            <Lock className="h-4 w-4 shrink-0 text-sky-400" />
            <span>End-to-End Encrypted Ballots</span>
          </div>
        </div>
      </section>

      {/* Three Role Portal Cards */}
      <section aria-label="Select your portal" className="grid gap-6 md:grid-cols-3">
        {/* Card 1: College Students */}
        <article className="card relative flex flex-col justify-between overflow-hidden p-6 transition-all duration-200 hover:-translate-y-1 hover:border-sky-400/45 hover:shadow-sky-500/15">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-sky-400 to-cyan-300" />
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-300">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
                Voter Portal
              </span>
            </div>

            <h2 className="text-xl font-bold text-white">1. College Students</h2>

            <p className="text-sm leading-relaxed text-slate-300">
              Activate your account using your College Code and Student ID, view elections
              exclusive to your college, pass live camera + ID photo detection, and cast an
              anonymous vote.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 pt-2">
            <Link to="/register" className="btn-primary !px-3 !py-2.5 text-center text-xs sm:text-sm">
              Register
            </Link>
            <Link
              to="/login?role=student"
              className="btn-secondary !px-3 !py-2.5 text-center text-xs sm:text-sm"
            >
              Student Login
            </Link>
          </div>
        </article>

        {/* Card 2: College SPOC (Admin) */}
        <article className="card relative flex flex-col justify-between overflow-hidden p-6 transition-all duration-200 hover:-translate-y-1 hover:border-blue-400/50 hover:shadow-blue-500/15">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-blue-500 to-sky-400" />
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-300">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-semibold text-blue-300">
                Institution SPOC
              </span>
            </div>

            <h2 className="text-xl font-bold text-white">2. College SPOC (Admin)</h2>

            <p className="text-sm leading-relaxed text-slate-300">
              One verified SPOC per college. Upload official student ID photos, create college
              elections with candidate photos, and unlock confidential final election results.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 pt-2">
            <Link
              to="/request-admin"
              className="btn-primary !px-3 !py-2.5 text-center text-xs sm:text-sm"
            >
              Apply as SPOC
            </Link>
            <Link
              to="/login?role=spoc"
              className="btn-secondary !px-3 !py-2.5 text-center text-xs sm:text-sm"
            >
              SPOC Login
            </Link>
          </div>
        </article>

        {/* Card 3: Central Super Admin */}
        <article className="card relative flex flex-col justify-between overflow-hidden p-6 transition-all duration-200 hover:-translate-y-1 hover:border-indigo-400/50 hover:shadow-indigo-500/15">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-indigo-500 via-blue-500 to-sky-400" />
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
                <Crown className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
                Central Governance
              </span>
            </div>

            <h2 className="text-xl font-bold text-white">3. Central Super Admin</h2>

            <p className="text-sm leading-relaxed text-slate-300">
              Verifies SPOC authorization credentials across participating colleges, approves
              strictly one genuine SPOC per college, and blocks unauthorized fake admins.
            </p>
          </div>

          <div className="mt-6 pt-2">
            <Link
              to="/login?role=super_admin"
              className="btn-primary w-full !py-2.5 text-center text-xs sm:text-sm"
            >
              Super Admin Portal
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      </section>

      {/* Bottom Governance & Security Summary Banner */}
      <section className="card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:px-7">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
            Transparent &amp; Tamper-Proof Architecture
          </p>
          <p className="text-sm text-slate-300">
            Every ballot is cryptographically sealed, device-bound via WebAuthn passkeys, and
            verified against official institution records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-sky-300">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Zero Duplicate Votes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Strict College Isolation
          </span>
        </div>
      </section>
    </div>
  );
}
