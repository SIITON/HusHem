import { chessAdapter } from '../adapters/chess.js'
import { morning } from '../adapters/morning.js'
import { minute } from '../../../shared/health.js'
import { windowOpen } from '../../../shared/morning.js'

export function feeds(store, options, enqueue, now, env) {
  const providers = morning(options.get)
  providers.chess = chessAdapter(env, options.get)
  const intervals = { chess: 5 * minute, sites: 30 * minute, weather: 30 * minute, commute: minute }
  const memory = new Map()
  function start(id, config) {
    const key = JSON.stringify(config)
    const previous = memory.get(id)
    if (previous?.key === key && previous.next > now()) return
    if (previous?.limitedUntil > now()) return
    return enqueue(id, async (signal) => {
      const state = previous?.key === key ? previous : { key, failures: 0 }
      state.lastAttemptAt = now()
      state.status = 'loading'
      state.next = now() + intervals[id]
      memory.set(id, state)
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
  function read(tv, visible) {
    const { sources } = store.settings()
    const result = {}
    for (const id of ['commute', 'weather']) {
      const config = sources[id]
      if (!config?.enabled || (tv && !config.tv) || (id === 'commute' && !windowOpen(config, now())))
        continue
      if (visible.includes(id)) start(id, config)
      const state = memory.get(id)
      if (!state || state.key !== JSON.stringify(config)) {
        result[id] = { status: 'loading' }
        continue
      }
      const { data, asOf, status, next, lastAttemptAt, lastSuccessAt } = state
      if (!tv) result[id] = { data, asOf, status, next, lastAttemptAt, lastSuccessAt }
      else if (id === 'commute') {
        result[id] = {
          asOf,
          line: config.line,
          data: data
            ?.filter((d) => d.leave >= now())
            .slice(0, 3)
            .map(({ at, leave, timetable, delay, direction }) => ({
              at,
              leave,
              timetable,
              delay,
              direction,
            })),
        }
      } else result[id] = { asOf, data: data?.filter((d) => Math.abs(now() - d.at) < 8 * 60 * minute) }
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
