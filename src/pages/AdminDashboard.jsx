import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import { StatusBadge } from '../components/StatusBadge'

function AdminDashboard() {
  const navigate = useNavigate()

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    pendingClaims: 0,
  })

  const [recentReports, setRecentReports] = useState([])

  useEffect(() => {
    let active = true

    const loadDashboard = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/login', { replace: true })
        return
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single()

      if (error || data?.role !== 'admin') {
        navigate('/', { replace: true })
        return
      }

      if (!active) return
      setProfile(data)

      const [summaryViewResult, reportsResult] = await Promise.all([
        supabase
          .from('admin_dashboard_summary')
          .select(
            'total_reports, pending_reports, approved_reports, pending_claims'
          )
          .maybeSingle(),
        supabase
          .from('reports')
          .select('id, item_name, report_type, location, status, created_at')
          .order('created_at', { ascending: false })
          .limit(5),
      ])

      if (!active) return

      if (!summaryViewResult.error && summaryViewResult.data) {
        setStats({
          total: summaryViewResult.data.total_reports ?? 0,
          pending: summaryViewResult.data.pending_reports ?? 0,
          approved: summaryViewResult.data.approved_reports ?? 0,
          pendingClaims: summaryViewResult.data.pending_claims ?? 0,
        })
      } else {
        // Fallback to direct table counts if SQL View hasn't been created yet
        const [
          totalResult,
          pendingResult,
          approvedResult,
          pendingClaimsResult,
        ] = await Promise.all([
          supabase.from('reports').select('*', { count: 'exact', head: true }),
          supabase
            .from('reports')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'Pending'),
          supabase
            .from('reports')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'Approved'),
          supabase
            .from('claims')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'Pending'),
        ])

        if (!active) return

        const statsError =
          totalResult.error ||
          pendingResult.error ||
          approvedResult.error ||
          pendingClaimsResult.error

        if (statsError) {
          setErrorMessage(statsError.message)
        } else {
          setStats({
            total: totalResult.count ?? 0,
            pending: pendingResult.count ?? 0,
            approved: approvedResult.count ?? 0,
            pendingClaims: pendingClaimsResult.count ?? 0,
          })
        }
      }

      if (reportsResult.error) {
        setErrorMessage(reportsResult.error.message)
      } else {
        setRecentReports(reportsResult.data ?? [])
      }

      setLoading(false)
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [navigate])

  const statCards = [
    {
      title: 'Total Reports',
      value: stats.total,
      accent: 'text-cf-ink',
      note: 'All submitted records',
    },
    {
      title: 'Pending Reports',
      value: stats.pending,
      accent: 'text-amber-300',
      note: 'Awaiting staff approval',
    },
    {
      title: 'Approved Reports',
      value: stats.approved,
      accent: 'text-cf-lime',
      note: 'Published on registry',
    },
    {
      title: 'Pending Claims',
      value: stats.pendingClaims,
      accent: 'text-emerald-300',
      note: 'Awaiting verification',
    },
  ]

  return (
    <AppLayout
      eyebrow="Administration"
      title="Admin Dashboard"
      subtitle={
        profile
          ? `Welcome, ${profile.full_name}. Review incoming reports and verify ownership claims.`
          : 'Campus administration overview.'
      }
      actions={
        <>
          <Link
            to="/admin/reports"
            className="bg-cf-lime text-cf-bg font-semibold text-sm px-4 py-2 rounded-lg hover:bg-cf-lime-hover transition-colors"
          >
            Reports Management
          </Link>
          <Link
            to="/admin/claims"
            className="bg-cf-surface text-cf-ink border border-cf-border font-medium text-sm px-4 py-2 rounded-lg hover:border-cf-border-strong hover:bg-cf-elevated transition-colors"
          >
            Claims Management
          </Link>
        </>
      }
    >
      {loading ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          Loading administrator dashboard...
        </div>
      ) : (
        <div className="space-y-6">
          {errorMessage && (
            <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-4 text-sm">
              Error: {errorMessage}
            </div>
          )}

          {/* OVERVIEW STAT CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map((card) => (
              <div
                key={card.title}
                className="bg-cf-card border border-cf-border rounded-xl p-5"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-cf-muted">
                  {card.title}
                </p>
                <p className={`text-3xl font-bold mt-2.5 ${card.accent}`}>
                  {card.value}
                </p>
                <p className="text-xs text-cf-secondary mt-1">{card.note}</p>
              </div>
            ))}
          </div>

          {/* RECENT REPORTS TABLE */}
          <div className="bg-cf-card border border-cf-border rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-cf-border flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-cf-ink">
                  Recent Reports
                </h2>
                <p className="text-xs text-cf-secondary">
                  Latest 5 submissions across the campus registry.
                </p>
              </div>

              <Link
                to="/admin/reports"
                className="text-xs font-semibold text-cf-lime hover:underline"
              >
                Manage All Reports →
              </Link>
            </div>

            {recentReports.length === 0 ? (
              <p className="p-6 text-sm text-cf-secondary">
                No reports have been submitted yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-cf-border bg-cf-surface/70 text-[11px] uppercase tracking-wider text-cf-muted">
                      <th className="py-3 px-5 font-semibold">Item Name</th>
                      <th className="py-3 px-4 font-semibold">Type</th>
                      <th className="py-3 px-4 font-semibold">Location</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-5 font-semibold text-right">
                        Date Submitted
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-cf-border/70">
                    {recentReports.map((report) => (
                      <tr
                        key={report.id}
                        className="hover:bg-cf-surface/50 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-medium text-cf-ink">
                          {report.item_name}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge label={report.report_type} />
                        </td>
                        <td className="py-3.5 px-4 text-cf-secondary">
                          {report.location}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge label={report.status} />
                        </td>
                        <td className="py-3.5 px-5 text-right text-cf-muted text-xs">
                          {new Date(report.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  )
}

export default AdminDashboard
