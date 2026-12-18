import { useEffect, useState } from 'react';
import { fetchBlob } from '../services/electionService.js';
import { initials } from '../utils/format.js';

// Photos are never public, so they are fetched with the auth header and shown from a blob URL.
export default function AuthedImage({ path, name = '', className = '' }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    setSrc(null);
    if (!path) return;
    let url, dead = false;
    fetchBlob(path)
      .then((u) => {
        url = u;
        if (!dead) setSrc(u);
        else URL.revokeObjectURL(u);
      })
      .catch(() => {});
    return () => {
      dead = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  if (src) {
    return (
      <img
        src={src}
        alt={name ? `Photo of ${name}` : ''}
        className={`border border-ink-100 object-cover ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center border border-ink-700/30 bg-ink-50 font-display font-bold text-ink-700 ${className}`}
    >
      {initials(name)}
    </div>
  );
}