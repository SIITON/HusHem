import { minute } from './health.js'
const zone = 'Europe/Stockholm'
const stamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
export const clock = (t) => stamp.format(t).slice(11, 16)
export function windowOpen(s, now) {
  if (!s?.enabled) return false
  const local = stamp.format(now)
  const hhmm = local.slice(11, 16)
  const day = new Date(local.slice(0, 10) + 'T12:00Z').getUTCDay()
  if (s.allDay) return s.days.includes(day)
  const night = s.start > s.end
  const weekday = night && hhmm < s.end ? (day + 6) % 7 : day
  return (
    s.days.includes(weekday) &&
    (night ? hhmm >= s.start || hhmm < s.end : hhmm >= s.start && hhmm < s.end)
  )
}
// Reject nonexistent spring times. During the repeated hour prefer the earlier instant.
export function instant(text) {
  if (
    typeof text !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(text)
  )
    return null
  const local = text.slice(0, 16) + (text[16] === ':' ? text.slice(16, 19) : ':00')
  const utc = Date.parse(local + 'Z')
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 19) !== local) return null
  if (/Z$|[+-]\d\d:\d\d$/.test(text)) {
    const at = Date.parse(text)
    return Number.isFinite(at) ? at : null
  }
  for (const offset of [2, 1]) {
    const at = utc - offset * 60 * minute
    if (stamp.format(at) === local.replace('T', ' ')) return at
  }
  return null
}
// SL reports boarding at this stop separately from the whole vehicle journey.
const departureStates = new Set([
  'EXPECTED',
  'TIMETABLED',
  'SCHEDULED',
  'ATSTOP',
  'BOARDING',
  'NORMAL',
  'PLANNED',
  'APPROACHING',
  'INPROGRESS',
  'ARRIVED',
  'RUNNING',
])
const journeyStates = new Set([
  'EXPECTED',
  'ASSIGNED',
  'SIGNEDON',
  'ATORIGIN',
  'FASTPROGRESS',
  'NORMALPROGRESS',
  'SLOWPROGRESS',
  'INPROGRESS',
  'NORMAL',
  'PLANNED',
  'RUNNING',
  'SCHEDULED',
  'TIMETABLED',
])
export const slForecastMinutes = 180
const lower = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('sv-SE')
const warnings = (items) => (Array.isArray(items) ? items : items ? [items] : [])
function unusable(d) {
  return /cancel|not_served|nostop|notstopping|no_service|skip|inställd|stannar inte|indragen|trafikerar inte|hållplatsen flyttad/i.test(
    typeof d === 'string' ? d : [d?.consequence, d?.message].join(' '),
  )
}
// Normalize the station once. Line, direction and walking time belong to each saved trip.
export function stationDepartures(raw) {
  if (!Array.isArray(raw?.departures)) throw Error('departures')
  const results = []
  for (const d of raw.departures) {
    const line = String(d?.line?.designation ?? '')
      .trim()
      .slice(0, 12)
    if (!line) continue
    const transport = String(d.line.transport_mode ?? '')
      .trim()
      .toUpperCase()
    const mode = transport === 'FERRY' ? 'SHIP' : transport
    const deviations = [...warnings(raw.stop_deviations), ...warnings(d.deviations)]
    if (
      !departureStates.has(d.state) ||
      (d.journey?.state && !journeyStates.has(d.journey.state)) ||
      /CANCEL|STOPPED|DEPARTED/.test(d.journey?.prediction_state) ||
      deviations.some(unusable)
    )
      continue
    const unreliable = ['LOSTCONTACT', 'UNRELIABLE'].includes(d.journey?.prediction_state)
    const scheduled = instant(d.scheduled),
      expected = unreliable ? null : instant(d.expected),
      at = expected ?? scheduled
    if (at === null) continue
    const delay = scheduled ? Math.round((at - scheduled) / minute) : 0
    const message = deviations
      .map((m) => (typeof m === 'string' ? m : m?.message))
      .find((m) => typeof m === 'string')
    results.push({
      at,
      line,
      mode,
      platform: String(d.stop_point?.designation ?? '')
        .trim()
        .slice(0, 16),
      code: String(d.direction_code ?? ''),
      destination: String(d.destination ?? '').slice(0, 100),
      via: String(d.via ?? '').slice(0, 100),
      delay,
      timetable: expected === null,
      direction: String(d.direction || d.destination || '').slice(0, 100),
      note: message?.slice(0, 180),
    })
  }
  return results.sort((a, b) => a.at - b.at)
}
// A direction can be a terminus, code or explicitly advertised via stop.
// Never infer that a service calls at an arbitrary intermediate stop.
function matchesDirection(d, direction) {
  if (!direction || d.code === direction) return true
  return [d.direction, d.destination, d.via].some((value) => {
    const name = lower(value)
    return name === direction || name.split(' via ').includes(direction)
  })
}
const choices = (values) => [...new Set(values.filter(Boolean))].slice(0, 6)
export function routeBoard(station, s, now) {
  const line = lower(s.line),
    direction = lower(s.direction)
  const offset = (s.walk + s.buffer) * minute
  const services = station.filter(
    (d) => d.at > now && (!s.mode || s.mode === 'ANY' || s.mode === d.mode),
  )
  const lines = services.filter((d) => !line || lower(d.line) === line)
  const matches = lines.filter((d) => matchesDirection(d, direction))
  const data = matches
    .filter((d) => d.at - offset >= now)
    .map(({ code, destination, via, ...d }) => ({ ...d, leave: d.at - offset }))
  if (data.length) return { data }
  if (matches.length) return { data, hint: { reason: 'walk', at: matches[0].at } }
  if (lines.length)
    return {
      data,
      hint: {
        reason: 'direction',
        choices: choices(lines.map((d) => d.direction).filter((v) => v.length <= 60)),
      },
    }
  if (services.length)
    return { data, hint: { reason: 'line', choices: choices(services.map((d) => d.line)) } }
  return { data, hint: { reason: 'none' } }
}
export function normalizeDepartures(raw, s) {
  return routeBoard(stationDepartures(raw), s, -Infinity).data
}
export function departure(feed, now) {
  if (!feed?.data || !Number.isFinite(feed.asOf) || now - feed.asOf >= 120000) return { expired: true }
  const [first, ...rest] = feed.data.filter((d) => d.leave >= now && d.at > now)
  if (!first) return { empty: true }
  const minutes = Math.floor((first.leave - now) / minute)
  return { ...first, action: minutes ? 'Gå om ' + minutes + ' min' : 'Gå nu', next: rest.slice(0, 2) }
}
// Compare leave times across stops, since walking times may differ.
export function compareTrips(routes, now) {
  return routes
    .map((route) => ({ route, trip: departure(route, now) }))
    .sort(
      (a, b) =>
        (a.trip.leave ?? Infinity) - (b.trip.leave ?? Infinity) ||
        (a.trip.at ?? Infinity) - (b.trip.at ?? Infinity),
    )
}

const hour = 3600000
export function normalizeWeather(raw) {
  const h = raw?.hourly
  if (!Array.isArray(h?.time) || !h.time.length || h.time.length > 100) throw Error('hourly')
  function read(k, i, min, max) {
    const value = h[k]?.[i]
    return Number.isFinite(value) && value >= min && value <= max ? value : null
  }
  return h.time.map((t, i) => {
    if (!Number.isSafeInteger(t) || t % 3600 !== 0) throw Error('time')
    return {
      at: t * 1000,
      temp: read('temperature_2m', i, -100, 70),
      risk: read('precipitation_probability', i, 0, 100),
      rain: read('precipitation', i, 0, 1000),
      wind: read('wind_speed_10m', i, 0, 200),
    }
  })
}
export function forecast(feed, now) {
  const age = now - (feed?.asOf ?? 0)
  const byTime = new Map(feed?.data?.map((row) => [row.at, row]))
  const slots = Array.from({ length: 6 }, (_, i) => {
    const at = (Math.ceil(now / hour) + i) * hour
    const start = byTime.get(at),
      end = byTime.get(at + hour)
    return {
      at,
      end: at + hour,
      risk: end?.risk ?? null,
      rain: end?.rain ?? null,
      wind: start?.wind ?? null,
      temp: start?.temp ?? null,
    }
  })
  const best =
    age < 2 * hour
      ? slots
          .filter((s) => [s.risk, s.rain, s.wind, s.temp].every(Number.isFinite))
          .sort((a, b) => a.risk - b.risk || a.rain - b.rain || a.wind - b.wind || a.at - b.at)[0]
      : undefined
  return { slots, best, stale: age >= hour, current: byTime.get(Math.floor(now / hour) * hour)?.temp }
}
