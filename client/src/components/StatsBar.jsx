// Live proof of the cost savings from model routing + caching.
export default function StatsBar({ stats }) {
  if (!stats || stats.requests === 0) return null;
  return (
    <div className="hidden items-center gap-3 text-[12.5px] text-stone-400 md:flex" title={`${stats.cacheHits} answers served from cache`}>
      <span>{stats.requests} requests</span>
      <span title="Estimate at the paid list price. Free-tier usage costs nothing.">≈${stats.costUsd.toFixed(4)} at list price</span>
      <span className="flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-stone-600">
        <span className="h-1.5 w-1.5 rounded-full bg-brand" />
        {stats.savedPct.toFixed(0)}% cheaper
      </span>
    </div>
  );
}
