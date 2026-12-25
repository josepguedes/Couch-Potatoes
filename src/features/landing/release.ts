/** The version and day out of GitHub's answer about a release ("desktop-v0.1.27"). */
export function parseRelease(answer: unknown): { version: string; date: Date } | null {
  const r = answer as { tag_name?: unknown; published_at?: unknown } | null;
  const version = String(r?.tag_name ?? '').match(/v(\d+\.\d+\.\d+)$/)?.[1];
  const date = new Date(String(r?.published_at ?? ''));
  return version && !Number.isNaN(date.getTime()) ? { version, date } : null;
}
