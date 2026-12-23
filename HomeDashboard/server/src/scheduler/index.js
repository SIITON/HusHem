import { feeds } from './feeds.js'
import { minute } from '../../../shared/health.js'
import { monitor } from '../db/health.js'
import { healthAdapters } from '../adapters/http.js'

export function schedule(store, env, options = {}) {
  const { now = Date.now, automatic = true } = options
  const external = feeds(store, options, enqueue, now, env)
  const probes = healthAdapters(env),
    history = monitor(store)
  history.prune(now())
  const jobs = new Map(),
    queue = [],
    cache = new Map()
  let running = 0,
    stopped = false
  const controller = new AbortController()
  function pump() {
    while (!stopped && queue.length && running < 3) {
      running++
      const { id, run, finish } = queue.shift()
      run(controller.signal)
        .catch(() => console.error('Bakgrundskontroll misslyckades.'))
        .finally(() => {
          running--
          jobs.delete(id)
          finish()
          pump()
        })
    }
  }
  function enqueue(id, run) {
    if (stopped || jobs.has(id)) return jobs.get(id)
    let finish
    jobs.set(
      id,
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    queue.push({ id, run, finish })
    pump()
    return jobs.get(id)
  }
  const enabled = (id) => store.settings().sources[id]?.enabled === true
  function probe(provider) {
    const { id } = provider
    const at = Math.floor(now() / minute) * minute
    if (!enabled(id) || history.current(id)?.at >= at || cache.get(id)?.next > now()) return
    return enqueue(id, async (signal) => {
      const start = performance.now()
      let result = 'ok'
      try {
        await provider.fetch(signal)
      } catch (e) {
        result = e.reason || 'unreachable'
        if (e.retry) cache.set(id, { next: now() + e.retry })
      }
      if (!signal.aborted && enabled(id))
        history.record(id, at, result, Math.round(performance.now() - start))
    })
  }
  function health(days) {
    return probes.map(({ id, name }) => {
      const s = history.current(id)
      const status = !enabled(id) ? 'paused' : !s || now() - s.at >= 2 * minute ? 'unknown' : s.status
      return {
        id,
        name,
        status,
        at: s?.at,
        lastSuccess: s?.lastSuccess,
        result: s?.result,
        ms: s?.ms,
        ...(days ? history.report(id, now(), days) : {}),
      }
    })
  }
  function tick() {
    external.read(false, ['weather'])
    return Promise.all(probes.map(probe))
  }
  function refresh(id) {
    if (external.refresh(id)) return true
    const provider = probes.find((p) => p.id === id)
    if (!provider || !enabled(id)) return false
    probe(provider)
    return true
  }
  let lastPrune = now()
  let timer
  function loop() {
    if (now() - lastPrune >= 86400000) {
      history.prune(now())
      lastPrune = now()
    }
    tick()
    timer = setTimeout(loop, minute - (now() % minute) + Math.random() * 2000).unref()
  }
  if (automatic) timer = setTimeout(loop, 500 + Math.random() * 1800).unref()
  async function close() {
    stopped = true
    clearTimeout(timer)
    controller.abort()
    for (const job of queue.splice(0)) job.finish()
    await Promise.all(jobs.values())
  }
  return { external, health, tick, close, refresh, now }
}
