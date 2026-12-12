const STATUS_STYLES = {
  Approved: 'bg-cf-lime/15 text-cf-lime border-cf-lime/30',
  Found: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Lost: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
}

/**
 * Renders a consistent formal status or report-type pill badge.
 */
export function StatusBadge({ label, className = '' }) {
  const tone =
    STATUS_STYLES[label] ||
    'bg-cf-elevated text-cf-secondary border-cf-border'

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide border ${tone} ${className}`}
    >
      {label}
    </span>
  )
}
