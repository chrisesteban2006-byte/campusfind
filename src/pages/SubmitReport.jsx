import { useState, useEffect, useRef, useCallback } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import AppLayout from '../components/AppLayout'

// Edit this list to match the real places in your school
const CAMPUS_LOCATIONS = [
  'Main Gate',
  'Administration Building',
  'Library',
  'Canteen / Cafeteria',
  'Gymnasium',
  'Covered Court',
  'Quadrangle / Oval',
  'ICT Room',
  'Computer Laboratory',
  'Science Laboratory',
  'Classroom Building',
  'Hallway / Corridor',
  'Registrar\'s Office',
  'Guidance Office',
  'Clinic',
  'Comfort Room',
  'Parking Area',
  'Chapel',
]

const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5 MB

// Philippine mobile number: 09XXXXXXXXX or +639XXXXXXXXX
const PHONE_REGEX = /^(09\d{9}|\+639\d{9})$/

// DOrSU main campus, Guang-Guang, Dahican, City of Mati
const DORSU_MAP_CENTER = [6.9316447, 126.2546693]

// Full-screen map picker. Click the map to position the marker, then confirm.
function LocationMapPicker({ onSelect, value }) {
  const mapElementRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const selectedPointRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [mapMessage, setMapMessage] = useState('Drag the map and click the exact location.')
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    if (!isOpen || !mapElementRef.current || mapRef.current) return

    const map = L.map(mapElementRef.current).setView(DORSU_MAP_CENTER, 16)
    mapRef.current = map
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map)

    const placeMarker = (lat, lng) => {
      selectedPointRef.current = { lat, lng }
      if (markerRef.current) markerRef.current.setLatLng([lat, lng])
      else markerRef.current = L.marker([lat, lng]).addTo(map)
      setMapMessage(`Selected coordinates: ${lat.toFixed(6)}, ${lng.toFixed(6)}`)
    }

    map.on('click', (event) => placeMarker(event.latlng.lat, event.latlng.lng))
    const timer = window.setTimeout(() => map.invalidateSize(), 100)

    return () => {
      window.clearTimeout(timer)
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  const locateUser = () => {
    if (!navigator.geolocation) {
      setMapMessage('Location detection is not supported by this browser. You can move the map and click a location instead.')
      return
    }
    setLocating(true)
    setMapMessage('Detecting your location...')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude, longitude } = coords
        if (mapRef.current) {
          mapRef.current.setView([latitude, longitude], 18)
          selectedPointRef.current = { lat: latitude, lng: longitude }
          if (markerRef.current) markerRef.current.setLatLng([latitude, longitude])
          else markerRef.current = L.marker([latitude, longitude]).addTo(mapRef.current)
          setMapMessage(`Current location selected: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}. Adjust the marker if needed.`)
        }
        setLocating(false)
      },
      (error) => {
        setMapMessage(error.code === 1
          ? 'Location permission was denied. Drag the map and click to select a location.'
          : 'Could not detect your location. Drag the map and click to select a location.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  }

  const confirmLocation = () => {
    const point = selectedPointRef.current
    if (!point) {
      setMapMessage('Click the map to place the marker, or use your current location, before confirming.')
      return
    }
    onSelect(`Map location: ${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`)
    setIsOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          selectedPointRef.current = null
          setMapMessage('Drag the map and click the exact location.')
          setIsOpen(true)
        }}
        className="w-full text-left bg-cf-bg border border-cf-border rounded-lg px-4 py-2.5 text-sm text-cf-ink hover:border-cf-lime focus:outline-none focus:border-cf-lime"
        aria-label="Open full-screen map to select the lost or found location"
      >
        {value || 'Click to choose an exact location on the map'}
      </button>
      {isOpen && (
        <div className="fixed inset-0 z-[10000] bg-cf-bg flex flex-col" role="dialog" aria-modal="true" aria-label="Select a location on the map">
          <div className="flex items-center justify-between gap-4 p-4 sm:p-5 bg-cf-surface border-b border-cf-border">
            <div>
              <h2 className="text-lg font-semibold text-cf-ink">Select the exact location</h2>
              <p className="text-sm text-cf-secondary">Drag to move around, then click the map to place the marker.</p>
            </div>
            <button type="button" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg border border-cf-border text-cf-ink hover:border-cf-border-strong">Close</button>
          </div>
          <div className="relative flex-1 min-h-0">
            <div ref={mapElementRef} className="absolute inset-0" aria-label="Interactive location map" />
          </div>
          <div className="p-4 sm:p-5 bg-cf-surface border-t border-cf-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-cf-secondary" aria-live="polite">{mapMessage}</p>
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={locateUser} disabled={locating} className="px-4 py-2 rounded-lg border border-cf-border text-cf-ink hover:border-cf-lime disabled:opacity-50">{locating ? 'Locating...' : 'Use my current location'}</button>
              <button type="button" onClick={confirmLocation} className="px-4 py-2 rounded-lg bg-cf-lime text-cf-bg font-semibold hover:bg-cf-lime-hover">Use this location</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
function SubmitReport() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const queryType = searchParams.get('type')
  const reportType = queryType === 'Found' ? 'Found' : 'Lost'

  // A picture is required for Found items. For Lost items it is optional.
  // To require it for Lost items too, change this line to: const photoRequired = true
  const photoRequired = reportType === 'Found'

  // A contact number is required for Lost items. For Found items it is optional.
  const contactRequired = reportType === 'Lost'

  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState(null)
  const [categories, setCategories] = useState([])
  const [tags, setTags] = useState([])
  const [selectedTagIds, setSelectedTagIds] = useState([])
  const [categoryId, setCategoryId] = useState('')
  const [itemName, setItemName] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [isOtherLocation, setIsOtherLocation] = useState(false)
  const [eventDate, setEventDate] = useState('')
  const [contactNumber, setContactNumber] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [fileInputKey, setFileInputKey] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const handleMapLocationSelect = useCallback((value) => {
    setLocation(value)
    setIsOtherLocation(true)
  }, [])

  // Today's date in the user's own timezone, in YYYY-MM-DD format
  const today = new Date().toLocaleDateString('en-CA')

  // If the location came from the map, read its coordinates for the "View on map" link
  const mapCoordsMatch = location.match(
    /^Map location: (-?\d+\.\d+), (-?\d+\.\d+)$/
  )

  useEffect(() => {
    let active = true

    const checkUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        navigate('/login', { replace: true })
        return
      }

      if (!active) return
      setUser(user)

      const [categoryRes, tagsRes] = await Promise.all([
        supabase.from('categories').select('id, name').order('name'),
        supabase.from('tags').select('id, name').order('name'),
      ])

      if (!active) return

      if (categoryRes.error) {
        console.error('Error loading categories:', categoryRes.error.message)
      } else {
        setCategories(categoryRes.data || [])
      }

      if (!tagsRes.error && tagsRes.data) {
        setTags(tagsRes.data)
      }

      setLoading(false)
    }

    checkUser()

    return () => {
      active = false
    }
  }, [navigate])

  // Free the temporary preview link when the picture changes or the page closes
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleLocationChange = (value) => {
    if (value === 'Other') {
      setIsOtherLocation(true)
      setLocation('')
    } else {
      setIsOtherLocation(false)
      setLocation(value)
    }
  }

  const handleImageChange = (e) => {
    const file = e.target.files?.[0]

    setErrorMessage('')
    setImageFile(null)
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

    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const handleSubmit = async (e) => {
  e.preventDefault()

  if (submitting) return

  setErrorMessage('')
  setSuccessMessage('')

    if (
      !itemName.trim() ||
      !categoryId ||
      !description.trim() ||
      !location.trim() ||
      !eventDate
    ) {
      setErrorMessage('Please complete all required fields.')
      return
    }

    if (itemName.trim().length < 2) {
      setErrorMessage('Item name must be at least 2 characters.')
      return
    }
    if (itemName.trim().length > 100) {
  setErrorMessage('Item name cannot exceed 100 characters.')
  return
}

    if (description.trim().length < 5) {
      setErrorMessage('Description must be at least 5 characters.')
      return
    }
    if (description.trim().length > 1000) {
  setErrorMessage('Description cannot exceed 1,000 characters.')
  return
}

    if (location.trim().length < 2) {
      setErrorMessage('Location must be at least 2 characters.')
      return
    }

    if (eventDate > today) {
      setErrorMessage('The date cannot be in the future.')
      return
    }

    // Remove spaces and dashes so 0917 123 4567 and 0917-123-4567 both work
    const cleanedContact = contactNumber.replace(/[\s-]/g, '')

    if (contactRequired && !cleanedContact) {
      setErrorMessage(
        'Please provide your contact number so anyone who finds the item can reach you.'
      )
      return
    }

    if (cleanedContact && !PHONE_REGEX.test(cleanedContact)) {
      setErrorMessage(
        'Enter a valid Philippine mobile number, like 09171234567 or +639171234567.'
      )
      return
    }

    if (photoRequired && !imageFile) {
      setErrorMessage('Please upload a picture of the item.')
      return
    }

    setSubmitting(true)

    // 1. Upload the picture (if any) into this user's own folder
    let imagePath = null

    if (imageFile) {
      const extension = ALLOWED_IMAGE_TYPES[imageFile.type]
      imagePath = `${user.id}/${crypto.randomUUID()}.${extension}`

      const { error: uploadError } = await supabase.storage
        .from('report-images')
        .upload(imagePath, imageFile, {
          contentType: imageFile.type,
          upsert: false,
        })

      if (uploadError) {
        setErrorMessage(`Picture upload failed: ${uploadError.message}`)
        setSubmitting(false)
        return
      }
    }

    // 2. Save the report together with the picture's location and contact number
    const payload = {
      user_id: user.id,
      category_id: Number(categoryId),
      report_type: reportType,
      item_name: itemName.trim(),
      description: description.trim(),
      location: location.trim(),
      event_date: eventDate,
      image_path: imagePath,
      contact_number: cleanedContact || null,
      status: 'Pending',
    }

    let insertError

    if (selectedTagIds.length > 0) {
      const { data: inserted, error } = await supabase
        .from('reports')
        .insert(payload)
        .select('id')
        .maybeSingle()

      insertError = error

      if (!error && inserted?.id) {
        const tagRows = selectedTagIds.map((tagId) => ({
          report_id: inserted.id,
          tag_id: tagId,
        }))
        const { error: tagInsertError } = await supabase
          .from('report_tags')
          .insert(tagRows)

        if (tagInsertError) {
          console.warn('Could not save report tags:', tagInsertError.message)
        }
      }
    } else {
      const { error } = await supabase.from('reports').insert(payload)
      insertError = error
    }

    if (insertError) {
      // The report was not saved, so remove the picture that was just uploaded
      if (imagePath) {
        await supabase.storage.from('report-images').remove([imagePath])
      }
      setErrorMessage(insertError.message)
    } else {
      setSuccessMessage(
        'Report submitted successfully! It will appear in Browse Items after school personnel approve it.'
      )
      setSearchParams({}, { replace: true })
      setItemName('')
      setCategoryId('')
      setSelectedTagIds([])
      setDescription('')
      setLocation('')
      setIsOtherLocation(false)
      setEventDate('')
      setContactNumber('')
      setImageFile(null)
      setPreviewUrl('')
      setFileInputKey((key) => key + 1)
    }

    setSubmitting(false)
  }

  const toggleTag = (tagId) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId]
    )
  }

  const inputClass =
    'w-full bg-cf-bg border border-cf-border rounded-lg px-4 py-2.5 text-sm text-cf-ink placeholder:text-cf-muted focus:outline-none focus:border-cf-lime'
  const labelClass =
    'block text-xs font-semibold uppercase tracking-wider text-cf-secondary mb-2'

  return (
    <AppLayout
      eyebrow="New Submission"
      title="Report a Lost or Found Item"
      subtitle="Provide accurate details below. School personnel will review your submission before publishing it to the campus registry."
      actions={
        <Link
          to="/my-reports"
          className="bg-cf-surface text-cf-ink border border-cf-border text-sm font-medium px-4 py-2 rounded-lg hover:border-cf-border-strong transition-colors"
        >
          View My Reports
        </Link>
      }
    >
      {loading ? (
        <div className="bg-cf-surface border border-cf-border rounded-2xl p-12 text-center text-sm text-cf-secondary">
          Preparing submission form...
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-cf-card border border-cf-border rounded-2xl p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-cf-border/80">
              <p className="text-xs text-cf-secondary">
                Submitting as{' '}
                <span className="font-semibold text-cf-ink">{user.email}</span>
              </p>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cf-lime bg-cf-lime/10 border border-cf-lime/25 px-2.5 py-1 rounded-md">
                {reportType} Report
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* REPORT TYPE */}
              <div>
                <label className={labelClass}>Report Type</label>
                <div className="grid grid-cols-2 gap-3">
                  {['Lost', 'Found'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSearchParams({ type }, { replace: true })}
                      className={`py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
                        reportType === type
                          ? 'bg-cf-lime text-cf-bg border-cf-lime'
                          : 'bg-cf-bg text-cf-secondary border-cf-border hover:text-cf-ink hover:border-cf-border-strong'
                      }`}
                    >
                      {type} Item
                    </button>
                  ))}
                </div>
              </div>

              {/* ITEM NAME & CATEGORY */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Item Name</label>
                  <input
                    type="text"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="e.g. Black leather wallet"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select a category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* DESCRIPTION */}
              <div>
                <label className={labelClass}>Detailed Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include color, brand, size, distinguishing marks, or contents that help verify the item..."
                  rows="4"
                  maxLength={1000}
                  className={inputClass}
                />
              </div>

              {/* LOCATION & DATE */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>
                    Where was it {reportType === 'Lost' ? 'lost' : 'found'}?
                  </label>
                  <LocationMapPicker
                    value={location}
                    onSelect={handleMapLocationSelect}
                  />
                  <select
                    value={isOtherLocation ? 'Other' : location}
                    onChange={(e) => handleLocationChange(e.target.value)}
                    className={`${inputClass} mt-2`}
                    aria-label="Or choose a campus location"
                  >
                    <option value="">Or choose a campus location</option>
                    {CAMPUS_LOCATIONS.map((place) => (
                      <option key={place} value={place}>
                        {place}
                      </option>
                    ))}
                    <option value="Other">Other (type manually)</option>
                  </select>
                  {isOtherLocation && location === '' && (
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Type the location"
                      className={`${inputClass} mt-2`}
                    />
                  )}

                  {/* SELECTED LOCATION DISPLAY */}
                  {location.trim() && (
                    <div className="mt-2 bg-cf-bg border border-cf-border rounded-lg px-3 py-2 text-xs text-cf-secondary">
                      <span className="font-semibold text-cf-ink">
                        Selected location:
                      </span>{' '}
                      {location}
                      {mapCoordsMatch && (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${mapCoordsMatch[1]}&mlon=${mapCoordsMatch[2]}#map=18/${mapCoordsMatch[1]}/${mapCoordsMatch[2]}`}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 text-cf-lime hover:underline"
                        >
                          View on map
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelClass}>
                    Date {reportType === 'Lost' ? 'lost' : 'found'}
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    max={today}
                    onChange={(e) => setEventDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* CONTACT NUMBER */}
              <div>
                <label className={labelClass}>
                  Contact Number {contactRequired ? '(Required)' : '(Optional)'}
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="e.g. 09171234567"
                  maxLength={100}
                  className={inputClass}
                />
                <p className="text-[11px] text-cf-muted mt-1.5">
                  {reportType === 'Lost'
                    ? 'Anyone who finds your item can use this number to contact you. '
                    : 'The owner of the item can use this number to contact you. '}
                  It is shown to logged-in students once school personnel
                  approve your report.
                </p>
              </div>

              {/* ITEM PICTURE */}
              <div>
                <label className={labelClass}>
                  Item Picture {photoRequired ? '(Required)' : '(Optional)'}
                </label>
                <input
                  key={fileInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="w-full bg-cf-bg border border-cf-border rounded-lg p-2.5 text-sm text-cf-secondary file:mr-3 file:rounded-md file:border-0 file:bg-cf-lime file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-cf-bg hover:file:bg-cf-lime-hover focus:outline-none focus:border-cf-lime"
                />
                <p className="text-[11px] text-cf-muted mt-1.5">
                  {reportType === 'Found'
                    ? 'Upload a clear photo of the item you found so its owner can recognize it. '
                    : 'Upload a photo of the item you lost, or a similar one, so others can recognize it. '}
                  JPG, PNG, or WEBP, up to 5 MB.
                </p>

                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Selected item preview"
                    className="mt-3 h-40 w-auto max-w-full rounded-lg border border-cf-border object-cover"
                  />
                )}
              </div>

              {/* TAGS (M:N OPTIONAL) */}
              {tags.length > 0 && (
                <div>
                  <label className={labelClass}>Tags (Optional)</label>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => {
                      const active = selectedTagIds.includes(tag.id)
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => toggleTag(tag.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-cf-lime/15 text-cf-lime border-cf-lime/40'
                              : 'bg-cf-bg text-cf-secondary border-cf-border hover:text-cf-ink hover:border-cf-border-strong'
                          }`}
                        >
                          #{tag.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {errorMessage && (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-3.5 text-sm">
                  {errorMessage}
                </div>
              )}

              {successMessage && (
                <div className="bg-cf-lime/10 border border-cf-lime/30 text-cf-lime rounded-xl p-3.5 text-sm">
                  {successMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-cf-lime text-cf-bg py-3 rounded-lg text-sm font-semibold hover:bg-cf-lime-hover transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting Report...' : 'Submit Official Report'}
              </button>
            </form>
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-cf-surface border border-cf-border rounded-2xl p-5 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-cf-lime">
                Submission Guidelines
              </p>
              <h2 className="text-base font-semibold text-cf-ink">
                Ensuring Fast Verification
              </h2>
              <ul className="space-y-2.5 text-xs text-cf-secondary leading-relaxed">
                <li>
                  • Use a clear, specific item title (brand + primary color).
                </li>
                <li>
                  • Note the exact building, room, or area where the item was
                  last seen.
                </li>
                <li>
                  • For found items, avoid posting private serial numbers
                  publicly so claimants can prove ownership.
                </li>
              </ul>
            </div>
          </aside>
        </div>
      )}
    </AppLayout>
  )
}

export default SubmitReport