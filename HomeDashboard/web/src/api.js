export async function api(path, method = 'GET', body, headers = {}) {
  const res = await fetch('/api/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: JSON.stringify(body),
    keepalive: !!body && path === 'settings',
    signal: AbortSignal.timeout(10000),
  })
  if (res.status === 304) return null
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status, current: data.current })
  return data
}
export function uid() {
  // crypto.randomUUID isn't available over plain LAN HTTP.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
