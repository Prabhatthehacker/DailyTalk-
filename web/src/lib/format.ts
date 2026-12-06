import { formatNumber } from './number';

export const selfTitle = (number: string): string => `My No. ${formatNumber(number)}`;

/** A number shows as the name until the user saves a name for it. */
export function contactTitle(savedName: string | undefined, number: string | undefined): string {
  if (savedName && savedName.trim()) return savedName.trim();
  return number ? formatNumber(number) : 'Unknown';
}

export function lastLabel(kind: string | undefined, text?: string): string {
  switch (kind) {
    case 'image': return '📷 Photo';
    case 'video': return '🎥 Video';
    case 'audio': return '🎤 Voice message';
    case 'file': return '📎 File';
    case 'gif': return 'GIF';
    default: return text ?? '';
  }
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '?';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function dayLabel(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const t = new Date(now);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(t) - start(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

export function listTime(ms: number, now = Date.now()): string {
  const diff = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86400000);
  if (diff === 0) return formatClock(ms);
  if (diff === 1) return 'Yesterday';
  return new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
