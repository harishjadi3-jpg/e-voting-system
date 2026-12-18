import { AlertTriangle, CheckCircle2, Info, Inbox } from 'lucide-react';

const tones = {
  error: ['bg-bad-100 text-bad border-bad/20', AlertTriangle],
  success: ['bg-ok-100 text-ok border-ok/20', CheckCircle2],
  info: ['bg-ink-50 text-ink-700 border-ink-100', Info],
  warn: ['bg-saffron-100 text-saffron border-saffron/20', AlertTriangle],
};

export function Alert({ tone = 'info', title, children, className = '' }) {
  if (!children && !title) return null;
  const [cls, Icon] = tones[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-lg border p-3 text-sm ${cls} ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>{title && <p className="font-semibold">{title}</p>}{children && <div>{children}</div>}</div>
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <Inbox className="mb-3 h-8 w-8 text-ink-600" aria-hidden="true" />
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-text-soft">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const phaseStyle = {
  active: 'bg-ok-100 text-ok', upcoming: 'bg-saffron-100 text-saffron', completed: 'bg-ink-50 text-text-soft',
  draft: 'bg-ink-50 text-text-soft', cancelled: 'bg-bad-100 text-bad',
};
const phaseLabel = { active: 'Voting open', upcoming: 'Upcoming', completed: 'Closed', draft: 'Draft', cancelled: 'Cancelled' };
export function PhaseBadge({ phase }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${phaseStyle[phase] || phaseStyle.draft}`}>{phaseLabel[phase] || phase}</span>;
}

export function Chip({ tone = 'info', children }) {
  const c = { info: 'bg-ink-50 text-ink-700', ok: 'bg-ok-100 text-ok', warn: 'bg-saffron-100 text-saffron', bad: 'bg-bad-100 text-bad' }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${c}`}>{children}</span>;
}

export function Modal({ title, children, onClose, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-text/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-b-xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}>
        <h2 className="mb-3 text-xl font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}
