export function nowIso(clock: () => Date = () => new Date()): string {
  return clock().toISOString();
}

export function daysSince(iso: string | undefined, now: Date = new Date()): number | undefined {
  if (!iso) return undefined;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return undefined;
  return Math.max(0, Math.floor((now.getTime() - then.getTime()) / 86_400_000));
}

export function daysAgoDate(days: number, now: Date = new Date()): string {
  const date = new Date(now.getTime());
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function formatDate(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
}

export function newestDate(...values: Array<string | undefined>): string | undefined {
  let best: { iso: string; time: number } | undefined;
  for (const iso of values) {
    if (!iso) continue;
    const time = new Date(iso).getTime();
    if (Number.isNaN(time)) continue;
    if (!best || time > best.time) best = { iso, time };
  }
  return best?.iso;
}
