import { healthMigration } from './health.js'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { initial, validateSettings, item, check, id, fields, conflict } from '../../../shared/schema.js'

export const migrations = [
  `
  CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL,
    listRevision INTEGER NOT NULL, name TEXT NOT NULL, sources TEXT NOT NULL);
  INSERT INTO settings VALUES (1,1,0,'','{}');
  CREATE TABLE shortcuts (id TEXT PRIMARY KEY, position INTEGER NOT NULL, body TEXT NOT NULL);
  CREATE TABLE layouts (id TEXT PRIMARY KEY, body TEXT NOT NULL);
  CREATE TABLE list_items (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL,
    createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL);
`,
  healthMigration,
  `UPDATE settings SET sources = json_set(sources, '$.commute',
    json_array(json_set(json_extract(sources,'$.commute'), '$.id','original',
      '$.mode','ANY', '$.allDay',json('false')))), revision=revision+1
    WHERE json_type(sources, '$.commute')='object';`,
]
export function openStore(dir) {
  const folder = join(dir, 'backups')
  mkdirSync(folder, { recursive: true })
  const db = new DatabaseSync(join(dir, 'home-dashboard.db'))
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000')
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function backup(kind = 'daily') {
    const filename =
      'hemma-' + kind + '-' + new Date().toISOString().replaceAll(':', '-') + '-' + randomUUID() + '.db'
    db.prepare('VACUUM INTO ?').run(join(folder, filename))
    if (kind === 'daily') {
      const daily = readdirSync(folder)
        .filter((f) => /^hemma-daily-.*\.db$/.test(f))
        .sort()
      for (const f of daily.slice(0, -30)) unlinkSync(join(folder, f))
    }
    return filename
  }
  try {
    const v = db.prepare('PRAGMA user_version').get().user_version
    if (v > migrations.length) throw Error('Databasen kräver en nyare version.')
    for (let i = v; i < migrations.length; i++) {
      if (v) backup('before-v' + (i + 1))
      transaction(() => db.exec(migrations[i] + '; PRAGMA user_version=' + (i + 1)))
    }
    backup()
  } catch (err) {
    db.close()
    throw err
  }
  const state = () => db.prepare('SELECT * FROM settings').get()
  function settings() {
    const { revision, name, sources } = state()
    return {
      revision,
      name,
      sources: JSON.parse(sources),
      shortcuts: db
        .prepare('SELECT body FROM shortcuts ORDER BY position')
        .all()
        .map((row) => JSON.parse(row.body)),
      layouts: Object.fromEntries(
        db
          .prepare('SELECT * FROM layouts')
          .all()
          .map((row) => [row.id, JSON.parse(row.body)]),
      ),
    }
  }
  function replace({ name, shortcuts, layouts, sources }) {
    db.prepare('UPDATE settings SET revision=revision+1,name=?,sources=?').run(
      name,
      JSON.stringify(sources),
    )
    db.exec('DELETE FROM shortcuts; DELETE FROM layouts')
    shortcuts.forEach((s, i) =>
      db.prepare('INSERT INTO shortcuts VALUES(?,?,?)').run(s.id, i, JSON.stringify(s)),
    )
    for (const [k, v] of Object.entries(layouts))
      db.prepare('INSERT INTO layouts VALUES(?,?)').run(k, JSON.stringify(v))
  }
  function patch(data) {
    fields(data, ['revision', ...Object.keys(initial())])
    const current = settings()
    const { revision, ...values } = { ...current, ...data }
    if (revision !== current.revision || !data.revision) conflict(current)
    const valid = validateSettings(values)
    transaction(() => replace(valid))
    return settings()
  }
  const unpack = ({ body, ...row }) => ({ ...row, ...JSON.parse(body) })
  const list = (all = false) => ({
    revision: state().listRevision,
    items: db
      .prepare(
        'SELECT * FROM list_items ' +
          (all ? '' : "WHERE json_extract(body,'$.archived')=0") +
          ' ORDER BY createdAt,rowid',
      )
      .all()
      .map(unpack),
  })
  function put(key, data) {
    id(key)
    fields(data, ['revision', 'name', 'quantity', 'category', 'done', 'archived'])
    check(Number.isSafeInteger(data.revision) && data.revision >= 0)
    const old = db.prepare('SELECT * FROM list_items WHERE id=?').get(key)
    if (!old && data.revision) throw Object.assign(Error('Varan finns inte.'), { status: 404 })
    if (old && !data.revision) return unpack(old) // replay, even after later edits
    const next = item({ ...(old && unpack(old)), ...data })
    const encoded = JSON.stringify(next)
    if (old?.body === encoded) return unpack(old)
    if (old && data.revision !== old.revision) conflict(unpack(old))
    return transaction(() => {
      const now = Date.now(),
        createdAt = old?.createdAt ?? now
      db.exec('UPDATE settings SET listRevision=listRevision+1')
      const revision = state().listRevision
      db.prepare(
        `INSERT INTO list_items VALUES(?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,body=excluded.body,updatedAt=excluded.updatedAt`,
      ).run(key, revision, encoded, createdAt, now)
      return { id: key, revision, ...next, createdAt, updatedAt: now }
    })
  }
  return { db, backup, transaction, settings, patch, replace, list, put, state }
}
