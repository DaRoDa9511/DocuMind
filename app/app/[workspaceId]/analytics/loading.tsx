import { LoadingLabel, Skeleton } from "@/components/skeleton";

export default function AnalyticsLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <LoadingLabel text="Loading analytics…" />
      <div className="space-y-2">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card space-y-3 p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="card p-5">
        <Skeleton className="h-5 w-40" />
        <div className="mt-6 flex h-40 items-end gap-1.5">
          {[30, 55, 20, 70, 45, 90, 35, 60, 25, 80, 50, 40, 65, 30].map((h, i) => (
            <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-48 rounded-xl lg:col-span-2" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    </div>
  );
}
