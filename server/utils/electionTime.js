// Single source of truth for election phase. ALWAYS evaluated with server time.
export function getPhase(election, now = new Date()) {
  if (election.status === 'cancelled') return 'cancelled';
  if (election.status === 'draft') return 'draft';
  if (now < election.startTime) return 'upcoming';
  if (now < election.endTime) return 'active';
  return 'completed';
}
