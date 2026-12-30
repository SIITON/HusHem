import { chessAdapter } from '../adapters/chess.js'
import { morning } from '../adapters/morning.js'
import { minute } from '../../../shared/health.js'
import { routeBoard, windowOpen } from '../../../shared/morning.js'

export function feeds(store, options, enqueue, now, env) {
  const providers = morning(options.get)
  providers.chess = chessAdapter(env, options.get)
  const intervals = { chess: 5 * minute, sites: 30 * minute, weather: 30 * minute, commute: minute }
  const memory = new Map()
  function start(id, config, cacheId = id) {
    const key = JSON.stringify(config)
    const previous = memory.get(cacheId)
    if (previous?.key === key && previous.next > now()) return
    if (previous?.limitedUntil > now()) return
    return enqueue(cacheId, async (signal) => {
      const state = previous?.key === key ? previous : { key, failures: 0 }
      state.lastAttemptAt = now()
      state.status = 'loading'
      state.next = now() + intervals[id]
      memory.set(cacheId, state)
      try {
        const data = await providers[id](config, signal)
        if (signal.aborted) return
        Object.assign(state, {
          data,
          lastSuccessAt: now(),
          asOf: id === 'chess' ? data.asOf : now(),
          status: 'ok',
          failures: 0,
        })
      } catch (e) {
        state.status = e.reason || 'invalid'
        if (id === 'chess') delete state.data
        state.limitedUntil = now() + (e.retry || 0)
        state.next = Math.max(
          state.limitedUntil,
          now() + Math.min(30 * minute, minute * 2 ** state.failures++),
        )
      }
    })
  }
  function routeFeeds(trips, tv, visible) {
    const time = now()
    const configured = new Set(trips.map((s) => 'commute:' + s.site))
    for (const [key, state] of memory) {
      if (key.startsWith('commute:') && !configured.has(key) && state.next <= time) memory.delete(key)
    }
    const routes = []
    for (const s of trips) {
      if ((tv && !s.tv) || !windowOpen(s, time)) continue
      const key = 'commute:' + s.site
      if (visible.includes('commute')) start('commute', s.site, key)
      const state = memory.get(key)
      // No raw station data leaves the server. Failure and expiry are independent per station.
      const board = state?.data && routeBoard(state.data, s, time)
      const options = board?.data.slice(0, 3)
      if (tv) {
        routes.push({
          asOf: state?.asOf,
          status: state?.status || 'loading',
          data: options?.map(({ at, leave, line, mode, timetable, delay, direction }) => ({
            at,
            leave,
            line,
            mode,
            timetable,
            delay,
            direction,
          })),
        })
      } else {
        const { id, label, line, direction, mode, walk, buffer } = s
        routes.push({
          id,
          site: s.site,
          label,
          line,
          direction,
          mode,
          walk,
          buffer,
          hint: board?.hint,
          data: options,
          asOf: state?.asOf,
          status: state?.status || 'loading',
          next: state?.next,
          lastAttemptAt: state?.lastAttemptAt,
          lastSuccessAt: state?.lastSuccessAt,
        })
      }
    }
    if (routes.length) return { routes }
  }
  function read(tv, visible) {
    const { sources } = store.settings()
    const result = {}
    if (sources.commute) {
      const commute = routeFeeds(sources.commute, tv, visible)
      if (commute) result.commute = commute
    }
    const config = sources.weather
    if (config?.enabled && (!tv || config.tv)) {
      if (visible.includes('weather')) start('weather', config)
      const state = memory.get('weather')
      if (!state || state.key !== JSON.stringify(config)) result.weather = { status: 'loading' }
      else {
        const { data, asOf, status, next, lastAttemptAt, lastSuccessAt } = state
        result.weather = tv
          ? { asOf, data: data?.filter((d) => Math.abs(now() - d.at) < 8 * 60 * minute) }
          : { data, asOf, status, next, lastAttemptAt, lastSuccessAt }
      }
    }
    if (!tv && providers.chess && sources.chess?.enabled) {
      if (visible.includes('summary')) start('chess', sources.chess)
      const { data, asOf, status, next, lastAttemptAt, lastSuccessAt } = memory.get('chess') || {}
      result.chess = {
        data,
        asOf,
        status: status || 'loading',
        next,
        lastAttemptAt,
        lastSuccessAt,
        stale: asOf != null && now() - asOf > 60 * minute,
      }
    } else if (!sources.chess?.enabled) memory.delete('chess')
    return result
  }
  function sites() {
    start('sites', {})
    const { data, status } = memory.get('sites') || {}
    return { sites: data, status: status || 'loading' }
  }
  function refresh(id) {
    if (id === 'chess') return !!read(false, ['summary']).chess
    if (!['commute', 'weather'].includes(id)) return false
    return !!read(false, [id])[id]
  }
  return { read, sites, refresh, privateReady: !!providers.chess }
}
