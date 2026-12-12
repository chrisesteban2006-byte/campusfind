import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import ConfirmModal from '../components/ConfirmModal'
import { StatusBadge } from '../components/StatusBadge'
import { CalendarIcon, MapPinIcon } from '../components/Icons'

function MyReports() {
  const navigate = useNavigate()

  const [userId, setUserId] = useState(null)
  const [reports, setReports] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  // Item pictures: signed links keyed by storage path, and the enlarged view
  const [imageUrls, setImageUrls] = useState({})
  const [viewImage, setViewImage] = useState(null)

  // Edit modal state
  const [editingReport, setEditingReport] = useState(null)
  const [editForm, setEditForm] = useState({
    report_type: 'Lost',
    item_name: '',
    category_id: '',
    description: '',
    location: '',
    event_date: '',
  })
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const today = new Date().toLocaleDateString('en-CA')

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

      if (!active) return
      setUserId(user.id)

      const [reportsRes, categoriesRes] = await Promise.all([
        supabase
          .from('reports')
          .select(
            'id, item_name, report_type, category_id, location, status, description, event_date, created_at, image_path, rejection_reason'
          )
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase.from('categories').select('id, name').order('name'),
      ])

      if (!active) return

      if (reportsRes.error) {
        setErrorMessage(reportsRes.error.message)
      } else {
        const reportsData = reportsRes.data || []
        setReports(reportsData)

        // Create temporary viewing links for the private item pictures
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

      if (!categoriesRes.error && categoriesRes.data) {
        setCategories(categoriesRes.data)
      }

      setLoading(false)
    }

    loadReports()

    return () => {
      active = false
    }
  }, [navigate])

  const openEditModal = (report) => {
    setEditError('')
    setErrorMessage('')
    setSuccessMessage('')
    setEditingReport(report)
    setEditForm({
      report_type: report.report_type || 'Lost',
      item_name: report.item_name || '',
      category_id: report.category_id ? String(report.category_id) : '',
      description: report.description || '',
      location: report.location || '',
      event_date: report.event_date || '',
    })
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingReport || !userId) return

    setEditError('')

    if (
      !editForm.item_name.trim() ||
      !editForm.category_id ||
      !editForm.description.trim() ||
      !editForm.location.trim() ||
      !editForm.event_date
    ) {
      setEditError('Please complete all required fields.')
      return
    }

    if (editForm.item_name.trim().length < 2) {
      setEditError('Item name must be at least 2 characters.')
      return
    }

    if (editForm.description.trim().length < 5) {
      setEditError('Description must be at least 5 characters.')
      return
    }

    if (editForm.location.trim().length < 2) {
      setEditError('Location must be at least 2 characters.')
      return
    }

    if (editForm.event_date > today) {
      setEditError('The date cannot be in the future.')
      return
    }

    setSavingEdit(true)

    const { data, error } = await supabase
      .from('reports')
      .update({
        report_type: editForm.report_type,
        item_name: editForm.item_name.trim(),
        category_id: Number(editForm.category_id),
        description: editForm.description.trim(),
        location: editForm.location.trim(),
        event_date: editForm.event_date,
      })
      .eq('id', editingReport.id)
      .eq('user_id', userId)
      .eq('status', 'Pending')
      .select(
        'id, item_name, report_type, category_id, location, status, description, event_date, created_at, image_path, rejection_reason'
      )
      .maybeSingle()

    setSavingEdit(false)

    if (error) {
      setEditError(error.message)
      return
    }

    if (!data) {
      setEditError(
        'Report could not be updated. It may no longer be pending, or your database RLS UPDATE policy needs to be enabled.'
      )
      return
    }

    setReports((prev) =>
      prev.map((item) => (item.id === editingReport.id ? data : item))
    )
    setEditingReport(null)
    setSuccessMessage('Report updated successfully.')
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !userId) return

    setDeleting(true)
    setErrorMessage('')
    setSuccessMessage('')

    const { data, error } = await supabase
      .from('reports')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('user_id', userId)
      .eq('status', 'Pending')
      .select('id')
      .maybeSingle()

    setDeleting(false)

    if (error) {
      setErrorMessage(error.message)
      setDeleteTarget(null)
      return
    }

    if (!data) {
      setErrorMessage(
        'Report could not be deleted. Only pending reports can be removed, and DELETE RLS policy must be enabled in Supabase.'
      )
      setDeleteTarget(null)
      return
    }

    // Remove the item picture too, so no unused file stays in storage
    if (deleteTarget.image_path) {
      await supabase.storage
        .from('report-images')
        .remove([deleteTarget.image_path])
    }

    setReports((prev) => prev.filter((item) => item.id !== deleteTarget.id))
    setDeleteTarget(null)
    setSuccessMessage('Report deleted successfully.')
  }

  const filteredReports = reports.filter(
    (report) => statusFilter === 'All' || report.status === statusFilter
  )

  const counts = {
    All: reports.length,
    Pending: reports.filter((r) => r.status === 'Pending').length,
    Approved: reports.filter((r) => r.status === 'Approved').length,
    Rejected: reports.filter((r) => r.status === 'Rejected').length,
  }

  const inputClass =
    'w-full bg-cf-bg border border-cf-border rounded-lg px-3.5 py-2 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime'
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-cf-secondary mb-1.5'

  return (
    <AppLayout
      eyebrow="Personal History"
      title="My Submitted Reports"
      subtitle="Track approval status, edit pending details, or remove unreviewed reports you have filed."
      actions={
        <Link
          to="/submit-report"
          className="bg-cf-lime text-cf-bg font-semibold text-sm px-4 py-2 rounded-lg hover:bg-cf-lime-hover transition-colors"
        >
          + New Report
        </Link>
      }
    >
      {/* STATUS FILTER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="inline-flex flex-wrap gap-1.5 bg-cf-surface border border-cf-border rounded-xl p-1.5">
          {['All', 'Pending', 'Approved', 'Rejected'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? 'bg-cf-lime text-cf-bg'
                  : 'text-cf-secondary hover:text-cf-ink'
              }`}
            >
              {status} ({counts[status]})
            </button>
          ))}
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
          Loading your reports...
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center space-y-4">
          <p className="text-sm text-cf-secondary">
            {reports.length === 0
              ? "You haven't submitted any reports yet."
              : `No ${statusFilter.toLowerCase()} reports found.`}
          </p>
          {reports.length === 0 && (
            <Link
              to="/submit-report"
              className="inline-flex items-center bg-cf-lime text-cf-bg text-sm font-semibold px-5 py-2.5 rounded-lg hover:bg-cf-lime-hover transition-colors"
            >
              Submit Your First Report
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredReports.map((report) => (
            <article
              key={report.id}
              className="bg-cf-card border border-cf-border rounded-xl p-5 flex flex-col justify-between hover:border-cf-border-strong transition-colors"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <h2 className="text-base font-semibold text-cf-ink">
                    {report.item_name}
                  </h2>

                  <div className="flex items-center gap-1.5">
                    <StatusBadge label={report.report_type} />
                    <StatusBadge label={report.status} />
                  </div>
                </div>

                {report.image_path && imageUrls[report.image_path] && (
                  <button
                    type="button"
                    onClick={() => setViewImage(imageUrls[report.image_path])}
                    aria-label={`Enlarge picture of ${report.item_name}`}
                    className="block w-full mb-4"
                  >
                    <img
  src={imageUrls[report.image_path]}
  alt={report.item_name}
  className="h-40 w-full rounded-lg border border-cf-border object-contain bg-cf-bg hover:border-cf-lime transition-colors"
/>
                  </button>
                )}

                <p className="text-sm text-cf-secondary leading-relaxed mb-4">
                  {report.description}
                </p>

                {report.status === 'Rejected' && report.rejection_reason && (
                  <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 mb-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300 mb-1">
                      Reason for rejection
                    </p>
                    <p className="text-sm text-cf-secondary leading-relaxed">
                      {report.rejection_reason}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="pt-3 border-t border-cf-border/70 flex flex-wrap items-center justify-between gap-2 text-xs text-cf-muted">
                  <span className="inline-flex items-center gap-1.5 text-cf-secondary">
                    <MapPinIcon className="w-3.5 h-3.5 text-cf-muted" />
                    {report.location}
                  </span>

                  <span className="inline-flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5 text-cf-muted" />
                    Submitted {new Date(report.created_at).toLocaleDateString()}
                  </span>
                </div>

                {report.status === 'Pending' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-cf-border/50">
                    <button
                      type="button"
                      onClick={() => openEditModal(report)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cf-surface text-cf-ink border border-cf-border hover:border-cf-border-strong transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(report)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* EDIT REPORT MODAL */}
      {editingReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-cf-card border border-cf-border rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-cf-ink mb-1">
              Edit Pending Report
            </h2>
            <p className="text-xs text-cf-secondary mb-5">
              Update details before school personnel review your submission.
            </p>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className={labelClass}>Report Type</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {['Lost', 'Found'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() =>
                        setEditForm((prev) => ({ ...prev, report_type: type }))
                      }
                      className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        editForm.report_type === type
                          ? 'bg-cf-lime text-cf-bg border-cf-lime'
                          : 'bg-cf-bg text-cf-secondary border-cf-border hover:text-cf-ink'
                      }`}
                    >
                      {type} Item
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Item Name</label>
                  <input
                    type="text"
                    value={editForm.item_name}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        item_name: e.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    value={editForm.category_id}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        category_id: e.target.value,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="">Select a category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelClass}>Description</label>
                <textarea
                  rows="3"
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className={inputClass}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Location</label>
                  <input
                    type="text"
                    value={editForm.location}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        location: e.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Event Date</label>
                  <input
                    type="date"
                    max={today}
                    value={editForm.event_date}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        event_date: e.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              {editError && (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg p-3 text-xs">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-cf-surface text-cf-secondary border border-cf-border hover:text-cf-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-cf-lime text-cf-bg hover:bg-cf-lime-hover disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE REPORT CONFIRMATION */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Pending Report"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.item_name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Report"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* ENLARGED ITEM PICTURE */}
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
              src={viewImage}
              alt="Item, enlarged"
              className="max-h-[80vh] w-auto max-w-full mx-auto rounded-xl border border-cf-border"
            />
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
    </AppLayout>
  )
}

export default MyReports