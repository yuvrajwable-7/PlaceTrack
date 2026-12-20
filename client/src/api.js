export const statuses = ['Applied', 'Assessment', 'Interview', 'Selected', 'Rejected']

export async function request(path, method = 'GET', body, token) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token

  let response
  try {
    response = await fetch('/api/' + path, {
      method, headers, body: JSON.stringify(body)
    })
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'Server unavailable. Please try again.')
    error.status = response.status
    throw error
  }
  return data
}
