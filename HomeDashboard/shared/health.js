export const minute = 60000,
  day = 86400000
export function transition(previous, ok, at) {
  const continuous = previous && at - previous.at === minute
  const failures = ok ? 0 : 1 + (continuous ? previous.failures : 0)
  return { at, failures, status: ok ? 'online' : failures > 1 ? 'unavailable' : 'degraded' }
}
export function summarize(rows, start, end) {
  const success = rows
    .filter((r) => r.result === 'ok')
    .map((r) => r.ms)
    .sort((a, b) => a - b)
  const mid = Math.floor(success.length / 2)
  const gaps = [],
    incidents = []
  let next = start
  for (const r of rows) {
    if (r.at > next) gaps.push([next, r.at])
    next = r.at + minute
    if (r.result !== 'ok') {
      const last = incidents.at(-1)
      if (last?.end === r.at && last.reason === r.result) last.end = next
      else incidents.push({ start: r.at, end: next, reason: r.result })
    }
  }
  if (next < end) gaps.push([next, end])
  return {
    samples: rows.length,
    percent: rows.length ? (100 * success.length) / rows.length : null,
    median: success.length
      ? Math.round((success[mid] + success[Math.floor((success.length - 1) / 2)]) / 2)
      : null,
    gaps,
    incidents,
  }
}
export const labels = {
  online: 'Tillgänglig',
  degraded: 'Störning',
  unavailable: 'Svarar inte',
  unknown: 'Okänt',
  paused: 'Pausad',
  refused: 'Åtkomst nekad',
  invalid: 'Ogiltigt svar',
  timeout: 'Tidsgräns',
  unreachable: 'Kan inte nås',
  limited: 'För många anrop',
}
