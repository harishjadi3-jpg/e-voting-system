import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Building2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { homeForRole } from './ProtectedRoute.jsx';

function BrandMark() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-md shadow-sky-500/30">
      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const navLinkClass = ({ isActive }) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30'
        : 'text-slate-300 hover:text-white hover:bg-white/5'
    }`;

  return (
    <header className="sticky top-0 z-40 px-4 pt-3">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full border border-sky-400/20 bg-[#0B1535]/90 px-4 sm:px-6 shadow-xl shadow-slate-950/60 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            to={user ? homeForRole(user.role) : '/'}
            className="flex items-center gap-2.5 font-display text-base sm:text-lg font-extrabold tracking-tight text-white"
          >
            <BrandMark />
            <span>
              E-Voting <span className="text-sky-400">System</span>
            </span>
          </Link>
          {user?.collegeName && user.role !== 'super_admin' && (
            <span className="hidden items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-0.5 text-xs font-semibold text-sky-300 md:inline-flex">
              <Building2 className="h-3.5 w-3.5" /> {user.collegeName}
            </span>
          )}
        </div>

        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main">
          {user?.role === 'user' && (
            <NavLink to="/" end className={navLinkClass}>
              Elections
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={navLinkClass}>
              SPOC Dashboard
            </NavLink>
          )}
          {user?.role === 'super_admin' && (
            <NavLink to="/super-admin" className={navLinkClass}>
              Super Admin
            </NavLink>
          )}

          {user ? (
            <>
              <span className="mx-1.5 hidden text-sm text-slate-300 sm:inline">
                {user.name}
              </span>
              <button
                className="btn-secondary !px-3.5 !py-1.5 text-xs sm:text-sm"
                onClick={async () => {
                  await logout();
                  nav('/');
                }}
                aria-label="Log out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Log out</span>
              </button>
            </>
          ) : (
            <>
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/register" className={navLinkClass}>
                Student Registration
              </NavLink>
              <Link
                to="/login"
                className="rounded-full border border-slate-600/80 bg-white/5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white transition hover:border-sky-400/60 hover:bg-sky-500/15"
              >
                Login
              </Link>
              <Link
                to="/request-admin"
                className="btn-primary !px-4 !py-1.5 text-xs sm:text-sm"
              >
                Apply as College SPOC
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
