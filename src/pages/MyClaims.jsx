import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import ConfirmModal from '../components/ConfirmModal'
import { StatusBadge } from '../components/StatusBadge'

function MyClaims() {
  const navigate = useNavigate()

  const [userId, setUserId] = useState(null)
  const [claims, setClaims] = useState([])
  const [reportMap, setReportMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  // Proof pictures: signed links keyed by storage path, and the enlarged view
  const [proofUrls, setProofUrls] = useState({})
  const [viewImage, setViewImage] = useState(null)

  // Edit proof modal state
  const [editingClaim, setEditingClaim] = useState(null)
  const [editProof, setEditProof] = useState('')
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // Delete / withdraw modal state
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let active = true

    const loadClaims = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/login', { replace: true })
        return
      }

      if (!active) return
      setUserId(user.id)

      const { data, error } = await supabase
        .from('claims')
        .select(
          'id, report_id, proof_description, proof_image_path, status, created_at, reviewed_at'
        )
        .eq('claimant_id', user.id)
        .order('created_at', { ascending: false })

      if (!active) return

      if (error) {
        setErrorMessage(error.message)
      } else {
        const claimsData = data || []
        setClaims(claimsData)

        // Create temporary viewing links for the private proof pictures
        const imagePaths = claimsData
          .map((c) => c.proof_image_path)
          .filter(Boolean)

        if (imagePaths.length > 0) {
          const { data: signed } = await supabase.storage
            .from('claim-proofs')
            .createSignedUrls(imagePaths, 3600)

          if (active && signed) {
            setProofUrls(
              Object.fromEntries(
                signed
                  .filter((item) => item.signedUrl)
                  .map((item) => [item.path, item.signedUrl])
              )
            )
          }
        }

        const reportIds = [
          ...new Set(claimsData.map((c) => c.report_id).filter(Boolean)),
        ]
        if (reportIds.length > 0) {
          const { data: relatedReports } = await supabase
            .from('reports')
            .select('id, item_name, location')
            .in('id', reportIds)

          if (active && relatedReports) {
            setReportMap(
              Object.fromEntries(relatedReports.map((r) => [r.id, r]))
            )
          }
        }
      }

      setLoading(false)
    }

    loadClaims()

    return () => {
      active = false
    }
  }, [navigate])

  const openEditModal = (claim) => {
    setEditError('')
    setErrorMessage('')
    setSuccessMessage('')
    setEditingClaim(claim)
    setEditProof(claim.proof_description || '')
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingClaim || !userId) return

    setEditError('')
    if (editProof.trim().length < 5) {
      setEditError('Proof of ownership must be at least 5 characters.')
      return
    }

    setSavingEdit(true)

    const { data, error } = await supabase
      .from('claims')
      .update({ proof_description: editProof.trim() })
      .eq('id', editingClaim.id)
      .eq('claimant_id', userId)
      .eq('status', 'Pending')
      .select('id, proof_description')
      .maybeSingle()

    setSavingEdit(false)

    if (error) {
      setEditError(error.message)
      return
    }

    if (!data) {
      setEditError(
        'Claim could not be updated. It may no longer be pending, or your database RLS UPDATE policy needs to be enabled.'
      )
      return
    }

    setClaims((prev) =>
      prev.map((c) =>
        c.id === editingClaim.id
          ? { ...c, proof_description: data.proof_description }
          : c
      )
    )
    setEditingClaim(null)
    setSuccessMessage('Claim proof updated successfully.')
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !userId) return

    setDeleting(true)
    setErrorMessage('')
    setSuccessMessage('')

    const { data, error } = await supabase
      .from('claims')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('claimant_id', userId)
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
        'Claim could not be withdrawn. Only pending claims can be removed, and DELETE RLS policy must be enabled in Supabase.'
      )
      setDeleteTarget(null)
      return
    }

    // Remove the uploaded proof picture too, so no unused file stays in storage
    if (deleteTarget.proof_image_path) {
      await supabase.storage
        .from('claim-proofs')
        .remove([deleteTarget.proof_image_path])
    }

    setClaims((prev) => prev.filter((c) => c.id !== deleteTarget.id))
    setDeleteTarget(null)
    setSuccessMessage('Pending claim withdrawn successfully.')
  }

  const filteredClaims = claims.filter(
    (claim) => statusFilter === 'All' || claim.status === statusFilter
  )

  const counts = {
    All: claims.length,
    Pending: claims.filter((c) => c.status === 'Pending').length,
    Approved: claims.filter((c) => c.status === 'Approved').length,
    Rejected: claims.filter((c) => c.status === 'Rejected').length,
  }

  return (
    <AppLayout
      eyebrow="Verification Tracker"
      title="My Ownership Claims"
      subtitle="Monitor review status, update proof details, or withdraw pending claim requests."
      actions={
        <Link
          to="/browse-reports"
          className="bg-cf-lime text-cf-bg font-semibold text-sm px-4 py-2 rounded-lg hover:bg-cf-lime-hover transition-colors"
        >
          Browse Found Items
        </Link>
      }
    >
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
          Loading your claims...
        </div>
      ) : filteredClaims.length === 0 ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center space-y-4">
          <p className="text-sm text-cf-secondary">
            {claims.length === 0
              ? "You haven't submitted any ownership claims yet."
              : `No ${statusFilter.toLowerCase()} claims found.`}
          </p>
          {claims.length === 0 && (
            <Link
              to="/browse-reports"
              className="inline-flex items-center bg-cf-lime text-cf-bg text-sm font-semibold px-5 py-2.5 rounded-lg hover:bg-cf-lime-hover transition-colors"
            >
              Browse Found Items
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredClaims.map((claim) => {
            const relatedReport = reportMap[claim.report_id]

            return (
              <article
                key={claim.id}
                className="bg-cf-card border border-cf-border rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <h2 className="text-base font-semibold text-cf-ink">
                        {relatedReport?.item_name || `Claim #${claim.id}`}
                      </h2>
                      <p className="text-xs text-cf-muted mt-0.5">
                        Claim #{claim.id} · Report #{claim.report_id}
                        {relatedReport?.location
                          ? ` · ${relatedReport.location}`
                          : ''}
                      </p>
                    </div>
                    <StatusBadge label={claim.status} />
                  </div>

                  <div className="bg-cf-bg border border-cf-border/80 rounded-lg p-3.5 mb-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1">
                      Proof of Ownership
                    </p>
                    <p className="text-sm text-cf-secondary leading-relaxed">
                      {claim.proof_description}
                    </p>

                    {claim.proof_image_path &&
                      (proofUrls[claim.proof_image_path] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setViewImage(proofUrls[claim.proof_image_path])
                          }
                          className="mt-3 block text-left"
                        >
                          <img
                            src={proofUrls[claim.proof_image_path]}
                            alt="Proof of ownership"
                            className="h-32 w-auto max-w-full rounded-lg border border-cf-border object-cover hover:border-cf-lime transition-colors"
                          />
                          <span className="block mt-1 text-[11px] text-cf-muted">
                            Click to enlarge
                          </span>
                        </button>
                      ) : (
                        <p className="mt-3 text-xs text-cf-muted">
                          Proof picture could not be loaded.
                        </p>
                      ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="pt-3 border-t border-cf-border/70 flex flex-wrap justify-between gap-2 text-xs text-cf-muted">
                    <span>
                      Submitted:{' '}
                      {new Date(claim.created_at).toLocaleDateString()}
                    </span>
                    {claim.reviewed_at && (
                      <span>
                        Reviewed:{' '}
                        {new Date(claim.reviewed_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  {claim.status === 'Pending' && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-cf-border/50">
                      <button
                        type="button"
                        onClick={() => openEditModal(claim)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cf-surface text-cf-ink border border-cf-border hover:border-cf-border-strong transition-colors"
                      >
                        Edit Proof
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(claim)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-colors"
                      >
                        Withdraw
                      </button>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* EDIT PROOF MODAL */}
      {editingClaim && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-cf-card border border-cf-border rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-cf-ink mb-1">
              Edit Proof of Ownership
            </h2>
            <p className="text-xs text-cf-secondary mb-4">
              Update your verification details while your claim is pending
              review.
            </p>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-cf-secondary mb-1.5">
                  Proof Description
                </label>
                <textarea
                  rows="4"
                  value={editProof}
                  onChange={(e) => setEditProof(e.target.value)}
                  className="w-full bg-cf-bg border border-cf-border rounded-lg p-3 text-sm text-cf-ink focus:outline-none focus:border-cf-lime"
                />
              </div>

              {editError && (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg p-3 text-xs">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingClaim(null)}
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

      {/* WITHDRAW CLAIM CONFIRMATION */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Withdraw Claim Request"
        message={
          deleteTarget
            ? `Are you sure you want to withdraw Claim #${deleteTarget.id}? This will permanently remove your pending claim.`
            : ''
        }
        confirmLabel="Withdraw Claim"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* ENLARGED PROOF PICTURE */}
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
              alt="Proof of ownership, enlarged"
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

export default MyClaims