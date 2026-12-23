export const chess = {
  schemaVersion: 1,
  source: 'chess-analyzer',
  asOf: '2026-12-20T14:00:00Z',
  metrics: { unreviewedGames: 3, duePositions: 2 },
  actionPath: '/#/review',
}
export const chessEnv = {
  APP_PASSWORD: 'fixture-access',
  CHESS_INTERNAL_ORIGIN: 'http://127.0.0.1:12222',
  CHESS_SUMMARY_TOKEN: 'fixture-token',
  CHESS_BROWSER_URL: 'http://chess.invalid:7777/#/home',
}
export const now = Date.parse('2026-09-16T07:31:00+02:00')
export const commute = {
  enabled: true,
  tv: true,
  site: 1001,
  label: 'Solbacka',
  line: '40',
  direction: 'Stockholm City',
  start: '06:00',
  end: '09:00',
  days: [1, 2, 3, 4, 5],
  walk: 6,
  buffer: 2,
}
export const weather = { enabled: true, tv: true, lat: 59, lon: 18 }
export const departures = {
  departures: ['37', '39', '42', '49', '57'].map((m, i) => ({
    state: i === 1 ? 'CANCELLED' : 'EXPECTED',
    direction: commute.direction,
    line: { designation: '40' },
    journey: { state: 'EXPECTED' },
    scheduled: '2026-09-16T07:' + m + ':00',
    expected: '2026-09-16T07:' + m + ':00',
  })),
}
export const bus = {
  ...commute,
  id: 'bus',
  mode: 'BUS',
  allDay: false,
  line: '53',
  direction: 'Centrum',
  label: 'Hamntorget',
}
export const boat = { ...bus, id: 'boat', mode: 'SHIP', line: '82', direction: 'Slussen', walk: 4 }
export const other = {
  ...bus,
  id: 'other',
  site: 1002,
  line: '76',
  direction: 'Östra',
  label: 'Parkvägen',
  tv: false,
  walk: 10,
}
function service(route, minute, platform, mode = route.mode) {
  const at = '2026-09-16T07:' + minute + ':00'
  return {
    state: 'EXPECTED',
    journey: { state: 'INPROGRESS' },
    line: { designation: route.line, transport_mode: mode },
    direction: route.direction,
    direction_code: 1,
    stop_point: { designation: platform },
    expected: at,
    scheduled: at,
  }
}
export const harbor = {
  departures: [
    service(bus, 42, 'B'),
    service(boat, 44, '3', 'FERRY'),
    service(bus, 52, 'B'),
    service(boat, 59, '3'),
  ],
}
export const park = { departures: [service(other, 48, 'A'), service(other, 58, 'A')] }
export function hourly(t = now) {
  const time = Array.from({ length: 10 }, (_, i) => Math.floor(t / 3600000) * 3600 + i * 3600)
  return {
    hourly: {
      time,
      temperature_2m: [14, 14, 15, 16, 16, 17, 17, 18, 18, 18],
      wind_speed_10m: time.map(() => 3),
      precipitation_probability: [60, 25, 10, 20, 30, 55, 40, 25, 10, 10],
      precipitation: time.map(() => 0.2),
    },
  }
}
export const fixture = async (url) => {
  if (url.includes('sites?'))
    return [
      { id: 1001, name: 'Solbacka' },
      { id: 1002, name: 'Parkvägen' },
    ]
  if (url.includes('departures')) return departures
  if (url.includes('forecast?')) return hourly()
  throw Error('unrecognized fixture')
}
