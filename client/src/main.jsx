import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Auth from './Auth'
import Dashboard from './Dashboard'
import './styles.css'

function App() {
  // Keep the session in memory. Refreshing the page signs the user out.
  const [session, setSession] = useState(null)
  const [notice, setNotice] = useState('')

  function logout(expired = false) {
    setSession(null)
    setNotice(expired ? 'Your session expired. Please log in again.' : '')
  }

  useEffect(() => {
    if (!session) return
    // The server verifies the token. Its expiry also tells us when to close an idle screen.
    const payload = session.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const expires = JSON.parse(atob(payload)).exp * 1000
    const timer = setTimeout(() => logout(true), expires - Date.now())
    return () => clearTimeout(timer)
  }, [session])

  if (session) return <Dashboard session={session} logout={logout} />
  return <Auth onLogin={setSession} notice={notice} />
}

createRoot(document.getElementById('root')).render(<App />)
