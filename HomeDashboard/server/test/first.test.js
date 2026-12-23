import test from 'node:test'
import assert from 'node:assert/strict'
import { serve, temp } from './support.js'
test('two clients, replay, conflict, archive, restart and origin checks', async (t) => {
  const { dir, clean } = temp()
  let s = await serve(dir)
  t.after(async () => {
    await s.stop()
    clean()
  })
  const { send } = s
  const add = { name: 'Bröd', revision: 0, quantity: '1 st' }
  const { data: first } = await send('list/bread', add)
  const done = { revision: first.revision, done: true }
  const both = await Promise.all([send('list/bread', done), send('list/bread', done)])
  assert.deepEqual(both[0].data, both[1].data)
  assert.equal((await send('list/bread', add)).data.done, true)
  const stale = await send('list/bread', { ...done, name: 'Mjölk' })
  assert.equal(stale.status, 409)
  assert.equal(stale.data.current.name, 'Bröd')
  assert.equal((await send('list/bread', add, 'PUT', { Origin: 'https://example.org' })).status, 403)
  const { headers } = await send('list')
  assert.equal(
    (await send('list', undefined, 'GET', { 'If-None-Match': headers.get('etag') })).status,
    304,
  )
  await s.stop()
  s = await serve(dir)
  const { items } = (await s.send('list')).data
  assert.equal(items.length, 1)
  assert.equal(items[0].done, true)
  await s.send('list/bread', { revision: items[0].revision, archived: true })
  assert.equal((await s.send('list')).data.items.length, 0)
})
test('links and settings are validated and revisioned', async (t) => {
  const { dir, clean } = temp(),
    s = await serve(dir)
  t.after(async () => {
    await s.stop()
    clean()
  })
  const patch = (url) =>
    s.send(
      'settings',
      { revision: 1, shortcuts: [{ id: 'one', name: 'Spel', icon: 'dice', url }] },
      'PATCH',
    )
  for (const u of ['javascript:1', '//example.org', 'https://me:password@test', 'http://x/?token=a'])
    assert.equal((await patch(u)).status, 400)
  const url = 'http://localhost:8091/#/tv'
  assert.equal((await patch(url)).data.shortcuts[0].url, url)
  assert.equal((await patch(url)).status, 409)
})
