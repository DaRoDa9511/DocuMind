import { LoadingLabel, Skeleton } from "@/components/skeleton";

export default function ChatLoading() {
  return (
    <div className="flex h-full flex-col bg-white">
      <LoadingLabel text="Loading chat…" />
      <div className="border-b border-slate-200 px-4 py-3">
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="flex-1 space-y-4 p-6">
        <Skeleton className="h-12 w-2/3 rounded-2xl" />
        <div className="flex gap-2">
          <Skeleton className="h-7 w-52 rounded-full" />
          <Skeleton className="h-7 w-44 rounded-full" />
          <Skeleton className="h-7 w-48 rounded-full" />
        </div>
      </div>
      <div className="flex gap-2 border-t border-slate-200 p-4">
        <Skeleton className="h-9 flex-1 rounded-lg" />
        <Skeleton className="h-9 w-12 rounded-lg" />
      </div>
    </div>
  );
}
