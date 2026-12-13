import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import { StatusBadge } from '../components/StatusBadge'

const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const MAX_IMAGE_SIZE = 2 * 1024 * 1024 // 2 MB

function getInitials(name) {
  if (!name) return '?'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
}

function formatDateTime(value) {
  if (!value) return 'Not available'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'

  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatDate(value) {
  if (!value) return 'Not available'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * Counts items by status (Pending, Approved, Rejected) in a single pass.
 */
function summarizeByStatus(items) {
  return items.reduce(
    (acc, item) => {
      acc.total += 1
      if (item.status === 'Approved') acc.approved += 1
      else if (item.status === 'Pending') acc.pending += 1
      else if (item.status === 'Rejected') acc.rejected += 1
      return acc
    },
    { total: 0, approved: 0, pending: 0, rejected: 0 }
  )
}

function Profile() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [reports, setReports] = useState([])
  const [claims, setClaims] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [copiedId, setCopiedId] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true

    const loadProfile = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/login', { replace: true })
        return
      }

      if (!active) return
      setUser(user)

      const [profileRes, reportsRes, claimsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('full_name, school_id, role, avatar_path, created_at')
          .eq('id', user.id)
          .single(),
        supabase
          .from('reports')
          .select('id, item_name, report_type, location, status, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('claims')
          .select('id, status, created_at')
          .eq('claimant_id', user.id)
          .order('created_at', { ascending: false }),
      ])

      if (!active) return

      if (profileRes.error) {
        setErrorMessage(profileRes.error.message)
      } else {
        setProfile(profileRes.data)

        if (profileRes.data?.avatar_path) {
          const { data: signed } = await supabase.storage
            .from('avatars')
            .createSignedUrl(profileRes.data.avatar_path, 3600)

          if (active && signed?.signedUrl) setAvatarUrl(signed.signedUrl)
        }
      }

      if (!reportsRes.error && reportsRes.data) {
        setReports(reportsRes.data)
      }
      if (!claimsRes.error && claimsRes.data) {
        setClaims(claimsRes.data)
      }

      setLoading(false)
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [navigate])

  const resetFileInput = () => {
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !user) return

    setErrorMessage('')
    setSuccessMessage('')

    if (!ALLOWED_IMAGE_TYPES[file.type]) {
      setErrorMessage('Please choose a JPG, PNG, or WEBP picture.')
      resetFileInput()
      return
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setErrorMessage('The picture is too large. The maximum size is 2 MB.')
      resetFileInput()
      return
    }

    setBusy(true)

    const oldPath = profile?.avatar_path || null
    const newPath = `${user.id}/${crypto.randomUUID()}.${ALLOWED_IMAGE_TYPES[file.type]}`

    // 1. Upload the new picture into this user's own folder
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(newPath, file, { contentType: file.type, upsert: false })

    if (uploadError) {
      setErrorMessage(`Upload failed: ${uploadError.message}`)
      setBusy(false)
      resetFileInput()
      return
    }

    // 2. Save the new picture path on the profile
    const { error: saveError } = await supabase.rpc('set_my_avatar', {
      p_path: newPath,
    })

    if (saveError) {
      await supabase.storage.from('avatars').remove([newPath])
      setErrorMessage(saveError.message)
      setBusy(false)
      resetFileInput()
      return
    }

    // 3. Remove the old picture so no unused file stays in storage
    if (oldPath) {
      await supabase.storage.from('avatars').remove([oldPath])
    }

    const { data: signed } = await supabase.storage
      .from('avatars')
      .createSignedUrl(newPath, 3600)

    setProfile((prev) => ({ ...prev, avatar_path: newPath }))
    setAvatarUrl(signed?.signedUrl || '')
    setSuccessMessage('Profile picture updated.')
    window.dispatchEvent(new Event('avatar-updated'))

    setBusy(false)
    resetFileInput()
  }

  const handleRemove = async () => {
    if (!profile?.avatar_path) return

    setBusy(true)
    setErrorMessage('')
    setSuccessMessage('')

    const oldPath = profile.avatar_path

    const { error } = await supabase.rpc('set_my_avatar', { p_path: null })

    if (error) {
      setErrorMessage(error.message)
      setBusy(false)
      return
    }

    await supabase.storage.from('avatars').remove([oldPath])

    setProfile((prev) => ({ ...prev, avatar_path: null }))
    setAvatarUrl('')
    setSuccessMessage('Profile picture removed.')
    window.dispatchEvent(new Event('avatar-updated'))

    setBusy(false)
  }

  const handleCopyUserId = async () => {
    if (!user?.id || !navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(user.id)
      setCopiedId(true)
      setTimeout(() => setCopiedId(false), 2000)
    } catch {
      // Ignore clipboard permission errors
    }
  }

  const isAdmin = profile?.role === 'admin'
  const roleLabel = isAdmin ? 'Administrator' : 'Student / Campus Member'
  const reportSummary = summarizeByStatus(reports)
  const claimSummary = summarizeByStatus(claims)
  const lostCount = reports.filter((r) => r.report_type === 'Lost').length
  const foundCount = reports.filter((r) => r.report_type === 'Found').length
  const recentReports = reports.slice(0, 3)

  return (
    <AppLayout
      eyebrow="Account"
      title="My Profile"
      subtitle="View your campus account details, recent activity, and profile picture."
    >
      {loading ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          Loading your profile...
        </div>
      ) : (
        <div className="max-w-3xl space-y-5">
          {errorMessage && (
            <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-4 text-sm">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl p-4 text-sm">
              {successMessage}
            </div>
          )}

          {/* Profile header & picture */}
          <div className="bg-cf-card border border-cf-border rounded-2xl p-6 sm:p-8 border-t-4 border-t-cf-gold-bright">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
              <div className="shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Your profile"
                    className="w-32 h-32 rounded-full object-cover border-4 border-cf-gold-bright/60"
                  />
                ) : (
                  <div className="w-32 h-32 rounded-full bg-cf-lime text-cf-bg flex items-center justify-center font-display text-4xl font-bold border-4 border-cf-gold-bright/60">
                    {getInitials(profile?.full_name)}
                  </div>
                )}
              </div>

              <div className="flex-1 w-full text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h2 className="font-display text-2xl font-bold text-cf-navy">
                    {profile?.full_name || 'Campus User'}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      user?.email_confirmed_at
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {user?.email_confirmed_at ? 'Verified Email' : 'Pending Verification'}
                  </span>
                </div>
                <p className="text-sm text-cf-secondary mt-0.5">{user?.email}</p>

                <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                  <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                      School ID
                    </dt>
                    <dd className="text-sm text-cf-ink mt-0.5">
                      {profile?.school_id || 'Not set'}
                    </dd>
                  </div>
                  <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                      Role
                    </dt>
                    <dd className="text-sm text-cf-ink mt-0.5">
                      {roleLabel}
                    </dd>
                  </div>
                  <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                      Member Since
                    </dt>
                    <dd className="text-sm text-cf-ink mt-0.5">
                      {formatDate(profile?.created_at || user?.created_at)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-cf-border">
              <p className="text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-3">
                Profile Picture
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  disabled={busy}
                  className="hidden"
                  id="avatar-input"
                />

                <label
                  htmlFor="avatar-input"
                  className={`inline-flex items-center bg-cf-lime text-cf-bg px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors cursor-pointer ${
                    busy ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {busy
                    ? 'Working...'
                    : profile?.avatar_path
                      ? 'Change Picture'
                      : 'Upload Picture'}
                </label>

                {profile?.avatar_path && (
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={busy}
                    className="px-5 py-2.5 rounded-lg text-sm font-medium bg-cf-card text-cf-secondary border border-cf-border hover:border-cf-border-strong disabled:opacity-50"
                  >
                    Remove Picture
                  </button>
                )}
              </div>

              <p className="text-[11px] text-cf-muted mt-2.5">
                JPG, PNG, or WEBP, up to 2 MB. A square picture works best.
              </p>
            </div>
          </div>

          {/* Activity Summary & Recent Reports */}
          <div className="bg-cf-card border border-cf-border rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-1">
                  Registry Summary
                </p>
                <h2 className="font-display text-xl font-bold text-cf-navy">
                  My CampusFind Activity
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  to="/submit-report"
                  className="inline-flex items-center bg-cf-lime text-cf-bg px-4 py-2 rounded-lg text-xs font-semibold hover:bg-cf-lime-hover transition-colors"
                >
                  + File Report
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center bg-cf-gold-soft text-cf-gold border border-cf-gold-bright/40 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#fae8b4] transition-colors"
                  >
                    Admin Dashboard
                  </Link>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Link
                to="/my-reports"
                className="group bg-cf-bg border border-cf-border hover:border-cf-border-strong rounded-xl p-4 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cf-muted">
                    Reports Filed
                  </span>
                  <span className="text-xs font-semibold text-cf-navy group-hover:underline">
                    View all →
                  </span>
                </div>
                <p className="font-display text-3xl font-bold text-cf-navy mt-1">
                  {reportSummary.total}
                </p>
                <p className="text-xs text-cf-secondary mt-2">
                  {lostCount} Lost · {foundCount} Found · {reportSummary.approved} Approved ·{' '}
                  {reportSummary.pending} Pending
                </p>
              </Link>

              <Link
                to="/my-claims"
                className="group bg-cf-bg border border-cf-border hover:border-cf-border-strong rounded-xl p-4 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cf-muted">
                    Ownership Claims
                  </span>
                  <span className="text-xs font-semibold text-cf-navy group-hover:underline">
                    View all →
                  </span>
                </div>
                <p className="font-display text-3xl font-bold text-cf-navy mt-1">
                  {claimSummary.total}
                </p>
                <p className="text-xs text-cf-secondary mt-2">
                  {claimSummary.approved} Approved · {claimSummary.pending} Pending ·{' '}
                  {claimSummary.rejected} Rejected
                </p>
              </Link>
            </div>

            <div className="pt-4 border-t border-cf-border">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-cf-secondary">
                  Recent Reports
                </p>
                {reports.length > 3 && (
                  <Link
                    to="/my-reports"
                    className="text-xs font-semibold text-cf-navy hover:underline"
                  >
                    See all {reports.length}
                  </Link>
                )}
              </div>

              {recentReports.length === 0 ? (
                <div className="bg-cf-bg border border-cf-border rounded-xl p-4 text-xs text-cf-secondary flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span>You haven&apos;t submitted any lost or found reports yet.</span>
                  <Link
                    to="/browse-reports"
                    className="text-cf-navy font-semibold hover:underline shrink-0"
                  >
                    Browse found items →
                  </Link>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {recentReports.map((report) => (
                    <li
                      key={report.id}
                      className="bg-cf-bg border border-cf-border rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-cf-navy truncate">
                          {report.item_name}
                        </p>
                        <p className="text-xs text-cf-secondary truncate">
                          {report.location} · {formatDate(report.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge label={report.report_type} />
                        <StatusBadge label={report.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Account Information */}
          <div className="bg-cf-card border border-cf-border rounded-2xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-1">
                  Additional Details
                </p>
                <h2 className="font-display text-xl font-bold text-cf-navy">
                  Account Information
                </h2>
              </div>
              <span className="inline-flex w-fit items-center rounded-full bg-cf-gold-soft px-3 py-1 text-xs font-semibold text-cf-gold">
                DORSU Campus Account
              </span>
            </div>

            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Email Address
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5 break-all">
                  {user?.email || 'Not available'}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  School ID
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5">
                  {profile?.school_id || 'Not set'}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Account Role
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5">{roleLabel}</dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Email Status
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5">
                  {user?.email_confirmed_at ? 'Verified' : 'Pending confirmation'}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Account Created
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5">
                  {formatDateTime(profile?.created_at || user?.created_at)}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Last Sign In
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5">
                  {formatDateTime(user?.last_sign_in_at)}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Sign-In Method
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5 capitalize">
                  {user?.app_metadata?.provider || 'Email'}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                  Avatar Status
                </dt>
                <dd className="text-sm text-cf-ink mt-0.5">
                  {profile?.avatar_path ? 'Custom picture uploaded' : 'Using initials'}
                </dd>
              </div>

              <div className="bg-cf-bg border border-cf-border rounded-lg px-3 py-2 sm:col-span-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <dt className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted">
                    User ID
                  </dt>
                  <dd className="text-sm text-cf-ink mt-0.5 font-mono break-all">
                    {user?.id || 'Not available'}
                  </dd>
                </div>
                {user?.id && (
                  <button
                    type="button"
                    onClick={handleCopyUserId}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cf-card border border-cf-border hover:border-cf-border-strong text-cf-navy transition-colors"
                  >
                    {copiedId ? 'Copied!' : 'Copy ID'}
                  </button>
                )}
              </div>
            </dl>
          </div>
        </div>
      )}
    </AppLayout>
  )
}

export default Profile
