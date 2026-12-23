import { check, fields, id, item, validateSettings } from '../../../shared/schema.js'
const history = {
  source_state: ['source', 'at', 'status', 'failures', 'lastSuccess', 'result', 'ms'],
  health_samples: ['source', 'at', 'result', 'ms'],
  health_daily: ['source', 'date', 'samples', 'successes'],
  status_events: ['source', 'at', 'status'],
}
const integer = (n) => Number.isSafeInteger(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER - 1000000
const instant = (t) => integer(t) && t <= 8640000000000000
const results = ['ok', 'invalid', 'limited', 'refused', 'timeout', 'unreachable']
export function exportData(store) {
  const { revision, ...settings } = store.settings()
  const records = Object.fromEntries(
    Object.keys(history).map((table) => [table, store.db.prepare('SELECT * FROM ' + table).all()]),
  )
  return {
    app: 'home-dashboard',
    version: 2,
    exportedAt: Date.now(),
    settings,
    items: store.list(true).items,
    records,
  }
}
export function validate(data) {
  fields(data, ['app', 'version', 'exportedAt', 'settings', 'items', 'records'])
  check(data.app === 'home-dashboard' && [1, 2].includes(data.version) && instant(data.exportedAt))
  const settings = validateSettings(data.settings)
  check(Array.isArray(data.items))
  const ids = new Set()
  for (const entry of data.items) {
    fields(entry, [
      'id',
      'revision',
      'createdAt',
      'updatedAt',
      'name',
      'quantity',
      'category',
      'done',
      'archived',
    ])
    check(
      !ids.has(id(entry.id)) &&
        integer(entry.revision) &&
        instant(entry.createdAt) &&
        instant(entry.updatedAt),
    )
    ids.add(entry.id)
    item(entry)
  }
  fields(data.records, Object.keys(history))
  for (const [table, keys] of Object.entries(history)) {
    const rows = data.records[table],
      unique = new Set()
    check(Array.isArray(rows))
    for (const row of rows) {
      fields(row, keys)
      check(Object.keys(row).length === keys.length && ['cash', 'gym'].includes(row.source))
      const key = row.source + (table === 'source_state' ? '' : (row.date ?? row.at))
      check(!unique.has(key))
      unique.add(key)
      if ('at' in row) check(instant(row.at) && row.at % 60000 === 0)
      if ('ms' in row) check(integer(row.ms) && results.includes(row.result))
      if ('status' in row) check(['online', 'degraded', 'unavailable'].includes(row.status))
      if ('failures' in row)
        check(integer(row.failures) && (row.lastSuccess === null || instant(row.lastSuccess)))
      if ('date' in row)
        check(
          typeof row.date === 'string' &&
            /^\d{4}-\d\d-\d\d$/.test(row.date) &&
            Number.isFinite(Date.parse(row.date)) &&
            new Date(row.date).toISOString().slice(0, 10) === row.date &&
            integer(row.samples) &&
            integer(row.successes) &&
            row.successes <= row.samples,
        )
    }
  }
  return { ...data, settings }
}
// Only called after validation and draining scheduler jobs. SQL identifiers come
// exclusively from the hard-coded column map.
export function restore(store, data) {
  const { db } = store
  store.backup('before-restore')
  store.transaction(() => {
    store.replace(data.settings)
    db.exec('DELETE FROM list_items')
    let revision = store.state().listRevision + 1
    const insert = db.prepare('INSERT INTO list_items VALUES(?,?,?,?,?)')
    for (const entry of data.items) {
      insert.run(entry.id, ++revision, JSON.stringify(item(entry)), entry.createdAt, entry.updatedAt)
    }
    db.prepare('UPDATE settings SET listRevision=?').run(revision)
    for (const [table, keys] of Object.entries(history)) {
      db.exec('DELETE FROM ' + table)
      const sql = db.prepare(
        'INSERT INTO ' +
          table +
          ' (' +
          keys.join(',') +
          ') VALUES (' +
          keys.map(() => '?').join(',') +
          ')',
      )
      for (const row of data.records[table]) sql.run(...keys.map((k) => row[k]))
    }
  })
}
