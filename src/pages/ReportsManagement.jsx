import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import ConfirmModal from '../components/ConfirmModal'
import { StatusBadge } from '../components/StatusBadge'
import { SearchIcon } from '../components/Icons'

const REJECTION_SUGGESTIONS = [
  'The owner has already found the item.',
  'The item has already been claimed.',
  'Duplicate report.',
  'Not enough details to verify the report.',
]

function ReportsManagement() {
  const navigate = useNavigate()

  const [reports, setReports] = useState([])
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

      const { data, error } = await supabase
        .from('reports')
        .select(
          'id, item_name, report_type, location, status, description, created_at, rejection_reason'
        )
        .order('created_at', { ascending: false })

      if (!active) return

      if (error) {
        setErrorMessage(error.message)
      } else {
        setReports(data || [])
      }

      setLoading(false)
    }

    loadReports()

    return () => {
      active = false
    }
  }, [navigate])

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
            placeholder="Filter by item or location..."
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
        <div className="bg-cf-card border border-cf-border rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-cf-border flex items-center justify-between">
            <h2 className="text-base font-semibold text-cf-ink">
              Submitted Reports ({filteredReports.length})
            </h2>
          </div>

          {filteredReports.length === 0 ? (
            <p className="p-8 text-center text-sm text-cf-secondary">
              No matching reports found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-cf-border bg-cf-surface/70 text-[11px] uppercase tracking-wider text-cf-muted">
                    <th className="py-3 px-5 font-semibold">Item</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Location</th>
                    <th className="py-3 px-4 font-semibold">Description</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Submitted</th>
                    <th className="py-3 px-5 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-cf-border/70">
                  {filteredReports.map((report) => (
                    <tr
                      key={report.id}
                      className="hover:bg-cf-surface/40 transition-colors align-top"
                    >
                      <td className="py-4 px-5 font-medium text-cf-ink whitespace-nowrap">
                        {report.item_name}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <StatusBadge label={report.report_type} />
                      </td>
                      <td className="py-4 px-4 text-cf-secondary">
                        {report.location}
                      </td>
                      <td className="py-4 px-4 text-cf-secondary max-w-xs">
                        {report.description}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <StatusBadge label={report.status} />
                        {report.status === 'Rejected' &&
                          report.rejection_reason && (
                            <p className="mt-1.5 text-[11px] text-rose-300/80 max-w-[11rem] whitespace-normal">
                              Reason: {report.rejection_reason}
                            </p>
                          )}
                      </td>
                      <td className="py-4 px-4 text-cf-muted text-xs whitespace-nowrap">
                        {new Date(report.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {report.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({ type: 'approve', report })
                                }
                                className="bg-cf-lime text-cf-bg px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-cf-lime-hover transition-colors"
                              >
                                Approve
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({ type: 'reject', report })
                                }
                                className="bg-amber-500/15 text-amber-300 border border-amber-500/30 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-amber-500/25 transition-colors"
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
                            className="bg-rose-500/15 text-rose-300 border border-rose-500/30 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-rose-500/25 transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
              You are rejecting "{confirmAction.report.item_name}". Please
              explain why. The reason is required.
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