import { useState } from 'react';
import { Check, X, Building2, UserCheck, UserX, ShieldAlert } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { Alert, Chip, EmptyState } from '../components/ui.jsx';
import useAsync from '../hooks/useAsync.js';
import * as admin from '../services/adminService.js';
import { errorMessage } from '../services/api.js';
import { fmtDateTime } from '../utils/format.js';

export default function SuperAdminDashboard() {
  const [statusFilter, setStatusFilter] = useState('pending');
  const { data: dash, error: dashErr, loading: dashLoading, reload: reloadDash } = useAsync(admin.superDashboard, []);
  const { data: reqData, error: reqErr, loading: reqLoading, reload: reloadReqs } = useAsync(
    () => admin.listAdminRequests({ status: statusFilter || undefined }),
    [statusFilter]
  );
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState({ tone: 'success', text: '' });
  const [busyId, setBusyId] = useState(null);

  const reloadAll = () => { reloadDash(); reloadReqs(); };

  async function handleReview(id, action) {
    setMsg({ tone: 'success', text: '' });
    setBusyId(id);
    try {
      await admin.reviewAdminRequest(id, { action, reviewNotes: notes[id] || '' });
      setMsg({
        tone: 'success',
        text: action === 'approve'
          ? 'College admin request approved and account activated.'
          : 'College admin request rejected.',
      });
      reloadAll();
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusyId(null);
    }
  }

  async function toggleCollegeAdmin(a) {
    setMsg({ tone: 'success', text: '' });
    setBusyId(a._id);
    try {
      await admin.setCollegeAdminStatus(a._id, !a.isActive);
      setMsg({ tone: 'success', text: `${a.name} (${a.collegeName}) is now ${!a.isActive ? 'active' : 'deactivated'}.` });
      reloadAll();
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusyId(null);
    }
  }

  if (dashLoading) return <LoadingSpinner label="Loading Main Admin console" />;
  if (dashErr) return <Alert tone="error">{dashErr}</Alert>;

  const t = dash.totals;
  const tiles = [
    ['Active colleges', t.colleges],
    ['Pending admin requests', t.pendingRequests],
    ['Approved requests', t.approvedRequests],
    ['Total students', t.students],
    ['Total elections', t.elections],
  ];

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2 text-sm font-semibold text-ink-700">
          <ShieldAlert className="h-4 w-4" /> Platform Governance
        </div>
        <h1 className="text-3xl font-extrabold">Main Admin Console</h1>
        <p className="mt-1 text-sm text-text-soft">
          Approve one dedicated administrator per college. Each college admin can only manage their own college's students and elections.
        </p>
      </header>

      <Alert tone={msg.tone}>{msg.text}</Alert>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, val]) => (
          <div key={label} className="card p-4">
            <p className="text-3xl font-extrabold tabular-nums">{val}</p>
            <p className="text-sm text-text-soft">{label}</p>
          </div>
        ))}
      </div>

      {/* Section 1: College Admin Requests */}
      <section className="space-y-3" aria-labelledby="req-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="req-heading" className="text-xl font-bold">College Admin Requests</h2>
          <div className="flex gap-1">
            {[['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']].map(([k, l]) => (
              <button
                key={l}
                onClick={() => setStatusFilter(k)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${statusFilter === k ? 'bg-ink-700 text-white' : 'bg-ink-50 text-text-soft hover:text-text'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {reqErr && <Alert tone="error">{reqErr}</Alert>}
        {reqLoading ? <LoadingSpinner /> : !reqData?.requests?.length ? (
          <EmptyState title={`No ${statusFilter || ''} admin requests`}>
            When a college representative requests admin access, it will appear here for your approval.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {reqData.requests.map((r) => (
              <article key={r._id} className="card space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-lg font-bold text-white">
                        <Building2 className="h-4 w-4 text-ink-700" /> {r.collegeName}
                      </span>
                      <Chip tone={r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'warn'}>
                        {r.status}
                      </Chip>
                    </div>
                    <p className="mt-1 text-sm font-medium">
                      {r.applicantName} <span className="text-text-soft">({r.designation || 'Admin'} · ID: {r.adminEmployeeId})</span>
                    </p>
                    <p className="text-xs text-text-soft">
                      {r.email}{r.phone ? ` · ${r.phone}` : ''} · Submitted {fmtDateTime(r.createdAt)}
                    </p>
                    {r.reason && <p className="mt-2 rounded-md bg-ink-50 p-2.5 text-sm text-text">{r.reason}</p>}
                  </div>
                </div>

                {r.status === 'pending' ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      className="input flex-1 !py-1.5 text-sm"
                      placeholder="Optional approval/rejection note"
                      value={notes[r._id] || ''}
                      onChange={(e) => setNotes({ ...notes, [r._id]: e.target.value })}
                    />
                    <button
                      className="btn-primary !py-1.5"
                      disabled={busyId === r._id}
                      onClick={() => handleReview(r._id, 'approve')}
                    >
                      <Check className="h-4 w-4" /> Approve Admin
                    </button>
                    <button
                      className="btn-secondary !py-1.5 text-bad"
                      disabled={busyId === r._id}
                      onClick={() => handleReview(r._id, 'reject')}
                    >
                      <X className="h-4 w-4" /> Reject
                    </button>
                  </div>
                ) : (
                  r.reviewNotes && <p className="text-xs text-text-soft">Review note: {r.reviewNotes}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Registered Colleges & Admins */}
      <section className="space-y-3" aria-labelledby="colleges-heading">
        <h2 id="colleges-heading" className="text-xl font-bold">Registered Colleges & Admins</h2>
        {!dash.admins.length ? (
          <EmptyState title="No college admins yet">Approve a request above to assign a college administrator.</EmptyState>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-ink-100">
                  <th className="th">College</th>
                  <th className="th">Assigned Admin</th>
                  <th className="th">Students</th>
                  <th className="th">Elections</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody>
                {dash.admins.map((a) => (
                  <tr key={a._id} className="border-b border-ink-50">
                    <td className="td font-bold">{a.collegeName}</td>
                    <td className="td">
                      <div>{a.name} <span className="text-xs text-text-soft">({a.collegeId})</span></div>
                      <div className="text-xs text-text-soft">{a.email}</div>
                    </td>
                    <td className="td tabular-nums">{a.studentCount}</td>
                    <td className="td tabular-nums">{a.electionCount}</td>
                    <td className="td">
                      <button
                        className={`inline-flex items-center gap-1 text-sm font-semibold underline ${a.isActive ? 'text-ok' : 'text-bad'}`}
                        disabled={busyId === a._id}
                        onClick={() => toggleCollegeAdmin(a)}
                      >
                        {a.isActive ? <><UserCheck className="h-4 w-4" /> Active</> : <><UserX className="h-4 w-4" /> Deactivated</>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
