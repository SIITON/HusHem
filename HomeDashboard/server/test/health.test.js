import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { temp, serve } from './support.js'
import { minute } from '../../shared/health.js'
import { origin, retryAfter } from '../src/adapters/http.js'
test('server targets are exact literals and Retry-After accepts seconds and HTTP dates', () => {
  for (const u of ['http://example.org', 'http://127.0.0.1/x', 'http://me:test@127.0.0.1'])
    assert.throws(() => origin(u))
  assert.equal(retryAfter('90'), 90000)
  assert.equal(retryAfter('Thu, 01 Jan 1970 00:01:00 GMT', 0), 60000)
})
test('minute checks with gaps, failure classes, availability, recovery and TV approval', async (t) => {
  let at = Date.UTC(2026, 1, 1),
    mode = 'ok',
    hits = 0
  const fixture = http.createServer((req, res) => {
    hits++
    assert.equal(req.url, '/api/health')
    if (mode === 'slow') return
    if (mode === 'redirect') res.writeHead(302, { Location: '/other' })
    if (mode === '401') res.writeHead(401)
    res.end(mode === 'bad' ? '{' : mode === 'wrong' ? '{"ok":1}' : '{"ok":true}')
  })
  fixture.listen(0, '127.0.0.1')
  await once(fixture, 'listening')
  const { dir, clean } = temp()
  const s = await serve(
    dir,
    { HUSKASSAN_INTERNAL_ORIGIN: 'http://127.0.0.1:' + fixture.address().port },
    { automatic: false, now: () => at },
  )
  t.after(async () => {
    fixture.close()
    await s.stop()
    clean()
  })
  await s.workers.tick()
  assert.equal(hits, 0)
  assert.equal((await s.send('sources/dice/refresh', {}, 'POST')).status, 404)
  s.store.patch({ revision: 1, sources: { cash: { enabled: true, tv: true } } })
  async function step(next) {
    at += minute
    mode = next
    await Promise.all([s.workers.tick(), s.workers.tick()])
    return s.workers.health()[0]
  }
  await step('ok')
  assert.equal((await step('401')).status, 'degraded')
  assert.equal(s.workers.health()[0].result, 'refused')
  await step('ok')
  at += 3 * minute
  assert.equal(s.workers.health()[0].status, 'unknown')
  await step('ok')
  assert.equal(hits, 4)
  const report = (await s.send('history?days=7')).data.health[0]
  assert.equal(report.percent, 75)
  assert.equal(report.samples, 4)
  assert.equal(report.gaps.length, 2)
  assert.ok(report.median >= 0)
  assert.equal((await step('bad')).result, 'invalid')
  assert.equal((await step('wrong')).status, 'unavailable')
  assert.equal((await step('redirect')).result, 'invalid')
  assert.equal((await step('slow')).result, 'timeout')
  assert.equal((await step('ok')).status, 'online')
  assert.equal((await s.send('tv')).data.health[0].status, 'online')
  fixture.close()
  assert.equal((await step('ok')).result, 'unreachable')
  assert.equal((await s.send('history?days=365')).status, 400)
  const tables = s.store.db.prepare('select * from health_daily').all()
  assert.equal(tables.length, 1)
  assert.equal(tables[0].successes, 4)
})
