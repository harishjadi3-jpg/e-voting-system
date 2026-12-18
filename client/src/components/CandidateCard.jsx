import { useState } from 'react';
import AuthedImage from './AuthedImage.jsx';

// The ink stamp: the one memorable moment in the interface.
function InkStamp() {
  return (
    <svg viewBox="0 0 64 64" className="stamp-in pointer-events-none absolute -right-2 -top-3 h-16 w-16" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="#38BDF8" opacity=".95" />
      <circle cx="32" cy="32" r="22" fill="none" stroke="#0B1120" strokeWidth="1.5" opacity=".7" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#0B1120" strokeWidth="1.5" opacity=".5" />
      <path d="M21 33l8 8 15-17" fill="none" stroke="#0B1120" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function CandidateCard({ candidate: c, selectable = false, selected = false, onSelect }) {
  const [open, setOpen] = useState(false);
  const long = (c.manifesto || '').length > 160;
  const body = (
    <>
      <div className="flex items-center gap-4">
        <AuthedImage path={c.photoUrl} name={c.name} className="h-16 w-16 shrink-0 rounded-full text-lg" />
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold text-text">{c.name}</h3>
          <p className="text-sm text-text-soft">{[c.department, c.year && `Year ${c.year}`].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {c.bio && <p className="mt-3 text-sm font-medium text-text">{c.bio}</p>}
      {c.manifesto ? (
        <p className={`mt-3 text-sm leading-relaxed text-text-soft ${open ? '' : 'line-clamp-3'}`}>{c.manifesto}</p>
      ) : <p className="mt-3 text-sm italic text-text-soft">No manifesto provided.</p>}
    </>
  );

  if (!selectable)
    return <article className="card p-5">{body}{long && <button type="button" className="mt-1 text-sm font-semibold text-ink-700 hover:underline" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}</article>;

  return (
    <div className={`relative rounded-2xl border-2 bg-paper-card p-5 transition-all ${selected ? 'border-ink-700 bg-ink-50 shadow-lg shadow-sky-400/15' : 'border-ink-100 hover:border-ink-700/60'}`}>
      <label className="block cursor-pointer">
        <input type="radio" name="candidate" value={c._id} checked={selected} onChange={() => onSelect(c._id)} className="peer sr-only" />
        <span className="absolute inset-0 rounded-2xl peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink-700" aria-hidden="true" />
        <span className="relative block">{body}</span>
      </label>
      {long && <button type="button" className="relative mt-1 text-sm font-semibold text-ink-700 hover:underline" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
      {selected && <InkStamp />}
    </div>
  );
}