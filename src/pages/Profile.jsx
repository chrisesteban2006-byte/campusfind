import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'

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

function Profile() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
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

      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, school_id, role, avatar_path')
        .eq('id', user.id)
        .single()

      if (!active) return

      if (error) {
        setErrorMessage(error.message)
      } else {
        setProfile(data)

        if (data?.avatar_path) {
          const { data: signed } = await supabase.storage
            .from('avatars')
            .createSignedUrl(data.avatar_path, 3600)

          if (active && signed?.signedUrl) setAvatarUrl(signed.signedUrl)
        }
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

  return (
    <AppLayout
      eyebrow="Account"
      title="My Profile"
      subtitle="View your account details and manage your profile picture."
    >
      {loading ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          Loading your profile...
        </div>
      ) : (
        <div className="max-w-2xl space-y-5">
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
                <h2 className="font-display text-2xl font-bold text-cf-navy">
                  {profile?.full_name || 'Campus User'}
                </h2>
                <p className="text-sm text-cf-secondary mt-0.5">{user?.email}</p>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-left">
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
                    <dd className="text-sm text-cf-ink mt-0.5 capitalize">
                      {profile?.role || 'user'}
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
        </div>
      )}
    </AppLayout>
  )
}

export default Profile