import { useEffect, useState } from 'react'
import { statuses } from './api'

const dates = {
  appliedAt: 'Applied on', deadline: 'Deadline',
  assessmentDate: 'Assessment date', interviewDate: 'Interview date'
}

export default function ApplicationForm({ job, save, close, busy }) {
  const [error, setError] = useState('')
  const title = job._id ? 'Edit application' : 'Add application'

  useEffect(() => {
    document.querySelector('#application-form').showModal()
  }, [])

  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (!fields.company.trim() || !fields.position.trim()) {
      return setError('Company and position are required.')
    }
    if (fields.applicationLink && !/^https?:\/\//i.test(fields.applicationLink)) {
      return setError('Use a link beginning with http:// or https://.')
    }
    for (const name of Object.keys(dates)) {
      // Preserve an existing timestamp if only another field changed.
      if (fields[name] === job[name]?.slice(0, 10)) fields[name] = job[name]
      if (!fields[name]) fields[name] = null
    }
    setError('')
    try {
      await save(fields)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <dialog id="application-form" aria-labelledby="form-title"
      onCancel={event => busy ? event.preventDefault() : close()}>
      <h2 id="form-title">{title}</h2>
      <form onSubmit={submit}>
        <div className="fields">
          <label>Company *
            <input name="company" defaultValue={job.company} required />
          </label>
          <label>Position *
            <input name="position" defaultValue={job.position} required />
          </label>
          <label className="wide">Status
            <select name="status" defaultValue={job.status || 'Applied'}>
              {statuses.map(status => <option key={status}>{status}</option>)}
            </select>
          </label>
          {Object.entries(dates).map(([name, label]) => (
            <label key={name}>{label}
              <input type="date" name={name} defaultValue={job[name]?.slice(0, 10)} />
            </label>
          ))}
          <label className="wide">Application link
            <input name="applicationLink" type="url" placeholder="https://" defaultValue={job.applicationLink} />
          </label>
          <label className="wide">Notes
            <textarea name="notes" rows="3" defaultValue={job.notes} />
          </label>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <div className="actions">
          <button type="button" onClick={close} disabled={busy}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save application'}</button>
        </div>
      </form>
    </dialog>
  )
}
