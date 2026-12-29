import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { serve, temp } from './support.js'
import { bus, boat, other, harbor, park, commute, weather, now } from './fixtures.js'
import { migrations } from '../src/db/store.js'
import { fault } from '../src/adapters/http.js'
import {
  compareTrips,
  normalizeDepartures,
  clock,
  windowOpen,
  stationDepartures,
  routeBoard,
} from '../../shared/morning.js'

test('active tram, boat and train journeys have distinct service and departure states', () => {
  const service = (mode, state, prediction_state = 'NORMAL') => ({
    ...harbor.departures[0],
    line: { designation: '22', transport_mode: mode },
    direction: 'Östra via Torget',
    via: 'Torget',
    journey: { state, prediction_state },
  })
  for (const [mode, state] of [
    ['TRAM', 'NORMALPROGRESS'],
    ['FERRY', 'SIGNEDON'],
    ['SHIP', 'ATORIGIN'],
    ['TRAIN', 'ASSIGNED'],
    ['METRO', 'SLOWPROGRESS'],
    ['BUS', 'FASTPROGRESS'],
  ]) {
    const [row] = stationDepartures({ departures: [service(mode, state)] })
    assert.equal(row.mode, mode === 'FERRY' ? 'SHIP' : mode)
  }
  const stopped = [
    'NOTEXPECTED',
    'NOTRUN',
    'CANCELLED',
    'ABORTED',
    'COMPLETED',
    'ASSUMEDCOMPLETED',
    'OFFROUTE',
    'NOPROGRESS',
  ].map((state) => service('TRAM', state))
  const closed = ['INHIBITED', 'BOARDINGCLOSED', 'DEPARTED', 'PASSED', 'NOTCALLED'].map((state) => ({
    ...service('TRAM', 'NORMALPROGRESS'),
    state,
  }))
  assert.deepEqual(stationDepartures({ departures: [...stopped, ...closed] }), [])
  const unreliable = service('FERRY', 'NORMALPROGRESS', 'LOSTCONTACT')
  const [fallback] = stationDepartures({
    departures: [{ ...unreliable, expected: '2026-09-16T08:15:00' }],
  })
  assert.equal(fallback.timetable, true)
  assert.equal(clock(fallback.at), '07:42')
  const station = stationDepartures({ departures: [service('TRAM', 'NORMALPROGRESS')] })
  const route = { ...bus, mode: 'TRAM', line: '', direction: 'Torget' }
  assert.equal(routeBoard(station, route, now).data.length, 1)
  assert.equal(routeBoard(station, { ...route, direction: 'Östra' }, now).data.length, 1)
  assert.deepEqual(routeBoard(station, { ...route, direction: 'Torg' }, now).hint, {
    reason: 'direction',
    choices: ['Östra via Torget'],
  })
  assert.deepEqual(routeBoard(station, { ...route, line: '99' }, now).hint, {
    reason: 'line',
    choices: ['22'],
  })
  assert.equal(routeBoard(station, { ...route, walk: 14 }, now).hint.reason, 'walk')
  assert.equal(routeBoard(station, boat, now).hint.reason, 'none')
  const laterBoat = service('SHIP', 'ATORIGIN')
  laterBoat.expected = '2026-09-16T09:10:00'
  const [later] = normalizeDepartures(
    { departures: [laterBoat] },
    { ...boat, line: '22', direction: '' },
  )
  assert.equal(clock(later.leave), '09:04')
})

test('mode isolates overlapping designations, boat includes SHIP and FERRY, all-day uses local date', () => {
  const raw = {
    departures: [
      ...harbor.departures,
      { ...harbor.departures[1], line: { designation: '82', transport_mode: 'BUS' } },
    ],
  }
  assert.equal(normalizeDepartures(raw, boat).length, 2)
  const allBuses = normalizeDepartures(raw, { ...bus, line: '', direction: '' })
  assert.equal(allBuses.length, 3)
  assert.equal(allBuses[0].platform, 'B')
  assert.equal(normalizeDepartures(raw, { ...boat, direction: '1' }).length, 2)
  assert.equal(windowOpen({ ...boat, allDay: true, days: [3] }, now + 36000000), true)
  assert.equal(windowOpen({ ...boat, allDay: true, days: [2] }, now + 36000000), false)
})
test('shared station requests, independent windows, TV consent, expiry and retry per station', async (t) => {
  let time = now
  const hits = []
  const get = async (url) => {
    hits.push(url)
    if (url.includes('/1002/')) return park
    if (time === now + 60000) throw fault('limited', 180000)
    return harbor
  }
  const tmp = temp()
  const s = await serve(tmp.dir, {}, { now: () => time, get, automatic: false })
  t.after(async () => {
    await s.stop()
    tmp.clean()
  })
  const routes = [
    bus,
    { ...boat, tv: false },
    other,
    { ...other, id: 'paused', site: 1003, enabled: false },
    { ...other, id: 'late', site: 1004, start: '08:00' },
  ]
  s.store.patch({ sources: { commute: routes }, revision: 1 })
  const read = async (path = 'overview') => (await s.send(path + '?visible=commute')).data.commute.routes
  await read('tv')
  const tv = await read('tv')
  assert.equal(hits.length, 1)
  assert.equal(new URL(hits[0]).searchParams.get('forecast'), '180')
  assert.equal(tv.length, 1)
  assert.equal('hint' in tv[0] || 'site' in tv[0], false)
  assert.equal(tv[0].data[0].line, '53')
  assert.doesNotMatch(JSON.stringify(tv), /Slussen|Parkvägen|Hamntorget|1001|"walk"|"platform"/)
  await Promise.all([read(), read(), read('tv')])
  const all = await read()
  assert.equal(hits.length, 2)
  assert.equal(all.length, 3)
  const ordered = compareTrips(all, time)
  assert.deepEqual(
    ordered.map((o) => o.route.id),
    ['bus', 'other', 'boat'],
  )
  assert.deepEqual(
    ordered.map((o) => clock(o.trip.leave)),
    ['07:34', '07:36', '07:38'],
  )
  s.store.patch({ revision: 2, sources: { commute: [{ ...bus, walk: 2 }, boat, other] } })
  assert.equal(clock((await read())[0].data[0].leave), '07:38')
  assert.equal(hits.length, 2)
  for (let i = 1; i <= 2; i++) {
    time = now + i * 60000
    await read()
  }
  const degraded = compareTrips(await read(), time)
  assert.equal(degraded[0].route.id, 'other')
  assert.equal(degraded[0].trip.action, 'Gå om 3 min')
  assert.ok(degraded.slice(1).every((o) => o.trip.expired))
  assert.equal(hits.filter((u) => u.includes('/1001/')).length, 2)
  assert.equal(hits.filter((u) => u.includes('/1002/')).length, 3)
  time = now + 240000
  await read()
  assert.equal((await read())[0].status, 'ok')
})
test('version 1 settings and export upgrade safely, multiple routes survive restore', async (t) => {
  const tmp = temp()
  const file = join(tmp.dir, 'home-dashboard.db')
  const old = new DatabaseSync(file)
  old.exec(migrations.slice(0, 2).join(';') + '; PRAGMA user_version=2')
  old.prepare('UPDATE settings SET sources=?').run(JSON.stringify({ commute, weather }))
  const link = { id: 'a', name: 'Link', icon: 'app', url: 'http://example.invalid/#/test' }
  old.prepare('INSERT INTO shortcuts VALUES(?,?,?)').run(link.id, 0, JSON.stringify(link))
  old
    .prepare('INSERT INTO list_items VALUES(?,?,?,?,?)')
    .run(
      'item',
      1,
      JSON.stringify({ name: 'Test', quantity: '', category: '', done: true, archived: false }),
      1,
      1,
    )
  old.close()
  const s = await serve(tmp.dir, {}, { automatic: false })
  t.after(async () => {
    await s.stop()
    tmp.clean()
  })
  assert.ok(readdirSync(join(tmp.dir, 'backups')).some((f) => f.includes('before-v3')))
  const loaded = s.store.settings()
  assert.deepEqual(loaded.sources.commute, [{ ...commute, id: 'original', allDay: false, mode: 'ANY' }])
  assert.deepEqual(loaded.sources.weather, weather)
  assert.deepEqual(loaded.shortcuts, [link])
  assert.equal(s.store.list().items[0].done, true)
  const v1 = (await s.send('export')).data
  v1.version = 1
  v1.settings.sources.commute = commute
  assert.equal((await s.send('import', v1, 'POST')).status, 200)
  assert.deepEqual(s.store.settings().sources, loaded.sources)
  const patch = (trips) =>
    s.send(
      'settings',
      { revision: s.store.settings().revision, sources: { weather, commute: trips } },
      'PATCH',
    )
  for (const invalid of [
    [boat, boat],
    Array.from({ length: 13 }, (_, i) => ({ ...boat, id: 'trip' + i })),
    [{ ...boat, site: '../x' }],
    [{ ...boat, mode: 'TEST' }],
    [{ ...bus, tv: 'yes' }],
    [{ ...bus, days: [] }],
    [],
  ]) {
    assert.equal((await patch(invalid)).status, 400)
  }
  assert.equal((await patch([boat, other])).status, 200)
  const snapshot = (await s.send('export')).data
  assert.equal(snapshot.version, 2)
  await patch([bus])
  assert.equal((await s.send('import', snapshot, 'POST')).status, 200)
  assert.deepEqual(s.store.settings().sources, { weather, commute: [boat, other] })
})
