import test from 'node:test'
import assert from 'node:assert/strict'
import { temp, serve } from './support.js'
import { minute } from '../../shared/health.js'
import {
  normalizeDepartures,
  departure,
  instant,
  clock,
  normalizeWeather,
  forecast,
  windowOpen,
} from '../../shared/morning.js'
import { now, commute, weather, departures, hourly, fixture } from './fixtures.js'
import { fault } from '../src/adapters/http.js'
const hour = 60 * minute
test('07:31, 07:37 unreachable, 07:39 cancelled, leave 07:34 for 07:42, stale at 120 seconds', () => {
  const data = normalizeDepartures(departures, commute)
  const feed = { data, asOf: now }
  const choice = departure(feed, now)
  assert.equal(choice.action, 'Gå om 3 min')
  assert.equal(clock(choice.leave), '07:34')
  assert.equal(clock(choice.at), '07:42')
  assert.equal(departure({ ...feed, asOf: now + 2 * minute }, choice.leave - 59000).action, 'Gå nu')
  assert.equal(departure(feed, now + 2 * minute).expired, true)
  const fallback = { ...departures.departures[2], display: 'Nu', expected: 'bad' }
  const values = normalizeDepartures(
    {
      departures: [
        fallback,
        { ...fallback, state: 'DEPARTED' },
        { ...fallback, deviations: [{ message: 'Inställd' }] },
        { ...fallback, journey: { state: 'CANCELLED' } },
        { ...fallback, direction: 'wrong' },
      ],
    },
    commute,
  )
  assert.equal(values.length, 1)
  assert.equal(values[0].timetable, true)
  assert.equal(instant('2026-02-31T12:00:00'), null)
  assert.equal(instant('2026-03-29T02:11:00'), null)
  assert.equal(instant('2026-10-25T02:11:00'), Date.parse('2026-10-25T02:11+02:00'))
  assert.ok(windowOpen({ ...commute, start: '23:00', end: '02:00' }, instant('2026-09-17T01:00')))
})
test('precipitation belongs to previous hour, gaps, stale cutoff, midnight and both DST shifts', () => {
  for (const [text, expected] of [
    ['2026-09-16T23:31', '00:00'],
    ['2026-03-29T01:31', '03:00'],
    ['2026-10-25T02:31+02:00', '02:00'],
  ]) {
    const t = instant(text),
      f = forecast({ asOf: t, data: normalizeWeather(hourly(t)) }, t)
    assert.equal(clock(f.best.at), expected)
    assert.equal(f.slots.length, 6)
    assert.equal(f.best.risk, 10)
    assert.ok(f.slots.every((s) => s.end - s.at === hour))
  }
  const raw = hourly()
  raw.hourly.precipitation_probability[2] = null
  const feed = { data: normalizeWeather(raw), asOf: now - hour }
  const f = forecast(feed, now)
  assert.equal(f.slots[0].risk, null)
  assert.equal(f.best.risk, 20)
  assert.ok(f.stale)
  assert.equal(forecast({ ...feed, asOf: now - 2 * hour }, now).best, undefined)
  assert.equal(forecast({}, now).best, undefined)
})
test('coalesced sites, forecasts and departures across owner and TV, active window, 429', async (t) => {
  const { dir, clean } = temp()
  const counts = { weather: 0, commute: 0, sites: 0 }
  let clock = now
  const get = async (url) => {
    const id = url.includes('departures') ? 'commute' : url.includes('forecast') ? 'weather' : 'sites'
    counts[id]++
    if (counts[id] === 2) throw fault('limited', 180000)
    return fixture(url)
  }
  const s = await serve(dir, {}, { automatic: false, now: () => clock, get })
  t.after(async () => {
    await s.stop()
    clean()
  })
  await s.send('overview?visible=commute,weather')
  assert.equal(counts.weather, 0)
  s.store.patch({ revision: 1, sources: { commute, weather } })
  await s.send('overview')
  assert.equal(counts.commute, 0)
  const read = () =>
    Promise.all(['overview', 'tv', 'overview'].map((path) => s.send(path + '?visible=commute,weather')))
  await read()
  await s.send('sites', {}, 'POST')
  const result = await s.send('sites', {}, 'POST')
  assert.equal(result.data.sites[0].name, 'Solbacka')
  assert.deepEqual(counts, { sites: 1, commute: 1, weather: 1 })
  clock += minute
  await read()
  clock += minute
  const [owner, tv] = await read()
  assert.equal(counts.commute, 2)
  assert.equal(departure(owner.data.commute.routes[0], clock).expired, true)
  assert.equal(tv.data.commute.routes[0].label, undefined)
  assert.equal(counts.weather, 1)
  clock += 3 * hour
  await read()
  assert.equal(counts.commute, 2)
  assert.equal(counts.weather, 2)
})
