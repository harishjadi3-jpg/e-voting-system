import { useState } from 'react';
import { LayoutDashboard, CalendarDays, GraduationCap, ScrollText } from 'lucide-react';
import Overview from './admin/Overview.jsx';
import ElectionsPanel from './admin/ElectionsPanel.jsx';
import StudentsPanel from './admin/StudentsPanel.jsx';
import AuditPanel from './admin/AuditPanel.jsx';

const TABS = [
  { k: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { k: 'elections', label: 'Elections', Icon: CalendarDays },
  { k: 'students', label: 'Students', Icon: GraduationCap },
  { k: 'audit', label: 'Audit log', Icon: ScrollText },
];

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [focusElection, setFocusElection] = useState(null);
  const open = (id) => { setFocusElection(id); setTab('elections'); };
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">Administration</h1>
      <div role="tablist" aria-label="Admin sections" className="flex gap-1 overflow-x-auto border-b border-ink-100">
        {TABS.map(({ k, label, Icon }) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === k ? 'border-ink-700 text-ink-700' : 'border-transparent text-text-soft hover:text-text'}`}>
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'overview' && <Overview onOpenElection={open} />}
        {tab === 'elections' && <ElectionsPanel initialId={focusElection} />}
        {tab === 'students' && <StudentsPanel />}
        {tab === 'audit' && <AuditPanel />}
      </div>
    </div>
  );
}
