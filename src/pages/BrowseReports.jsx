import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'
import { StatusBadge } from '../components/StatusBadge'
import {
  CalendarIcon,
  DiamondBadgeIcon,
  MapPinIcon,
  SearchIcon,
} from '../components/Icons'

function BrowseReports() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [reports, setReports] = useState([])
  const [categories, setCategories] = useState([])
  const [tags, setTags] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '')
  const [filterType, setFilterType] = useState('All')
  const [filterCategory, setFilterCategory] = useState('All')
  const [filterTag, setFilterTag] = useState('All')
  const [sortOrder, setSortOrder] = useState('newest')
  // Reset all search filters
const resetFilters = () => {
  setSearchTerm('')
  setFilterType('All')
  setFilterCategory('All')
  setFilterTag('All')
  setSortOrder('newest')
}

  // Item pictures: signed links keyed by storage path, and the enlarged view
  const [imageUrls, setImageUrls] = useState({})
  const [viewImage, setViewImage] = useState(null)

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

      const [reportsRes, claimsRes, categoriesRes, tagsRes, reportTagsRes] =
        await Promise.all([
          supabase
            .from('reports')
            .select(
              'id, item_name, report_type, category_id, location, description, status, event_date, created_at, image_path, contact_number'
            )
            .eq('status', 'Approved')
            .order('created_at', { ascending: false }),
          supabase
            .from('claims')
            .select('report_id, status')
            .eq('claimant_id', user.id),
          supabase.from('categories').select('id, name').order('name'),
          supabase.from('tags').select('id, name').order('name'),
          supabase.from('report_tags').select('report_id, tag_id'),
        ])

      if (!active) return

      if (reportsRes.error) {
  setErrorMessage(
    'Unable to load campus reports. Please refresh the page and try again.'
  )
} else if (claimsRes.error) {
  setErrorMessage(
    'Unable to load your claim information. Please refresh the page and try again.'
  )
} else {
        const categoryMap = Object.fromEntries(
          (categoriesRes.data || []).map((cat) => [cat.id, cat.name])
        )

        const availableTags = !tagsRes.error && tagsRes.data ? tagsRes.data : []
        const tagNameMap = Object.fromEntries(
          availableTags.map((t) => [t.id, t])
        )
        const reportTagLookup = {}
        if (!reportTagsRes.error && reportTagsRes.data) {
          for (const rt of reportTagsRes.data) {
            const tagObj = tagNameMap[rt.tag_id]
            if (!tagObj) continue
            if (!reportTagLookup[rt.report_id]) {
              reportTagLookup[rt.report_id] = []
            }
            reportTagLookup[rt.report_id].push(tagObj)
          }
        }

        const reportsWithMeta = (reportsRes.data || []).map((report) => {
          const existingClaim = (claimsRes.data || []).find(
            (claim) => claim.report_id === report.id
          )

          return {
            ...report,
            categoryName: categoryMap[report.category_id] || null,
            tags: reportTagLookup[report.id] || [],
            claimStatus: existingClaim?.status || null,
          }
        })

        // Create temporary viewing links for the private item pictures
        const imagePaths = (reportsRes.data || [])
          .map((r) => r.image_path)
          .filter(Boolean)

        if (imagePaths.length > 0) {
          const { data: signed } = await supabase.storage
            .from('report-images')
            .createSignedUrls(imagePaths, 3600)

          if (!active) return

          if (signed) {
            setImageUrls(
              Object.fromEntries(
                signed
                  .filter((item) => item.signedUrl)
                  .map((item) => [item.path, item.signedUrl])
              )
            )
          }
        }

        setReports(reportsWithMeta)
        setCategories(categoriesRes.data || [])
        setTags(availableTags)
      }

      setLoading(false)
    }

    loadReports()

    return () => {
      active = false
    }
  }, [navigate])

  const filteredReports = reports
    .filter((report) => {
      const search = searchTerm.trim().toLowerCase()

      const matchesSearch =
        !search ||
        report.item_name.toLowerCase().includes(search) ||
        (report.description || '').toLowerCase().includes(search) ||
        (report.location || '').toLowerCase().includes(search)

      const matchesType =
        filterType === 'All' || report.report_type === filterType

      const matchesCategory =
        filterCategory === 'All' ||
        String(report.category_id) === String(filterCategory)

      const matchesTag =
        filterTag === 'All' ||
        report.tags.some((t) => String(t.id) === String(filterTag))

      return matchesSearch && matchesType && matchesCategory && matchesTag
    })
    .sort((a, b) => {
      const timeA = new Date(a.created_at).getTime()
      const timeB = new Date(b.created_at).getTime()
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB
    })

  const hasActiveFilters =
  searchTerm.trim() !== '' ||
  filterType !== 'All' ||
  filterCategory !== 'All' ||
  filterTag !== 'All' ||
  sortOrder !== 'newest'

  const clearFilters = () => {
    setSearchTerm('')
    setFilterType('All')
    setFilterCategory('All')
    setFilterTag('All')
    setSortOrder('newest')
  }

  return (
    <AppLayout
      eyebrow="Approved Registry"
      title="Browse Lost & Found Items"
      subtitle="Search verified campus reports and submit an ownership claim for found items that belong to you."
      actions={
        <Link
          to="/submit-report"
          className="bg-cf-lime text-cf-bg font-semibold text-sm px-4 py-2 rounded-lg hover:bg-cf-lime-hover transition-colors"
        >
          + Submit Report
        </Link>
      }
    >
      {/* FILTER PANEL */}
      <div className="bg-cf-surface border border-cf-border rounded-2xl p-4 sm:p-5 mb-6 space-y-4">
        <div className="relative">
          <SearchIcon className="w-4 h-4 text-cf-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by item name, description, or campus location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-cf-bg border border-cf-border rounded-lg pl-10 pr-4 py-2.5 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1.5">
              Report Type
            </label>
            <div className="grid grid-cols-3 gap-1 bg-cf-bg border border-cf-border rounded-lg p-1">
              {['All', 'Lost', 'Found'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    filterType === type
                      ? 'bg-cf-lime text-cf-bg'
                      : 'text-cf-secondary hover:text-cf-ink'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1.5">
              Category
            </label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full bg-cf-bg border border-cf-border rounded-lg px-3 py-2 text-sm text-cf-ink focus:outline-none focus:border-cf-lime"
            >
              <option value="All">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {tags.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1.5">
                Tag
              </label>
              <select
                value={filterTag}
                onChange={(e) => setFilterTag(e.target.value)}
                className="w-full bg-cf-bg border border-cf-border rounded-lg px-3 py-2 text-sm text-cf-ink focus:outline-none focus:border-cf-lime"
              >
                <option value="All">All tags</option>
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    #{tag.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-cf-muted mb-1.5">
              Sort Order
            </label>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full bg-cf-bg border border-cf-border rounded-lg px-3 py-2 text-sm text-cf-ink focus:outline-none focus:border-cf-lime"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>

          <div
            className={`flex items-center justify-between sm:justify-end gap-3 h-[38px] ${
              tags.length === 0 ? 'lg:col-span-2' : ''
            }`}
          >
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-cf-lime hover:underline"
              >
                Clear filters
              </button>
            )}

            <span className="text-xs text-cf-secondary bg-cf-bg border border-cf-border px-3 py-1.5 rounded-lg">
              {filteredReports.length}{' '}
              {filteredReports.length === 1 ? 'item' : 'items'}
            </span>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-4 text-sm mb-6">
          {errorMessage}
        </div>
      )}

      {loading ? (
  <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center flex flex-col items-center gap-4">

    {/* Loading Spinner */}
    <div className="w-10 h-10 border-4 border-cf-border border-t-cf-lime rounded-full animate-spin"></div>

    {/* Loading Message */}
    <div>
      <p className="text-sm font-semibold text-cf-ink">
        Loading CampusFind Reports
      </p>

      <p className="text-xs text-cf-secondary mt-1">
        Please wait while we retrieve the approved lost and found items.
      </p>
    </div>

  </div>
) : filteredReports.length === 0 ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center">
  <div className="text-4xl mb-4">🔍</div>

  <h3 className="text-lg font-bold text-cf-ink mb-2">
    No Reports Found
  </h3>

  <p className="text-sm text-cf-secondary max-w-md mx-auto mb-6">
    We couldn't find any reports matching your search or selected filters.
    Try changing your search or resetting the filters.
  </p>

  <button
    type="button"
    onClick={resetFilters}
    className="px-5 py-2.5 rounded-xl bg-cf-lime text-cf-ink text-sm font-semibold hover:opacity-90 transition"
  >
    Reset Filters
  </button>
</div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredReports.map((report) => (
            <article
              key={report.id}
              className="bg-cf-card border border-cf-border rounded-xl overflow-hidden hover:border-cf-border-strong transition-colors flex flex-col"
            >
              {/* Item picture, or the original visual header when there is none */}
              {report.image_path && imageUrls[report.image_path] ? (
                <button
                  type="button"
                  onClick={() => setViewImage(imageUrls[report.image_path])}
                  aria-label={`Enlarge picture of ${report.item_name}`}
                  className="group relative block h-44 w-full overflow-hidden border-b border-cf-border/70 bg-cf-bg cursor-zoom-in"
                >
                  <img
  src={imageUrls[report.image_path]}
  alt={report.item_name}
  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
/>
                  <span className="absolute left-3 top-3 px-2.5 py-1 rounded-md bg-cf-bg/85 border border-cf-border text-[10px] font-semibold tracking-wider uppercase text-cf-secondary">
                    {report.report_type === 'Lost'
                      ? 'Looking For'
                      : 'Found Item'}
                  </span>
                </button>
              ) : (
                <div
                  className="h-24 px-5 flex items-center justify-between border-b border-cf-border/70"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 35%, rgba(245, 184, 46, 0.28), rgba(11, 42, 107, 0.96) 72%)',
                  }}
                >
                  <span className="px-2.5 py-1 rounded-md bg-cf-bg/85 border border-cf-border text-[10px] font-semibold tracking-wider uppercase text-cf-secondary">
                    {report.report_type === 'Lost'
                      ? 'Looking For'
                      : 'Found Item'}
                  </span>

                  <div className="w-9 h-9 rounded-lg bg-cf-bg/80 border border-cf-lime/30 text-cf-lime flex items-center justify-center">
                    <DiamondBadgeIcon className="w-4 h-4" />
                  </div>
                </div>
              )}

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2.5 mb-2">
                  <h2 className="text-base font-semibold text-cf-ink leading-snug">
                    {report.item_name}
                  </h2>
                  <StatusBadge label={report.report_type} className="shrink-0" />
                </div>

                {(report.categoryName || report.tags.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                    {report.categoryName && (
                      <span className="text-[11px] font-medium text-cf-lime">
                        {report.categoryName}
                      </span>
                    )}
                    {report.tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-cf-surface border border-cf-border text-cf-secondary"
                      >
                        #{tag.name}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-sm text-cf-secondary leading-relaxed mb-4">
                  {report.description}
                </p>

                <div className="space-y-1.5 text-xs text-cf-muted mb-5">
                  <p className="flex items-center gap-1.5 text-cf-secondary">
                    <MapPinIcon className="w-3.5 h-3.5 text-cf-muted shrink-0" />
                    <span>{report.location}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5 text-cf-muted shrink-0" />
                    <span>
                      Date {report.report_type === 'Lost' ? 'lost' : 'found'}:{' '}
                      {new Date(report.event_date).toLocaleDateString()}
                    </span>
                  </p>
                  <p className="pl-5 text-[11px]">
                    Posted {new Date(report.created_at).toLocaleDateString()}
                  </p>
                </div>

                {/* CONTACT INFORMATION */}
                {report.contact_number && (
                  <div className="mb-5 bg-cf-bg border border-cf-border rounded-lg px-3.5 py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-cf-muted mb-1">
                      {report.report_type === 'Lost'
                        ? 'Found this item? Contact the owner'
                        : 'Contact the finder'}
                    </p>
                    <a
                      href={`tel:${report.contact_number}`}
                      className="text-sm font-semibold text-cf-lime hover:underline"
                    >
                      {report.contact_number}
                    </a>
                  </div>
                )}

                <div className="mt-auto pt-4 border-t border-cf-border/70">
                  {report.report_type === 'Found' ? (
                    report.claimStatus ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-cf-secondary">
                          Your Claim
                        </span>
                        <div className="flex items-center gap-2">
                          <StatusBadge label={report.claimStatus} />
                          <Link
                            to="/my-claims"
                            className="text-xs font-medium text-cf-lime hover:underline"
                          >
                            View
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <Link
                        to={`/claim-item/${report.id}`}
                        className="w-full inline-flex items-center justify-center bg-cf-lime text-cf-bg px-4 py-2 rounded-lg text-xs font-semibold hover:bg-cf-lime-hover transition-colors"
                      >
                        Claim This Item
                      </Link>
                    )
                  ) : (
                    <p className="text-xs text-cf-muted">
                      Seen this item? Please notify campus personnel.
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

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
  className="block max-h-[85vh] w-full object-contain mx-auto rounded-xl border border-cf-border"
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

export default BrowseReports