import { useState } from 'react'
import { Routes, Route, Link, useNavigate } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import { SearchIcon, PlusCircleIcon } from './components/Icons'
import Login from './pages/Login'
import Register from './pages/Register'
import AdminDashboard from './pages/AdminDashboard'
import ReportsManagement from './pages/ReportsManagement'
import AdminClaimsManagement from './pages/AdminClaimsManagement'
import SubmitReport from './pages/SubmitReport'
import MyReports from './pages/MyReports'
import MyClaims from './pages/MyClaims'
import BrowseReports from './pages/BrowseReports'
import ClaimItem from './pages/ClaimItem'
import Profile from './pages/Profile'

function Home() {
  const navigate = useNavigate()
  const [searchTerm, setSearchTerm] = useState('')

  const handleSearch = (e) => {
    e.preventDefault()
    navigate(`/browse-reports?search=${encodeURIComponent(searchTerm.trim())}`)
  }

  return (
    <AppLayout>
      {/* HERO */}
      <section
        className="relative overflow-hidden rounded-2xl bg-cover bg-center"
        style={{ backgroundImage: "url('/dorsu-campus.jpg')" }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(11,42,107,0.94) 0%, rgba(11,42,107,0.78) 45%, rgba(11,42,107,0.12) 100%)',
          }}
        />

        <div className="relative px-6 sm:px-12 pt-14 sm:pt-16 pb-24 sm:pb-28 max-w-2xl">
          <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight text-white leading-none">
            CAMPUS<span className="text-cf-gold-bright">FIND</span>
          </h1>
          <p className="mt-3 text-xl sm:text-2xl font-bold text-white">
            DORSU Lost and Found Registry
          </p>
          <p className="mt-4 text-lg italic text-white/90">
            Find. Report. Reclaim.
          </p>
        </div>
      </section>

      {/* SEARCH BAR */}
      <form
        onSubmit={handleSearch}
        className="relative z-10 -mt-8 mx-3 sm:mx-10 bg-white border border-cf-border rounded-xl shadow-xl p-2.5 flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <SearchIcon className="w-4 h-4 text-cf-muted absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search items, descriptions, or campus locations (e.g. wallet, laptop, notebook)..."
            className="w-full bg-transparent pl-11 pr-4 py-3 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="bg-cf-lime text-cf-bg px-8 py-3 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors"
        >
          Search
        </button>
      </form>

      {/* LOST AND FOUND CARDS */}
      <section className="grid md:grid-cols-2 gap-5 mt-8">
        <div className="bg-white/90 border border-cf-border rounded-2xl p-6 shadow-sm flex gap-4 items-start">
          <div className="flex-1">
            <span className="inline-block bg-cf-gold-soft text-cf-gold text-[10px] font-bold uppercase tracking-[0.14em] px-2.5 py-1 rounded-md mb-3">
              Lost Report
            </span>
            <h2 className="font-display text-xl font-bold text-cf-navy mb-2">
              Misplaced a Belonging?
            </h2>
            <p className="text-sm text-cf-secondary leading-relaxed mb-5">
              File an official lost item report with identifying details and
              location so campus staff and students can help you if it is
              recovered.
            </p>
            <Link
              to="/submit-report?type=Lost"
              className="inline-flex bg-cf-lime text-cf-bg px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors"
            >
              File Lost Report
            </Link>
          </div>
          <div className="hidden sm:flex w-16 h-16 shrink-0 rounded-2xl bg-cf-gold-soft items-center justify-center text-cf-gold">
            <SearchIcon className="w-8 h-8" />
          </div>
        </div>

        <div className="bg-white/90 border border-cf-border rounded-2xl p-6 shadow-sm flex gap-4 items-start">
          <div className="flex-1">
            <span className="inline-block bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-[0.14em] px-2.5 py-1 rounded-md mb-3">
              Found Property
            </span>
            <h2 className="font-display text-xl font-bold text-cf-navy mb-2">
              Found an Unclaimed Item?
            </h2>
            <p className="text-sm text-cf-secondary leading-relaxed mb-5">
              Log found property into the campus registry. School personnel
              verify every listing and review ownership claims securely.
            </p>
            <Link
              to="/submit-report?type=Found"
              className="inline-flex bg-cf-lime text-cf-bg px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors"
            >
              Log Found Item
            </Link>
          </div>
          <div className="hidden sm:flex w-16 h-16 shrink-0 rounded-2xl bg-blue-50 items-center justify-center text-cf-navy">
            <PlusCircleIcon className="w-8 h-8" />
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mt-8 bg-white/90 border border-cf-border rounded-2xl p-6 sm:p-8 shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cf-gold mb-1">
          Standard Verification Procedure
        </p>
        <h2 className="font-display text-xl font-bold text-cf-navy mb-5">
          How the Verification Process Works
        </h2>

        <div className="grid md:grid-cols-3 gap-4">
          {[
            {
              step: 'Step 01',
              title: 'Report Submission',
              text: 'Students or staff file a detailed report with the date, a picture, and the campus location for review.',
            },
            {
              step: 'Step 02',
              title: 'Administrative Review',
              text: 'School personnel verify each report and approve it before it is published to the registry.',
            },
            {
              step: 'Step 03',
              title: 'Secure Claim & Return',
              text: 'Ownership is verified with proof, then the item is handed over to its rightful owner.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-cf-surface border border-cf-border rounded-xl p-5"
            >
              <span className="inline-block bg-cf-gold-soft text-cf-gold text-[10px] font-bold uppercase tracking-[0.14em] px-2.5 py-1 rounded-md mb-3">
                {item.step}
              </span>
              <h3 className="text-sm font-semibold text-cf-navy mb-1.5">
                {item.title}
              </h3>
              <p className="text-xs text-cf-secondary leading-relaxed">
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </section>
    </AppLayout>
  )
}

function NotFound() {
  return (
    <AppLayout>
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-8xl font-extrabold text-cf-navy">
          404
        </h1>

        <h2 className="text-2xl font-bold text-cf-navy mt-4">
          Page Not Found
        </h2>

        <p className="text-cf-secondary mt-3 max-w-md">
          Sorry! The page you are looking for does not exist
          or may have been moved.
        </p>

        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center bg-cf-navy text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-900 transition-colors"
        >
          Return to Homepage
        </Link>
      </div>
    </AppLayout>
  )
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/admin/reports" element={<ReportsManagement />} />
      <Route path="/admin/claims" element={<AdminClaimsManagement />} />
      <Route path="/submit-report" element={<SubmitReport />} />
      <Route path="/my-reports" element={<MyReports />} />
      <Route path="/my-claims" element={<MyClaims />} />
      <Route path="/browse-reports" element={<BrowseReports />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/claim-item/:reportId" element={<ClaimItem />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default App