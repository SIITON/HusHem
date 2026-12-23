import { minute, day, summarize, transition } from '../../../shared/health.js'
export const healthMigration = `
CREATE TABLE source_state (source TEXT PRIMARY KEY, at INTEGER, status TEXT, failures INTEGER,
  lastSuccess INTEGER, result TEXT, ms INTEGER);
CREATE TABLE health_samples (source TEXT NOT NULL, at INTEGER NOT NULL, result TEXT NOT NULL,
  ms INTEGER NOT NULL, PRIMARY KEY(source,at));
CREATE TABLE health_daily (source TEXT NOT NULL, date TEXT NOT NULL, samples INTEGER NOT NULL,
  successes INTEGER NOT NULL, PRIMARY KEY(source,date));
CREATE TABLE status_events (source TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL,
  PRIMARY KEY(source,at));`
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' })
export function monitor({ db, transaction }) {
  const current = (source) => db.prepare('SELECT * FROM source_state WHERE source=?').get(source)
  function prune(at) {
    db.prepare('DELETE FROM health_samples WHERE at<?').run(at - 14 * day)
    db.prepare('DELETE FROM health_daily WHERE date<?').run(localDate.format(at - 365 * day))
    db.prepare('DELETE FROM status_events WHERE at<?').run(at - 365 * day)
  }
  function record(source, at, result, ms) {
    transaction(() => {
      const previous = current(source)
      if (previous?.at >= at) return
      const ok = result === 'ok'
      const { failures, status } = transition(previous, ok, at)
      db.prepare('INSERT INTO health_samples VALUES(?,?,?,?)').run(source, at, result, ms)
      db.prepare('INSERT OR REPLACE INTO source_state VALUES(?,?,?,?,?,?,?)').run(
        source,
        at,
        status,
        failures,
        ok ? at : (previous?.lastSuccess ?? null),
        result,
        ms,
      )
      if (status !== previous?.status || at - previous.at > minute)
        db.prepare('INSERT INTO status_events VALUES(?,?,?)').run(source, at, status)
      db.prepare(
        `INSERT INTO health_daily VALUES(?,?,1,?)
       ON CONFLICT(source,date) DO UPDATE SET samples=samples+1,successes=successes+excluded.successes`,
      ).run(source, localDate.format(at), Number(ok))
      if (!previous || localDate.format(at) !== localDate.format(previous.at)) {
        prune(at)
      }
    })
  }
  function report(source, now, days) {
    const end = Math.floor(now / minute) * minute + minute,
      start = end - days * day
    const rows = db
      .prepare('SELECT * FROM health_samples WHERE source=? AND at>=? AND at<? ORDER BY at')
      .all(source, start, end)
    const trend = Array.from({ length: 28 }, (_, i) => {
      const section = rows.filter((r) => Math.floor(((r.at - start) * 28) / (end - start)) === i)
      return section.length ? section.filter((r) => r.result === 'ok').length / section.length : null
    })
    return { ...summarize(rows, start, end), trend }
  }
  return { current, record, report, prune }
}
