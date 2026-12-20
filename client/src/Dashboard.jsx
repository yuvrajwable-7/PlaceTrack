import { useEffect, useState } from 'react'
import { request, statuses } from './api'
import Brand from './Brand'
import ApplicationForm from './ApplicationForm'

function Statistics({ stats }) {
  const labels = ['Total', ...statuses]
  return (
    <section className="stats" aria-label="Application statistics">
      {labels.map(label => (
        <div key={label} className={label}>
          <span>{label}</span>
          <strong>{stats?.[label.toLowerCase()] ?? '—'}</strong>
        </div>
      ))}
      <div className="upcoming">
        <span>Due in 7 days</span>
        <strong>{stats?.upcomingDeadlines ?? '—'}</strong>
      </div>
    </section>
  )
}

function displayDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  })
}

export default function Dashboard({ session, logout }) {
  const [jobs, setJobs] = useState([])
  const [stats, setStats] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('newest')
  const [editing, setEditing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  async function api(path, method, body) {
    try {
      return await request('applications' + path, method, body, session.token)
    } catch (err) {
      if (err.status === 401) logout(true)
      throw err
    }
  }

  useEffect(() => {
    let active = true
    async function load() {
      const query = new URLSearchParams({ sort })
      if (search.trim()) query.set('search', search.trim())
      if (status) query.set('status', status)
      try {
        const [list, summary] = await Promise.all([api('?' + query), api('/stats')])
        if (active) {
          setJobs(list.applications)
          setStats(summary.stats)
        }
      } catch (err) {
        if (active) setError(err.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    setLoading(true)
    setError('')
    // Wait briefly while typing and ignore responses for older searches.
    const timer = setTimeout(load, search ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [search, sort, status, revision])

  async function save(fields) {
    setBusy(true)
    try {
      if (editing._id) {
        await api('/' + editing._id, 'PUT', fields)
        setMessage('Application updated.')
      } else {
        await api('', 'POST', fields)
        setMessage('Application added.')
      }
      setEditing(null)
      setRevision(value => value + 1)
    } finally {
      setBusy(false)
    }
  }

  async function remove(job) {
    if (!window.confirm('Delete the application for ' + job.position + ' at ' + job.company + '?')) return
    setBusy(true)
    setMessage('')
    try {
      await api('/' + job._id, 'DELETE')
      setMessage('Application deleted.')
      setRevision(value => value + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function openForm(job) {
    setMessage('')
    setEditing(job)
  }

  return (
    <>
      <nav>
        <div className="container">
          <Brand />
          <span className="user">{session.user.name}</span>
          <button onClick={() => logout()} disabled={busy}>Log out</button>
        </div>
      </nav>
      <main className="container dashboard">
        <header>
          <h1>Dashboard</h1>
          <button className="primary" onClick={() => openForm({})} disabled={busy}>
            <span aria-hidden="true">+</span> Add application
          </button>
        </header>
        <Statistics stats={stats} />
        {message && <div role="status" className="success">{message}</div>}
        <section className="list">
          <h2>Applications</h2>
          <div className="filters">
            <input type="search" aria-label="Search company or position" maxLength={100}
              placeholder="Search company or position" value={search} onChange={e => setSearch(e.target.value)} />
            <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {statuses.map(item => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Sort by" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="newest">Newest first</option>
              <option value="deadline">Nearest deadline</option>
            </select>
          </div>
          {error && <div className="error" role="alert">{error} <button className="link"
            onClick={() => setRevision(value => value + 1)}>Retry loading</button></div>}
          {loading ? <p role="status">Loading applications…</p> :
            !error && (jobs.length === 0 ?
              <p>{search || status ? 'No matching applications.' : 'Add your first application to start tracking.'}</p> :
              <table>
                <thead><tr>
                  <th>Company</th><th>Position</th><th>Status</th><th>Applied</th><th>Deadline</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {jobs.map(job => (
                    <tr key={job._id}>
                      <td>{job.applicationLink ?
                        <a href={job.applicationLink} target="_blank" rel="noreferrer">{job.company} ↗</a> :
                        <strong>{job.company}</strong>}</td>
                      <td>{job.position}</td>
                      <td><span className={'badge ' + job.status}>{job.status}</span></td>
                      <td data-label="Applied">{displayDate(job.appliedAt)}</td>
                      <td data-label="Deadline">{displayDate(job.deadline)}</td>
                      <td><div className="actions">
                        <button className="link" disabled={busy} onClick={() => openForm(job)}>Edit</button>
                        <button className="link danger" disabled={busy} onClick={() => remove(job)}>Delete</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>)}
        </section>
      </main>
      {editing && <ApplicationForm job={editing} save={save} busy={busy} close={() => setEditing(null)} />}
    </>
  )
}
