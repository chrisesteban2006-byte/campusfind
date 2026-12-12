/**
 * Formal confirmation dialog modal for destructive or administrative actions.
 */
function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null

    const confirmClass =
    tone === 'lime'
      ? 'bg-cf-lime text-white hover:bg-cf-lime-hover'
      : 'bg-red-700 text-white border border-red-800 hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="bg-cf-card border border-cf-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div>
          <h2
            id="confirm-modal-title"
            className="text-lg font-semibold text-cf-ink"
          >
            {title}
          </h2>
          <p className="text-sm text-cf-secondary mt-1.5 leading-relaxed">
            {message}
          </p>
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-cf-surface text-cf-secondary border border-cf-border hover:text-cf-ink hover:border-cf-border-strong transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${confirmClass}`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmModal
