import test from 'node:test'
import assert from 'node:assert/strict'
import { temp, serve } from './support.js'
import { chessEnv, chess } from './fixtures.js'
import { normalizeChess } from '../src/adapters/chess.js'
import { fault } from '../src/adapters/http.js'
const auth = {
  authorization: 'Basic ' + Buffer.from('owner:' + chessEnv.APP_PASSWORD).toString('base64'),
}
test('exact summary shape, source, time, bounded counts and action', () => {
  const validate = (value) => normalizeChess(value, chessEnv.CHESS_BROWSER_URL)
  assert.equal(validate(chess).href, 'http://chess.invalid:7777/#/review')
  for (const delta of [
    { schemaVersion: 2 },
    { source: 'unknown' },
    { asOf: 'invalid' },
    { foo: true },
    { actionPath: '//other' },
    { metrics: { ...chess.metrics, duePositions: -1 } },
    { metrics: { ...chess.metrics, duePositions: 1.5 } },
    { metrics: { ...chess.metrics, unreviewedGames: 1e10 } },
    { metrics: { ...chess.metrics, extra: 4 } },
  ])
    assert.throws(() => validate({ ...chess, ...delta }))
})
test('no private source without auth, disabled by default', async (t) => {
  const { dir, clean } = temp()
  const s = await serve(dir, { ...chessEnv, APP_PASSWORD: '' }, { automatic: false })
  t.after(async () => {
    await s.stop()
    clean()
  })
  assert.equal((await s.send('overview?visible=summary')).data.privateReady, false)
  assert.equal(
    (await s.send('settings', { revision: 1, sources: { chess: { enabled: true } } }, 'PATCH')).status,
    400,
  )
})
test('stale summary retains asOf, denied and malformed clear metrics, allowlisted TV', async (t) => {
  let time = Date.parse(chess.asOf) + 7200000,
    hits = 0,
    mode = 'ok'
  const get = async (url, { token }) => {
    hits++
    assert.equal(url, chessEnv.CHESS_INTERNAL_ORIGIN + '/api/dashboard/v1/summary')
    assert.equal(token, chessEnv.CHESS_SUMMARY_TOKEN)
    if (mode === '401') throw fault('refused')
    return mode === 'bad' ? {} : chess
  }
  const { dir, clean } = temp(),
    s = await serve(dir, chessEnv, { automatic: false, get, now: () => time })
  t.after(async () => {
    await s.stop()
    clean()
  })
  const read = async (path = 'overview?visible=summary') =>
    (await s.send(path, undefined, 'GET', auth)).data
  assert.equal((await s.send('overview')).status, 401)
  assert.equal((await s.send('tv')).status, 401)
  assert.equal((await s.send('health')).status, 200)
  assert.equal((await read()).chess, undefined)
  assert.equal(hits, 0)
  s.store.patch({ name: 'Owner secret', revision: 1, sources: { chess: { enabled: true } } })
  s.store.put('task', { name: 'Private task', revision: 0 })
  assert.deepEqual(await read('tv?visible=summary'), { now: time, dim: false, health: [] })
  assert.equal(hits, 0)
  await read()
  let owner = await read()
  assert.equal(owner.chess.stale, true)
  assert.equal(owner.chess.asOf, Date.parse(chess.asOf))
  assert.equal(owner.chess.lastSuccessAt, time)
  assert.deepEqual(owner.chess.data.metrics, chess.metrics)
  for (const secret of ['fixture-token', 'fixture-access', '127.0.0.1'])
    assert.ok(!JSON.stringify(owner).includes(secret))
  assert.deepEqual(await read('tv'), { now: time, dim: false, health: [] })
  for (const next of ['ok', '401', 'bad']) {
    time += 300001
    mode = next
    await read()
    const { chess: result } = await read()
    assert.equal(result.status, next === 'ok' ? 'ok' : next === '401' ? 'refused' : 'invalid')
    assert.equal(result.asOf, Date.parse(chess.asOf))
    if (next !== 'ok') assert.equal(result.data, undefined)
  }
})
