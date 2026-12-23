import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { readdirSync, writeFileSync } from 'node:fs'
import { serve, temp } from './support.js'
import { migrations, openStore } from '../src/db/store.js'
import { monitor } from '../src/db/health.js'
import { commute, weather, fixture, now } from './fixtures.js'
const files = (dir) => readdirSync(join(dir, 'backups'))
test('portable state imports on fresh DB, rejects bad rows before backup, rolls back a database fault', async (t) => {
  const a = temp(),
    b = temp(),
    opts = { automatic: false, get: fixture, now: () => now }
  const source = await serve(a.dir, {}, opts),
    target = await serve(b.dir, {}, opts)
  t.after(async () => {
    await source.stop()
    await target.stop()
    a.clean()
    b.clean()
  })
  source.store.patch({ name: 'Test', revision: 1, sources: { weather, commute } })
  source.store.put('one', { name: 'Äpple', revision: 0, done: true })
  monitor(source.store).record('gym', now, 'ok', 4)
  await source.send('overview?visible=commute,weather')
  const { data } = await source.send('export')
  assert.doesNotMatch(
    JSON.stringify(data),
    /lastAttemptAt|temperature|risk|leave|2026-09-16T07:42|TOKEN|PASSWORD/,
  )
  const restore = (body) => target.send('import', body, 'POST')
  for (const bad of [
    { version: 0 },
    { items: [...data.items, ...data.items] },
    { settings: { ...data.settings, secret: 'token' } },
    { records: { ...data.records, health_samples: [{ source: 'rogue' }] } },
  ]) {
    assert.equal((await restore({ ...data, ...bad })).status, 400)
  }
  assert.equal(files(b.dir).length, 1)
  assert.equal((await restore(data)).status, 200)
  assert.equal(target.store.list().items[0].done, true)
  assert.equal(target.store.settings().name, 'Test')
  assert.equal(monitor(target.store).current('gym').ms, 4)
  assert.ok(files(b.dir).some((f) => f.includes('before-restore')))
  target.store.db.exec(
    "CREATE TRIGGER broken BEFORE INSERT ON list_items BEGIN SELECT RAISE(FAIL,'blocked'); END",
  )
  assert.equal((await restore({ ...data, settings: { ...data.settings, name: 'New' } })).status, 500)
  assert.equal(target.store.settings().name, 'Test')
  assert.equal(target.store.list().items.length, 1)
  assert.equal((await target.send('health')).status, 200)
})
test('prior-schema fixture upgrades and SQLite v1 queries still read and write, snapshot retained', (t) => {
  const { dir, clean } = temp()
  t.after(clean)
  const file = join(dir, 'home-dashboard.db')
  const old = new DatabaseSync(file)
  old.exec(migrations[0] + "; PRAGMA user_version=1; UPDATE settings SET name='Fixture';")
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
  const s = openStore(dir)
  assert.equal(s.list().items[0].done, true)
  for (let i = 0; i < 31; i++) s.backup()
  s.db.close()
  assert.equal(files(dir).filter((f) => f.includes('daily')).length, 30)
  const copy = new DatabaseSync(
    join(
      dir,
      'backups',
      files(dir).find((f) => f.includes('before-v2')),
    ),
  )
  assert.equal(copy.prepare('PRAGMA user_version').get().user_version, 1)
  assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  copy.close()
  const prior = new DatabaseSync(file)
  assert.equal(prior.prepare('SELECT name FROM settings').get().name, 'Fixture')
  prior.prepare('UPDATE settings SET name=?').run('Rollback')
  prior.close()
  const again = openStore(dir)
  assert.equal(again.settings().name, 'Rollback')
  again.db.close()
})
test('backup failure aborts migration and preserves prior schema', (t) => {
  const { dir, clean } = temp()
  t.after(clean)
  const file = join(dir, 'home-dashboard.db')
  const old = new DatabaseSync(file)
  old.exec(migrations[0] + '; PRAGMA user_version=1')
  old.close()
  writeFileSync(join(dir, 'backups'), 'blocked')
  assert.throws(() => openStore(dir))
  const prior = new DatabaseSync(file)
  assert.equal(prior.prepare('PRAGMA user_version').get().user_version, 1)
  prior.close()
})
