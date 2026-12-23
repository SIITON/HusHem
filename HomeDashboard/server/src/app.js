import { exportData, validate, restore } from './db/portable.js'
import { schedule } from './scheduler/index.js'
import express from 'express'
import { createHash, timingSafeEqual } from 'node:crypto'
import { resolve } from 'node:path'
import { openStore } from './db/store.js'
import { check, ordered } from '../../shared/schema.js'

const digest = (value) => createHash('sha256').update(value).digest()
export function createApp(dir, env = {}, options = {}) {
  const app = express(),
    store = openStore(dir)
  let workers = schedule(store, env, options),
    restoring = false,
    closing = false
  const dist = resolve(import.meta.dirname, '../../web/dist')
  app.disable('x-powered-by')
  app.set('etag', false)
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    })
    next()
  })
  app.get('/api/health', (_, res) => res.json({ ok: true }))
  if (env.APP_PASSWORD) {
    const expected = digest(env.APP_PASSWORD)
    app.use((req, res, next) => {
      const header = req.get('authorization') || ''
      const pair = Buffer.from(header.slice(6), 'base64').toString()
      if (
        /^Basic /i.test(header) &&
        pair.includes(':') &&
        timingSafeEqual(expected, digest(pair.slice(pair.indexOf(':') + 1)))
      )
        return next()
      res
        .set('WWW-Authenticate', 'Basic realm="Hemma", charset="UTF-8"')
        .status(401)
        .json({ error: 'Logga in.' })
    })
  }
  app.use(
    '/api',
    (req, res, next) => {
      if (!['GET', 'HEAD'].includes(req.method)) {
        const origin = req.get('origin')
        const expected = env.APP_ORIGIN || req.protocol + '://' + req.get('host')
        if ((origin && origin !== expected) || req.get('sec-fetch-site') === 'cross-site')
          return res.status(403).json({ error: 'Fel ursprung.' })
        check(req.is('application/json'))
      }
      next()
    },
    express.json({ limit: '16mb' }),
  )
  app.use('/api', (_, res, next) =>
    restoring ? res.status(503).json({ error: 'Återställning pågår.' }) : next(),
  )
  app.get('/api/export', (_, res) => {
    res.attachment('hemma-' + new Date().toISOString().slice(0, 10) + '.json').json(exportData(store))
  })
  app.post('/api/import', async (req, res, next) => {
    try {
      const data = validate(req.body)
      check(
        !data.settings.sources.chess?.enabled || workers.external.privateReady,
        'Konfigurera ägarinloggning och schack först.',
      )
      restoring = true
      try {
        await workers.close()
        restore(store, data)
      } finally {
        if (!closing) workers = schedule(store, env, options)
        restoring = false
      }
      res.json({ ok: true })
    } catch (error) {
      next(error)
    }
  })
  const visible = (req, tv = false) => {
    const device = tv ? 'tv' : req.query.layout === 'phone' ? 'phone' : 'desktop'
    const allowed = ordered(store.settings().layouts[device], device)
    return String(req.query.visible || '')
      .split(',')
      .filter((id) => allowed.includes(id))
  }
  app.post('/api/sites', (_, res) => res.json(workers.external.sites()))
  app.get('/api/overview', (req, res) =>
    res.json({
      now: workers.now(),
      ...workers.external.read(false, visible(req)),
      privateReady: workers.external.privateReady,
      health: workers.health(),
      version: '1.0.0',
      settings: store.settings(),
      listRevision: store.state().listRevision,
    }),
  )
  app.get('/api/history', (req, res) => {
    const days = Number(req.query.days ?? 7)
    check(Number.isInteger(days) && days >= 1 && days <= 14)
    res.json({ days, health: workers.health(days) })
  })
  app.get('/api/tv', (req, res) => {
    const { layouts, sources } = store.settings()
    const health = workers
      .health()
      .filter((s) => sources[s.id]?.tv && s.status !== 'paused')
      .map(({ name, status }) => ({ name, status }))
    res.json({
      now: workers.now(),
      ...workers.external.read(true, visible(req, true)),
      layout: layouts.tv,
      dim: !!sources.dim,
      health,
    })
  })
  app.post('/api/sources/:id/refresh', (req, res) => {
    if (!workers.refresh(req.params.id)) return res.status(404).json({ error: 'Källan är inte aktiv.' })
    res.status(202).json({ ok: true })
  })
  app.get('/api/settings', (_, res) => res.json(store.settings()))
  app.patch('/api/settings', (req, res) => {
    if (req.body?.sources?.chess?.enabled)
      check(workers.external.privateReady, 'Konfigurera ägarinloggning och schack först.')
    res.json(store.patch(req.body))
  })
  app.get('/api/list', (req, res) => {
    const all = req.query.archive === '1'
    const tag = (all ? '"archive-' : '"list-') + store.state().listRevision + '"'
    res.set('ETag', tag)
    if (req.get('If-None-Match') === tag) return res.status(304).end()
    res.json(store.list(all))
  })
  app.put('/api/list/:id', (req, res) => res.json(store.put(req.params.id, req.body)))
  app.use('/api', (_, res) => res.status(404).json({ error: 'Okänd adress.' }))
  app.use(express.static(dist, { index: false }))
  app.get('*', (_, res) => res.sendFile(resolve(dist, 'index.html')))
  app.use((err, req, res, next) => {
    const status = err.status || 500
    res
      .status(status)
      .json({
        error: status >= 500 ? 'Serverfel.' : err.type ? 'Felaktig begäran.' : err.message,
        current: err.current,
      })
  })
  const timer = setInterval(() => {
    try {
      store.backup()
    } catch {
      console.error('Säkerhetskopiering misslyckades.')
    }
  }, 86400000).unref()
  return {
    app,
    store,
    get workers() {
      return workers
    },
    async close() {
      closing = true
      clearInterval(timer)
      await workers.close()
      store.db.close()
    },
  }
}
