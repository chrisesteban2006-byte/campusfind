import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import { StatusBadge } from '../components/StatusBadge'
import { MapPinIcon } from '../components/Icons'

const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5 MB

function ClaimItem() {
  const { reportId } = useParams()
  const navigate = useNavigate()

  const [user, setUser] = useState(null)
  const [report, setReport] = useState(null)
  const [proofDescription, setProofDescription] = useState('')
  const [proofFile, setProofFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [fileInputKey, setFileInputKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true

    const loadData = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/login', { replace: true })
        return
      }

      if (!active) return
      setUser(user)

      const { data, error } = await supabase
        .from('reports')
        .select('id, item_name, location, description, user_id')
        .eq('id', reportId)
        .eq('status', 'Approved')
        .eq('report_type', 'Found')
        .maybeSingle()

      if (!active) return

      if (error) {
        setErrorMessage(error.message)
      } else if (!data) {
        setErrorMessage('This found item is unavailable for claiming.')
      } else if (data.user_id === user.id) {
        setErrorMessage('You cannot claim your own report.')
      } else {
        setReport(data)
      }

      setLoading(false)
    }

    loadData()

    return () => {
      active = false
    }
  }, [reportId, navigate])

  // Free the temporary preview link when the picture changes or the page closes
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]

    setErrorMessage('')
    setProofFile(null)
    setPreviewUrl('')

    if (!file) return

    if (!ALLOWED_IMAGE_TYPES[file.type]) {
      setErrorMessage('Please choose a JPG, PNG, or WEBP picture.')
      setFileInputKey((key) => key + 1)
      return
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setErrorMessage('The picture is too large. The maximum size is 5 MB.')
      setFileInputKey((key) => key + 1)
      return
    }

    setProofFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!proofDescription.trim()) {
      setErrorMessage('Please provide a description as proof.')
      return
    }

    if (!proofFile) {
      setErrorMessage('Please upload a picture as proof of ownership.')
      return
    }

    setSubmitting(true)
    setErrorMessage('')
    setSuccessMessage('')

    // 1. Upload the picture into this student's own folder
    const extension = ALLOWED_IMAGE_TYPES[proofFile.type]
    const imagePath = `${user.id}/${crypto.randomUUID()}.${extension}`

    const { error: uploadError } = await supabase.storage
      .from('claim-proofs')
      .upload(imagePath, proofFile, {
        contentType: proofFile.type,
        upsert: false,
      })

    if (uploadError) {
      setErrorMessage(`Picture upload failed: ${uploadError.message}`)
      setSubmitting(false)
      return
    }

    // 2. Save the claim together with the picture's location
    const { error } = await supabase.from('claims').insert({
      report_id: report.id,
      claimant_id: user.id,
      proof_description: proofDescription.trim(),
      proof_image_path: imagePath,
      status: 'Pending',
    })

    if (error) {
      // The claim was not saved, so remove the picture that was just uploaded
      await supabase.storage.from('claim-proofs').remove([imagePath])
      setErrorMessage(error.message)
    } else {
      setSuccessMessage('Your claim has been submitted successfully!')
      setProofDescription('')
      setProofFile(null)
      setPreviewUrl('')
      setFileInputKey((key) => key + 1)
    }

    setSubmitting(false)
  }

  return (
    <AppLayout
      eyebrow="Ownership Verification"
      title="Claim Found Item"
      subtitle="Submit identifying evidence to verify that this recovered item belongs to you."
      actions={
        <Link
          to="/browse-reports"
          className="bg-cf-surface text-cf-ink border border-cf-border text-sm font-medium px-4 py-2 rounded-lg hover:border-cf-border-strong transition-colors"
        >
          ← Back to Browse
        </Link>
      }
    >
      {loading ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          Loading item details...
        </div>
      ) : (
        <div className="max-w-2xl space-y-5">
          {errorMessage && (
            <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-4 text-sm">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="bg-cf-lime/10 border border-cf-lime/30 text-cf-lime rounded-xl p-4 text-sm flex flex-wrap items-center justify-between gap-3">
              <span>{successMessage}</span>
              <Link
                to="/my-claims"
                className="font-semibold underline hover:text-cf-lime-hover"
              >
                Track in My Claims →
              </Link>
            </div>
          )}

          {report && (
            <div className="bg-cf-card border border-cf-border rounded-2xl p-6 space-y-6">
              <div className="bg-cf-bg border border-cf-border rounded-xl p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold text-cf-ink">
                    {report.item_name}
                  </h2>
                  <StatusBadge label="Found" />
                </div>

                <p className="text-sm text-cf-secondary leading-relaxed">
                  {report.description}
                </p>

                <p className="text-xs text-cf-muted flex items-center gap-1.5 pt-1">
                  <MapPinIcon className="w-3.5 h-3.5 text-cf-secondary" />
                  <span>Found at: {report.location}</span>
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-2">
                    Proof of Ownership
                  </label>
                  <textarea
                    value={proofDescription}
                    onChange={(e) => setProofDescription(e.target.value)}
                    placeholder="Describe unique identifying details (serial number, stickers, contents, scratches, or lock screen) that prove ownership..."
                    className="w-full bg-cf-bg border border-cf-border rounded-lg p-3.5 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime"
                    rows="5"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-2">
                    Proof Picture
                  </label>
                  <input
                    key={fileInputKey}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="w-full bg-cf-bg border border-cf-border rounded-lg p-2.5 text-sm text-cf-secondary file:mr-3 file:rounded-md file:border-0 file:bg-cf-lime file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-cf-bg hover:file:bg-cf-lime-hover focus:outline-none focus:border-cf-lime"
                  />
                  <p className="text-[11px] text-cf-muted mt-1.5">
                    Upload a clear photo that shows you own this item, such as a
                    picture of you with it, a receipt, or its box. JPG, PNG, or
                    WEBP, up to 5 MB. Only school personnel can see it.
                  </p>

                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Selected proof preview"
                      className="mt-3 h-40 w-auto max-w-full rounded-lg border border-cf-border object-cover"
                    />
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-cf-lime text-cf-bg py-3 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Submitting Claim...' : 'Submit Claim Request'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  )
}

export default ClaimItem