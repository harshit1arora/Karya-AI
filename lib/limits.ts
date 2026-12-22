// Instance-local backstop. Use an edge quota across instances in production.
const windows = new Map<string, { until: number; count: number }>();
export function allowed(key: string, max: number, now = Date.now()) {
  let entry = windows.get(key);
  if (!entry || entry.until <= now) {
    if (windows.size >= 10000) {
      for (const [k, v] of windows) if (v.until <= now) windows.delete(k);
      if (windows.size >= 10000) return false;
    }
    entry = { until: now + 60000, count: 0 };
    windows.set(key, entry);
  }
  return ++entry.count <= max;
}
export function tooLarge(req: Request, limit: number) {
  const size = Number(req.headers.get("content-length") ?? NaN);
  return !Number.isSafeInteger(size) || size < 1 || size > limit;
}
