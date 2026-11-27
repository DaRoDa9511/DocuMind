/** Grey placeholder block for loading states. */
export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" style={style} className={`animate-pulse rounded-md bg-slate-200 ${className}`} />;
}

/** Screen-reader announcement shared by the loading pages. */
export function LoadingLabel({ text }: { text: string }) {
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}
