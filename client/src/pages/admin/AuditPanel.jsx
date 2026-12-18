import { useState } from 'react';
import LoadingSpinner from '../../components/LoadingSpinner.jsx';
import { Alert, EmptyState } from '../../components/ui.jsx';
import useAsync from '../../hooks/useAsync.js';
import * as admin from '../../services/adminService.js';
import { fmtDateTime } from '../../utils/format.js';

export default function AuditPanel() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading } = useAsync(() => admin.auditLogs({ page, action: action || undefined }), [page, action]);
  if (error) return <Alert tone="error">{error}</Alert>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium" htmlFor="af">Event</label>
        <select id="af" className="input !w-auto" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          <option value="">All events</option>
          {(data?.actions || []).map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      {loading ? <LoadingSpinner /> : !data.logs.length ? <EmptyState title="No events recorded" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead><tr className="border-b border-ink-100"><th className="th">When</th><th className="th">Event</th><th className="th">By</th></tr></thead>
            <tbody>{data.logs.map((l) => (
              <tr key={l._id} className="border-b border-ink-50"><td className="td whitespace-nowrap text-text-soft">{fmtDateTime(l.createdAt)}</td><td className="td font-medium">{l.action}</td><td className="td text-text-soft">{l.actorId?.name || 'System'}</td></tr>
            ))}</tbody>
          </table>
          <div className="flex items-center justify-between p-3 text-sm">
            <span className="text-text-soft">Page {data.page} of {Math.max(1, Math.ceil(data.total / data.limit))} · {data.total} events</span>
            <div className="flex gap-2"><button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-secondary" disabled={page * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>
          </div>
          <p className="px-3 pb-3 text-xs text-text-soft">Audit entries never contain ballots, candidate choices, passwords or biometric data.</p>
        </div>
      )}
    </div>
  );
}
