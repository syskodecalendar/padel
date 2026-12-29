const TTL_MS = 10 * 60 * 1000;
const cache = new Map();

export function getCachedReportDashboard(clubId, filter, loader) {
  const range = filter?.fromStr && filter?.toStr ? `${filter.fromStr}:${filter.toStr}` : "default";
  const key = `${clubId ?? "__global__"}:${range}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.data);

  return loader().then((data) => {
    cache.set(key, { data, expiresAt: Date.now() + TTL_MS });
    return data;
  });
}

export function invalidateReportDashboardCache(clubId) {
  if (clubId) cache.delete(clubId);
  else cache.clear();
}
