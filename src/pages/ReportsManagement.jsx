import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import ConfirmModal from '../components/ConfirmModal'
import { StatusBadge } from '../components/StatusBadge'
import { CalendarIcon, MapPinIcon, SearchIcon } from '../components/Icons'

const REJECTION_SUGGESTIONS = [
  'The owner has already found the item.',
  'The item has already been claimed.',
  'Duplicate report.',
  'Not enough details to verify the report.',
]

function ReportsManagement() {
  const navigate = useNavigate()

  const [reports, setReports] = useState([])
  const [categoryMap, setCategoryMap] = useState({})
  const [imageUrls, setImageUrls] = useState({})
  const [viewImage, setViewImage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchTerm, setSearchTerm] = useState('')
  const [confirmAction, setConfirmAction] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  useEffect(() => {
    let active = true

    const loadReports = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/login', { replace: true })
        return
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (profileError || profile?.role !== 'admin') {
        navigate('/', { replace: true })
        return
      }

      const [reportsRes, categoriesRes] = await Promise.all([
        supabase
          .from('reports')
          .select(
            'id, item_name, report_type, category_id, location, status, description, event_date, created_at, image_path, rejection_reason, contact_number'
          )
          .order('created_at', { ascending: false }),
        supabase.from('categories').select('id, name'),
      ])

      if (!active) return

      if (!categoriesRes.error && categoriesRes.data) {
        setCategoryMap(
          Object.fromEntries(categoriesRes.data.map((c) => [c.id, c.name]))
        )
      }

      if (reportsRes.error) {
        setErrorMessage(reportsRes.error.message)
      } else {
        const reportsData = reportsRes.data || []
        setReports(reportsData)

        const imagePaths = reportsData.map((r) => r.image_path).filter(Boolean)
        if (imagePaths.length > 0) {
          const { data: signed } = await supabase.storage
            .from('report-images')
            .createSignedUrls(imagePaths, 3600)

          if (active && signed) {
            setImageUrls(
              Object.fromEntries(
                signed
                  .filter((item) => item.signedUrl)
                  .map((item) => [item.path, item.signedUrl])
              )
            )
          }
        }
      }

      setLoading(false)
    }

    loadReports()

    return () => {
      active = false
    }
  }, [navigate])

  useEffect(() => {
    if (!viewImage) return
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setViewImage(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [viewImage])

  const closeConfirm = () => {
    setConfirmAction(null)
    setRejectReason('')
    setReasonError('')
  }

  const confirmReject = () => {
    if (rejectReason.trim().length < 5) {
      setReasonError('Please provide a reason (at least 5 characters).')
      return
    }

    setReasonError('')
    executeConfirmedAction()
  }

  const executeConfirmedAction = async () => {
    if (!confirmAction) return

    setProcessing(true)
    setErrorMessage('')
    setSuccessMessage('')

    const { type, report } = confirmAction

    if (type === 'delete') {
      const { data, error } = await supabase
        .from('reports')
        .delete()
        .eq('id', report.id)
        .select('id')
        .maybeSingle()

      if (error) {
        setErrorMessage(error.message)
      } else if (!data) {
        setErrorMessage(
          'The report was not deleted. Verify admin DELETE RLS policy is enabled.'
        )
      } else {
        if (report.image_path) {
          await supabase.storage
            .from('report-images')
            .remove([report.image_path])
        }
        setReports((current) => current.filter((item) => item.id !== report.id))
        setSuccessMessage(`Report "${report.item_name}" deleted.`)
      }
    } else {
      const newStatus = type === 'approve' ? 'Approved' : 'Rejected'

      const { data, error } = await supabase
        .from('reports')
        .update(
          type === 'reject'
            ? { status: newStatus, rejection_reason: rejectReason.trim() }
            : { status: newStatus }
        )
        .eq('id', report.id)
        .eq('status', 'Pending')
        .select('id, status, rejection_reason')
        .maybeSingle()

      if (error) {
        setErrorMessage(error.message)
      } else if (!data) {
        setErrorMessage(
          'The report was not updated. It may no longer be pending.'
        )
      } else {
        setReports((currentReports) =>
          currentReports.map((item) =>
            item.id === report.id
              ? {
                  ...item,
                  status: data.status,
                  rejection_reason: data.rejection_reason,
                }
              : item
          )
        )
        setSuccessMessage(`Report successfully ${newStatus.toLowerCase()}.`)
      }
    }

    setProcessing(false)
    closeConfirm()
  }

  const filteredReports = reports.filter((report) => {
    const matchesStatus =
      statusFilter === 'All' || report.status === statusFilter
    const q = searchTerm.trim().toLowerCase()
    const matchesSearch =
      !q ||
      report.item_name.toLowerCase().includes(q) ||
      (report.location || '').toLowerCase().includes(q) ||
      (report.description || '').toLowerCase().includes(q)
    return matchesStatus && matchesSearch
  })

  const counts = {
    All: reports.length,
    Pending: reports.filter((r) => r.status === 'Pending').length,
    Approved: reports.filter((r) => r.status === 'Approved').length,
    Rejected: reports.filter((r) => r.status === 'Rejected').length,
  }

  return (
    <AppLayout
      eyebrow="Administration"
      title="Reports Management"
      subtitle="Review, approve, reject, or delete student lost and found submissions."
      actions={
        <Link
          to="/admin"
          className="bg-cf-surface text-cf-ink border border-cf-border text-sm font-medium px-4 py-2 rounded-lg hover:border-cf-border-strong transition-colors"
        >
          ← Back to Admin Dashboard
        </Link>
      }
    >
      {/* FILTER + SEARCH BAR */}
      <div className="bg-cf-surface border border-cf-border rounded-2xl p-4 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap gap-1.5 bg-cf-bg border border-cf-border rounded-xl p-1">
          {['All', 'Pending', 'Approved', 'Rejected'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? 'bg-cf-lime text-cf-bg'
                  : 'text-cf-secondary hover:text-cf-ink'
              }`}
            >
              {status} ({counts[status]})
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <SearchIcon className="w-4 h-4 text-cf-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by item, description, or location..."
            className="w-full bg-cf-bg border border-cf-border rounded-lg pl-9 pr-3 py-2 text-xs text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime"
          />
        </div>
      </div>

      {errorMessage && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-4 text-sm mb-6">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="bg-cf-lime/10 border border-cf-lime/30 text-cf-lime rounded-xl p-4 text-sm mb-6">
          {successMessage}
        </div>
      )}

      {loading ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          Loading reports...
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-semibold text-cf-navy">
              Submitted Reports ({filteredReports.length})
            </h2>
          </div>

          {filteredReports.length === 0 ? (
            <div className="bg-cf-surface border border-cf-border rounded-2xl p-10 text-center text-sm text-cf-secondary">
              No matching reports found.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReports.map((report) => {
                const photoUrl = report.image_path
                  ? imageUrls[report.image_path]
                  : ''
                const categoryName = categoryMap[report.category_id]

                return (
                  <article
                    key={report.id}
                    className="bg-cf-card border border-cf-border rounded-2xl p-5 sm:p-6 shadow-sm"
                  >
                    <div className="flex flex-col md:flex-row gap-5">
                      {/* Uploaded photo preview */}
                      <div className="shrink-0">
                        {report.image_path ? (
                          photoUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setViewImage({
                                  url: photoUrl,
                                  title: report.item_name,
                                })
                              }
                              className="group block text-left"
                            >
                              <img
                                src={photoUrl}
                                alt={report.item_name}
                                className="w-full md:w-40 h-44 md:h-40 rounded-xl object-cover border border-cf-border group-hover:border-cf-lime transition-colors"
                              />
                              <span className="block mt-1.5 text-[11px] font-medium text-cf-muted group-hover:text-cf-navy">
                                Click photo to enlarge
                              </span>
                            </button>
                          ) : (
                            <div className="w-full md:w-40 h-40 rounded-xl bg-cf-bg border border-cf-border flex items-center justify-center p-3 text-center text-xs text-cf-muted">
                              Photo unavailable
                            </div>
                          )
                        ) : (
                          <div className="w-full md:w-40 h-28 md:h-40 rounded-xl bg-cf-bg border border-dashed border-cf-border flex items-center justify-center p-3 text-center text-xs text-cf-muted">
                            No photo uploaded
                          </div>
                        )}
                      </div>

                      {/* Report details & actions */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-lg font-bold text-cf-navy leading-snug">
                                {report.item_name}
                              </h3>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-cf-secondary mt-1">
                                {categoryName && (
                                  <span className="font-semibold text-cf-navy">
                                    {categoryName}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1">
                                  <MapPinIcon className="w-3.5 h-3.5 text-cf-muted shrink-0" />
                                  <span className="break-words">{report.location}</span>
                                </span>
                                {report.event_date && (
                                  <span className="inline-flex items-center gap-1">
                                    <CalendarIcon className="w-3.5 h-3.5 text-cf-muted shrink-0" />
                                    <span>
                                      {report.report_type === 'Lost' ? 'Lost' : 'Found'}:{' '}
                                      {new Date(report.event_date).toLocaleDateString()}
                                    </span>
                                  </span>
                                )}
                                <span>
                                  Submitted:{' '}
                                  {new Date(report.created_at).toLocaleDateString()}
                                </span>
                                {report.contact_number && (
                                  <span>Contact: {report.contact_number}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <StatusBadge label={report.report_type} />
                              <StatusBadge label={report.status} />
                            </div>
                          </div>

                          <div className="bg-cf-bg border border-cf-border/80 rounded-xl p-3.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1">
                              Description
                            </p>
                            <p className="text-sm text-cf-secondary leading-relaxed">
                              {report.description}
                            </p>
                          </div>

                          {report.status === 'Rejected' &&
                            report.rejection_reason && (
                              <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5 text-xs text-rose-300">
                                <span className="font-semibold">Rejection Reason:</span>{' '}
                                {report.rejection_reason}
                              </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-cf-border/70">
                          {report.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({ type: 'approve', report })
                                }
                                className="bg-cf-lime text-cf-bg px-4 py-2 rounded-lg text-xs font-semibold hover:bg-cf-lime-hover transition-colors"
                              >
                                Approve
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({ type: 'reject', report })
                                }
                                className="bg-amber-500/15 text-amber-300 border border-amber-500/30 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-amber-500/25 transition-colors"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({ type: 'delete', report })
                            }
                            className="bg-rose-500/15 text-rose-300 border border-rose-500/30 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-rose-500/25 transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ENLARGED REPORT PHOTO */}
      {viewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewImage(null)}
        >
          <div
            className="relative max-w-3xl w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={viewImage.url}
              alt={viewImage.title}
              className="max-h-[80vh] w-auto max-w-full mx-auto rounded-xl border border-cf-border"
            />
            <p className="mt-2 text-center text-xs text-white/90 font-medium">
              {viewImage.title}
            </p>
            <button
              type="button"
              onClick={() => setViewImage(null)}
              className="mt-3 mx-auto block px-4 py-2 rounded-lg text-xs font-medium bg-cf-surface text-cf-ink border border-cf-border hover:border-cf-border-strong"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction) && confirmAction.type !== 'reject'}
        title={
          confirmAction?.type === 'approve'
            ? 'Approve Report'
            : confirmAction?.type === 'reject'
              ? 'Reject Report'
              : 'Delete Report'
        }
        message={
          confirmAction
            ? confirmAction.type === 'delete'
              ? `Permanently delete "${confirmAction.report.item_name}" and any linked claims? This cannot be undone.`
              : `Are you sure you want to ${confirmAction.type} "${confirmAction.report.item_name}"?`
            : ''
        }
        confirmLabel={
          confirmAction?.type === 'approve'
            ? 'Approve Report'
            : confirmAction?.type === 'reject'
              ? 'Reject Report'
              : 'Delete Report'
        }
        tone={confirmAction?.type === 'approve' ? 'lime' : 'danger'}
        loading={processing}
        onConfirm={executeConfirmedAction}
        onCancel={closeConfirm}
      />

      {/* REJECTION REASON MODAL */}
      {confirmAction?.type === 'reject' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-cf-surface border border-cf-border rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-cf-ink mb-1">
              Reject Report
            </h3>
            <p className="text-sm text-cf-secondary mb-4">
              You are rejecting &quot;{confirmAction.report.item_name}&quot;.
              Please explain why. The reason is required.
            </p>

            <div className="flex flex-wrap gap-2 mb-3">
              {REJECTION_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setRejectReason(suggestion)
                    setReasonError('')
                  }}
                  className="text-[11px] bg-cf-bg border border-cf-border text-cf-secondary px-2.5 py-1 rounded-full hover:border-cf-lime hover:text-cf-ink transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <label className="block text-xs font-semibold text-cf-secondary mb-1">
              Reason for rejection
            </label>
            <textarea
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value)
                setReasonError('')
              }}
              maxLength={300}
              rows={4}
              placeholder="Example: The owner has already found the item."
              className="w-full bg-cf-bg border border-cf-border rounded-lg px-3 py-2 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime"
            />

            <div className="flex justify-between items-center mt-1 mb-4">
              <p className="text-xs text-rose-300 min-h-[1rem]">
                {reasonError}
              </p>
              <p className="text-[11px] text-cf-muted">
                {rejectReason.length}/300
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeConfirm}
                disabled={processing}
                className="bg-cf-bg text-cf-ink border border-cf-border px-4 py-2 rounded-lg text-sm font-medium hover:border-cf-border-strong transition-colors disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmReject}
                disabled={processing}
                className="bg-rose-500/15 text-rose-300 border border-rose-500/30 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-rose-500/25 transition-colors disabled:opacity-50"
              >
                {processing ? 'Rejecting...' : 'Reject Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}

export default ReportsManagement
