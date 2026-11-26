
import { useState } from 'react'

function cleanDescription(text = '') {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export default function Jobs() {
  const [keyword, setKeyword] = useState('')
  const [location, setLocation] = useState('')
  const [remoteOnly, setRemoteOnly] = useState(false)
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function searchJobs(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setJobs([])

    try {
      const response = await fetch('http://localhost:3001/api/jobs/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword,
          location,
          remote_only: remoteOnly,
          limit: 20,
        }),
      })

      if (!response.ok) throw new Error('Search failed')

      const result = await response.json()
      let data = result

      if (result?.content?.[0]?.text) {
        data = result.content[0].text
        try {
          data = JSON.parse(data)
        } catch {}
      }

      const listings = Array.isArray(data)
        ? data
        : data?.jobs || data?.results || data?.data || []

      setJobs(Array.isArray(listings) ? listings : [])
    } catch (err) {
      console.error(err)
      setError('Could not fetch jobs. Make sure the backend is running.')
    } finally {
      setLoading(false)
    }
  }

  const styles = {
    page: { padding: '32px', color: 'var(--text, #e8e6e3)', fontFamily: 'inherit' },
    heading: { fontSize: '28px', marginBottom: '8px' },
    muted: { opacity: 0.65, marginBottom: '24px' },
    form: { display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' },
    input: {
      padding: '12px',
      borderRadius: '10px',
      border: '1px solid #444',
      background: '#171717',
      color: 'inherit',
      minWidth: '180px',
      flex: '1',
    },
    button: {
      padding: '12px 20px',
      borderRadius: '10px',
      border: 'none',
      background: '#d5b48c',
      color: '#171717',
      cursor: 'pointer',
      fontWeight: 600,
    },
    card: {
      padding: '18px',
      border: '1px solid #333',
      borderRadius: '14px',
      marginBottom: '12px',
      background: 'rgba(255,255,255,0.03)',
    },
  }

  return (
    <div style={styles.page}>
      <h1 style={styles.heading}>Job Discovery</h1>
      <p style={styles.muted}>
        Discover opportunities across multiple job platforms.
      </p>

      <form onSubmit={searchJobs} style={styles.form}>
        <input
          style={styles.input}
          placeholder="Job title or keyword"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />

        <input
          style={styles.input}
          placeholder="Location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />

        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={remoteOnly}
            onChange={(e) => setRemoteOnly(e.target.checked)}
          />
          Remote only
        </label>

        <button type="submit" style={styles.button} disabled={loading}>
          {loading ? 'Searching...' : 'Search jobs'}
        </button>
      </form>

      {error && <p style={{ color: '#ff7777' }}>{error}</p>}

      {!loading && jobs.length === 0 && !error && (
        <p style={styles.muted}>Search to discover available jobs.</p>
      )}

      {loading && <p style={styles.muted}>Finding opportunities...</p>}

      {jobs.map((job, index) => {
        const description = cleanDescription(
          job.description || job.summary || ''
        )

        const link =
          job.url || job.link || job.job_url || job.application_url

        return (
          <div style={styles.card} key={job.id || job.job_id || index}>
            <h3 style={{ marginTop: 0 }}>
              {job.title || job.job_title || 'Untitled job'}
            </h3>

            <p style={styles.muted}>
              {job.company || job.company_name || 'Company'} ·{' '}
              {job.location || 'Location not specified'}
            </p>

            {description && (
              <p style={{ lineHeight: 1.6 }}>
                {description.length > 350
                  ? description.slice(0, 350) + '...'
                  : description}
              </p>
            )}

            {link && (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#d5b48c' }}
              >
                View job →
              </a>
            )}
          </div>
        )
      })}
    </div>
  )
}
