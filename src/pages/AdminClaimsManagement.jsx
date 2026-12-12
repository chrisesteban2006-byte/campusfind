import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import ConfirmModal from '../components/ConfirmModal'
import { StatusBadge } from '../components/StatusBadge'

function AdminClaimsManagement() {
  const navigate = useNavigate()

  const [claims, setClaims] = useState([])
  const [reportMap, setReportMap] = useState({})
  const [profileMap, setProfileMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [confirmAction, setConfirmAction] = useState(null)

  // Proof pictures: signed links keyed by storage path, and the enlarged view
  const [proofUrls, setProofUrls] = useState({})
  const [viewImage, setViewImage] = useState(null)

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
        .from('claims')
        .select(
          'id, report_id, claimant_id, proof_description, proof_image_path, status, created_at, reviewed_by, reviewed_at'
        )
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
        const claimantIds = [
          ...new Set(claimsData.map((c) => c.claimant_id).filter(Boolean)),
        ]

        const [reportsLookup, profilesLookup] = await Promise.all([
          reportIds.length > 0
            ? supabase
                .from('reports')
                .select('id, item_name, location')
                .in('id', reportIds)
            : Promise.resolve({ data: [] }),
          claimantIds.length > 0
            ? supabase
                .from('profiles')
                .select('id, full_name, school_id')
                .in('id', claimantIds)
            : Promise.resolve({ data: [] }),
        ])

        if (!active) return

        if (reportsLookup.data) {
          setReportMap(
            Object.fromEntries(reportsLookup.data.map((r) => [r.id, r]))
          )
        }
        if (profilesLookup.data) {
          setProfileMap(
            Object.fromEntries(profilesLookup.data.map((p) => [p.id, p]))
          )
        }
      }

      setLoading(false)
    }

    loadClaims()

    return () => {
      active = false
    }
  }, [navigate])

  const executeConfirmedAction = async () => {
    if (!confirmAction) return

    setProcessing(true)
    setErrorMessage('')
    setSuccessMessage('')

    const { type, claim } = confirmAction

    if (type === 'delete') {
      const { data, error } = await supabase
        .from('claims')
        .delete()
        .eq('id', claim.id)
        .select('id')
        .maybeSingle()

      if (error) {
        setErrorMessage(error.message)
      } else if (!data) {
        setErrorMessage(
          'The claim was not deleted. Verify admin DELETE RLS policy is enabled.'
        )
      } else {
        // Remove the proof picture too, so no unused file stays in storage
        if (claim.proof_image_path) {
          await supabase.storage
            .from('claim-proofs')
            .remove([claim.proof_image_path])
        }

        setClaims((current) => current.filter((item) => item.id !== claim.id))
        setSuccessMessage(`Claim #${claim.id} deleted.`)
      }
    } else {
      const newStatus = type === 'approve' ? 'Approved' : 'Rejected'

      const { data, error } = await supabase
        .from('claims')
        .update({ status: newStatus })
        .eq('id', claim.id)
        .eq('status', 'Pending')
        .select('id, status')
        .maybeSingle()

      if (error) {
        setErrorMessage(error.message)
      } else if (!data) {
        setErrorMessage(
          'The claim was not updated. It may no longer be pending.'
        )
      } else {
        setClaims((currentClaims) =>
          currentClaims.map((item) =>
            item.id === claim.id ? { ...item, status: data.status } : item
          )
        )
        setSuccessMessage(`Claim successfully ${newStatus.toLowerCase()}.`)
      }
    }

    setProcessing(false)
    setConfirmAction(null)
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
      eyebrow="Administration"
      title="Claims Management"
      subtitle="Verify proof of ownership submitted by students and approve, reject, or delete claim requests."
      actions={
        <Link
          to="/admin"
          className="bg-cf-surface text-cf-ink border border-cf-border text-sm font-medium px-4 py-2 rounded-lg hover:border-cf-border-strong transition-colors"
        >
          ← Back to Admin Dashboard
        </Link>
      }
    >
      {/* STATUS FILTER TABS */}
      <div className="mb-6">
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
          Loading claims...
        </div>
      ) : filteredClaims.length === 0 ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          {claims.length === 0
            ? 'No claims have been submitted yet.'
            : `No ${statusFilter.toLowerCase()} claims found.`}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredClaims.map((claim) => {
            const report = reportMap[claim.report_id]
            const claimant = profileMap[claim.claimant_id]

            return (
              <article
                key={claim.id}
                className="bg-cf-card border border-cf-border rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-cf-ink">
                      {report?.item_name
                        ? `${report.item_name} — Claim #${claim.id}`
                        : `Claim #${claim.id}`}
                    </h2>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-cf-secondary mt-1">
                      <span>Report ID: {claim.report_id}</span>
                      {report?.location && (
                        <span>Location: {report.location}</span>
                      )}
                      <span>
                        Claimant:{' '}
                        {claimant?.full_name
                          ? `${claimant.full_name}${claimant.school_id ? ` (${claimant.school_id})` : ''}`
                          : claim.claimant_id}
                      </span>
                    </div>
                  </div>

                  <StatusBadge label={claim.status} />
                </div>

                <div className="bg-cf-bg border border-cf-border/80 rounded-xl p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1.5">
                    Proof of Ownership
                  </p>
                  <p className="text-sm text-cf-secondary leading-relaxed">
                    {claim.proof_description}
                  </p>

                  {claim.proof_image_path ? (
                    proofUrls[claim.proof_image_path] ? (
                      <button
                        type="button"
                        onClick={() =>
                          setViewImage(proofUrls[claim.proof_image_path])
                        }
                        className="mt-3 block text-left"
                      >
                        <img
                          src={proofUrls[claim.proof_image_path]}
                          alt={`Proof picture for claim ${claim.id}`}
                          className="h-40 w-auto max-w-full rounded-lg border border-cf-border object-cover hover:border-cf-lime transition-colors"
                        />
                        <span className="block mt-1 text-[11px] text-cf-muted">
                          Click to enlarge
                        </span>
                      </button>
                    ) : (
                      <p className="mt-3 text-xs text-cf-muted">
                        Proof picture could not be loaded.
                      </p>
                    )
                  ) : (
                    <p className="mt-3 text-xs text-cf-muted">
                      No proof picture was uploaded for this claim.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-cf-border/70">
                  <div className="text-xs text-cf-muted space-y-0.5">
                    <p>
                      Submitted: {new Date(claim.created_at).toLocaleString()}
                    </p>
                    {claim.reviewed_at && (
                      <p>
                        Reviewed: {new Date(claim.reviewed_at).toLocaleString()}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {claim.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({ type: 'approve', claim })
                          }
                          className="bg-cf-lime text-cf-bg px-4 py-2 rounded-lg text-xs font-semibold hover:bg-cf-lime-hover transition-colors"
                        >
                          Approve Claim
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({ type: 'reject', claim })
                          }
                          className="bg-amber-500/15 text-amber-300 border border-amber-500/30 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-amber-500/25 transition-colors"
                        >
                          Reject Claim
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({ type: 'delete', claim })
                      }
                      className="bg-rose-500/15 text-rose-300 border border-rose-500/30 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-rose-500/25 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'approve'
            ? 'Approve Ownership Claim'
            : confirmAction?.type === 'reject'
              ? 'Reject Ownership Claim'
              : 'Delete Claim'
        }
        message={
          confirmAction
            ? confirmAction.type === 'delete'
              ? `Permanently delete Claim #${confirmAction.claim.id}? This action cannot be undone.`
              : `Are you sure you want to ${confirmAction.type} Claim #${confirmAction.claim.id}?`
            : ''
        }
        confirmLabel={
          confirmAction?.type === 'approve'
            ? 'Approve Claim'
            : confirmAction?.type === 'reject'
              ? 'Reject Claim'
              : 'Delete Claim'
        }
        tone={confirmAction?.type === 'approve' ? 'lime' : 'danger'}
        loading={processing}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmAction(null)}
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

export default AdminClaimsManagement