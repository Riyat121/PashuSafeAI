function Loader({ label = 'Loading', className = '' }) {
  return (
    <div
      className={`flex items-center justify-center gap-3 text-sm text-slate-500 ${className}`}
      role="status"
      aria-live="polite"
    >
      <span className="size-5 animate-spin rounded-full border-2 border-indigo-100 border-t-brand" />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-md ${className}`} aria-hidden="true" />;
}

export default Loader;
