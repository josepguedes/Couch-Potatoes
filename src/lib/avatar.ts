/** Pure avatar helpers (no env / DOM access so they are easy to test). */

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = [...parts[0]!][0] ?? '';
  const last = parts.length > 1 ? ([...parts[parts.length - 1]!][0] ?? '') : '';
  return (first + last).toUpperCase();
}

const COLORS = ['#e07a5f', '#3d9970', '#5b8def', '#c77dff', '#f2a541', '#2ec4b6', '#ef476f'];

export function avatarColor(seed: string): string {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.codePointAt(0)!) | 0;
  return COLORS[Math.abs(hash) % COLORS.length]!;
}

/** Only render avatars served from our own Supabase `avatars` bucket. */
export function isTrustedAvatarUrl(url: string | null | undefined, supabaseUrl: string): boolean {
  if (!url) return false;
  const prefix = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/avatars/`;
  return url.startsWith(prefix) && !url.slice(prefix.length).includes('..');
}

/** Largest centred square inside a w×h image. */
export function centerSquare(width: number, height: number) {
  const size = Math.min(width, height);
  return { sx: (width - size) / 2, sy: (height - size) / 2, size };
}
