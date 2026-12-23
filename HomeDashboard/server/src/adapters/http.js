import http from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import { lookup } from 'node:dns/promises'

export function origin(value) {
  const url = new URL(value)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !isIP(url.hostname) ||
    ![url.origin, url.origin + '/'].includes(value)
  )
    throw Error('Ange ett exakt HTTP(S)-ursprung med IP och port.')
  return url.origin
}
export function fault(reason, retry = 0) {
  return Object.assign(new Error(reason), { reason, retry })
}
export function retryAfter(value, now = Date.now()) {
  const seconds = Number(value)
  return Number.isFinite(seconds)
    ? Math.max(0, seconds * 1000)
    : Math.max(0, (Date.parse(value) || 0) - now)
}
// Only fixed adapters call this function. Internal origins are literal addresses.
// Pin an external connection to a public IPv4 answer from the same lookup.
async function publicAddress(host, opts, cb) {
  try {
    const { address } = await lookup(host, { family: 4 })
    if (
      /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|19[28]\.0|198\.1[89]|2[2-5]\d)\./.test(
        address,
      )
    )
      throw fault('unreachable')
    cb(null, address, 4)
  } catch {
    cb(fault('unreachable'))
  }
}
export function request(url, { signal, timeout = 3000, max = 16384, token } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const abort = AbortSignal.timeout(timeout)
    const client = target.protocol === 'https:' ? https : http
    const req = client.get(
      target,
      {
        signal: signal ? AbortSignal.any([signal, abort]) : abort,
        agent: false,
        family: 4,
        lookup: publicAddress,
        headers: { Accept: 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      },
      (res) => {
        const code = res.statusCode
        if (code !== 200) {
          reject(
            fault(
              [401, 403].includes(code) ? 'refused' : code === 429 ? 'limited' : 'invalid',
              retryAfter(res.headers['retry-after']),
            ),
          )
          res.destroy()
          return
        }
        const chunks = []
        let size = 0
        res.on('data', (chunk) => {
          size += chunk.length
          if (size > max) {
            reject(fault('invalid'))
            res.destroy()
          } else chunks.push(chunk)
        })
        res.on('error', () => reject(fault(abort.aborted ? 'timeout' : 'unreachable')))
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString()))
          } catch {
            reject(fault('invalid'))
          }
        })
      },
    )
    req.on('error', () => reject(fault(abort.aborted ? 'timeout' : 'unreachable')))
  })
}
export function healthAdapters(env) {
  return [
    ['cash', 'HusKassan', env.HUSKASSAN_INTERNAL_ORIGIN],
    ['gym', 'HusGym', env.HUSGYM_INTERNAL_ORIGIN],
  ]
    .filter(([, , url]) => url)
    .map(([id, name, url]) => {
      const endpoint = origin(url) + '/api/health'
      return {
        id,
        name,
        async fetch(signal) {
          const body = await request(endpoint, { signal })
          if (body?.ok !== true || Object.keys(body).length !== 1) throw fault('invalid')
        },
      }
    })
}
