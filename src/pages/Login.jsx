import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    navigate('/')
  }

  return (
    <div
      className="min-h-screen text-cf-ink flex items-center justify-center px-4 py-10 relative overflow-hidden bg-cover bg-center"
      style={{ backgroundImage: "url('/dorsu-campus.jpg')" }}
    >
      {/* Navy overlay keeps the text readable over the photo */}
      <div className="absolute inset-0 bg-cf-navy/80" />

      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="text-center space-y-3">
          <Link to="/" className="inline-flex flex-col items-center gap-3 hover:opacity-95">
            <img
              src="/dorsu-logo.png"
              alt="Davao Oriental State University logo"
              className="w-20 h-20 object-contain drop-shadow-lg"
            />
            <span className="font-display text-3xl font-bold tracking-wide text-white">
              CAMPUSFIND
            </span>
          </Link>
          <p className="text-xs uppercase tracking-[0.18em] text-cf-gold-bright font-semibold">
            Davao Oriental State University · Lost &amp; Found Portal
          </p>
        </div>

        <div className="bg-cf-card border border-cf-border rounded-2xl p-7 shadow-2xl border-t-4 border-t-cf-gold-bright">
          <h1 className="font-display text-xl font-bold text-cf-navy mb-1">
            Sign in to your account
          </h1>
          <p className="text-xs text-cf-secondary mb-6">
            Access your lost and found reports, claims, and campus registry.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-2">
                School Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your school email"
                className="w-full bg-cf-bg border border-cf-border rounded-lg px-4 py-2.5 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-2">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full bg-cf-bg border border-cf-border rounded-lg px-4 py-2.5 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime"
              />
            </div>

            {error && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg p-3 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-cf-lime text-cf-bg py-2.5 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-xs text-cf-secondary mt-6">
            Don&apos;t have an account?{' '}
            <Link
              to="/register"
              className="text-cf-navy font-semibold hover:underline"
            >
              Create Account
            </Link>
          </p>
        </div>

        <p className="text-center">
          <Link
            to="/"
            className="text-xs text-white/80 hover:text-white transition-colors"
          >
            ← Back to Home
          </Link>
        </p>
      </div>
    </div>
  )
}

export default Login