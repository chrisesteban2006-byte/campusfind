import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'

function Register() {
  const [fullName, setFullName] = useState('')
  const [schoolId, setSchoolId] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: {
          full_name: fullName,
          school_id: schoolId,
        },
      },
    })

    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    setSuccess(
      'Registration successful! Please check your email if confirmation is required.'
    )
    setFullName('')
    setSchoolId('')
    setEmail('')
    setPassword('')
  }

  const inputClass =
    'w-full bg-cf-bg border border-cf-border rounded-lg px-4 py-2.5 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-gold-bright'
  const labelClass =
    'block text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-2'

  return (
    <div
      className="min-h-screen text-white flex items-center justify-center px-4 py-10 relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, #081d4d 0%, #0d2f78 58%, #17409a 100%)',
      }}
    >
      <div
        className="pointer-events-none fixed top-0 right-0 w-[560px] h-[380px] opacity-35"
        style={{
          background:
            'radial-gradient(circle at top right, rgba(245, 184, 46, 0.34), transparent 64%)',
        }}
      />
      <div
        className="pointer-events-none fixed bottom-0 left-0 w-[520px] h-[360px] opacity-25"
        style={{
          background:
            'radial-gradient(circle at bottom left, rgba(255, 255, 255, 0.22), transparent 62%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="text-center space-y-3">
          <Link
            to="/"
            className="inline-flex items-center gap-3 text-white hover:opacity-95"
          >
            <img
              src="/dorsu-logo.png"
              alt="Davao Oriental State University logo"
              className="w-12 h-12 object-contain drop-shadow-lg"
            />
            <span className="text-3xl font-extrabold tracking-tight">
              CAMPUS<span className="text-cf-gold-bright">FIND</span>
            </span>
          </Link>
          <p className="text-xs uppercase tracking-[0.18em] text-blue-100 font-semibold">
            DORSU · Mati City Campus Lost &amp; Found Portal
          </p>
        </div>

        <div className="bg-white text-cf-ink border border-white/25 border-t-4 border-t-cf-gold-bright rounded-2xl p-7 shadow-2xl">
          <h1 className="font-display text-2xl font-bold text-cf-navy mb-1">
            Create your account
          </h1>
          <p className="text-xs text-cf-secondary mb-6">
            Register with your student or faculty credentials to report and
            claim items.
          </p>

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className={labelClass}>Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>School ID</label>
              <input
                type="text"
                required
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                placeholder="Enter your school ID"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>School Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@school.edu"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className={inputClass}
              />
            </div>

            {error && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg p-3 text-xs">
                {error}
              </div>
            )}

            {success && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-3 text-xs">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-cf-navy text-white py-2.5 rounded-lg text-sm font-semibold hover:bg-cf-navy-deep transition-colors disabled:opacity-50"
            >
              {loading ? 'Creating Account...' : 'Register'}
            </button>
          </form>

          <p className="text-center text-xs text-cf-secondary mt-6">
            Already have an account?{' '}
            <Link
              to="/login"
              className="text-cf-navy font-semibold hover:underline"
            >
              Sign In
            </Link>
          </p>
        </div>

        <p className="text-center">
          <Link
            to="/"
            className="text-xs text-blue-100 hover:text-white transition-colors"
          >
            ← Back to Home
          </Link>
        </p>
      </div>
    </div>
  )
}

export default Register
