import { origin, request, fault } from './http.js'
import { browserUrl } from '../../../shared/schema.js'
import { instant } from '../../../shared/morning.js'

function exact(value, keys) {
  return (
    value &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  )
}
export function normalizeChess(body, browser) {
  if (
    !exact(body, ['schemaVersion', 'source', 'asOf', 'metrics', 'actionPath']) ||
    body.schemaVersion !== 1 ||
    body.source !== 'chess-analyzer' ||
    body.actionPath !== '/#/review' ||
    !exact(body.metrics, ['unreviewedGames', 'duePositions']) ||
    !Object.values(body.metrics).every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 1000000) ||
    !/(?:Z|[+-]\d\d:\d\d)$/.test(body.asOf) ||
    instant(body.asOf) === null
  )
    throw fault('invalid')
  return {
    asOf: instant(body.asOf),
    metrics: body.metrics,
    href: new URL(body.actionPath, browser).href,
  }
}
export function chessAdapter(env, get = request) {
  const token = env.CHESS_SUMMARY_TOKEN
  if (!env.APP_PASSWORD || !token || !env.CHESS_BROWSER_URL || !env.CHESS_INTERNAL_ORIGIN) return
  const endpoint = origin(env.CHESS_INTERNAL_ORIGIN) + '/api/dashboard/v1/summary'
  const browser = browserUrl(env.CHESS_BROWSER_URL)
  return async (_, signal) => normalizeChess(await get(endpoint, { token, signal }), browser)
}
