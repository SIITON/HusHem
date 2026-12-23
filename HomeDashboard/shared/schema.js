export function check(value, message = 'Kontrollera uppgifterna.') {
  if (!value) throw Object.assign(new Error(message), { status: 400 })
}
export const conflict = (current) => {
  throw Object.assign(new Error('Ändrat på en annan enhet.'), { status: 409, current })
}
export function fields(obj, keys) {
  check(
    obj &&
      Object.getPrototypeOf(obj) === Object.prototype &&
      Object.keys(obj).every((k) => keys.includes(k)),
  )
}
export function string(value, max = 80, required = true) {
  check(
    typeof value === 'string' &&
      value.length <= max &&
      !/[\u0000-\u001f]/.test(value) &&
      (!required || value.trim()),
  )
  return value.trim()
}
export function id(value) {
  check(typeof value === 'string' && /^[a-z0-9_-]{1,64}$/i.test(value))
  return value
}
export function browserUrl(value) {
  const raw = string(value, 1024)
  const msg = 'Ange en http- eller https-adress utan lösenord eller nycklar.'
  check(/^https?:\/\/[^/\\\s]+/i.test(raw) && !/[\s\\]/.test(raw) && URL.canParse(raw), msg)
  const url = new URL(raw)
  check(
    !url.username &&
      !url.password &&
      !/(token|password|api[_-]?key|secret|auth)=/i.test(decodeURIComponentSafe(raw)),
    msg,
  )
  return raw
}
function decodeURIComponentSafe(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    check(false)
  }
}
export const templates = [
  ['cash', 'HusKassan', 8090],
  ['dice', 'Tärningskollen', 8091],
  ['media', 'Jellyfin', 8096],
  ['gym', 'HusGym', 8093],
  ['chess', 'ChessAnalyzer'],
  ['app', 'Egen app'],
]
export const cardNames = {
  commute: 'Avgångar',
  weather: 'Hundpromenad',
  apps: 'Appar',
  shopping: 'Inköpslista',
  health: 'Appstatus',
  summary: 'Schack',
}
export const devices = { desktop: 'Dator', phone: 'Mobil', tv: 'TV' }
export function defaults(device) {
  const cards =
    device === 'tv'
      ? ['commute', 'weather', 'health']
      : device === 'phone'
        ? ['commute', 'apps', 'weather', 'shopping', 'health', 'summary']
        : Object.keys(cardNames)
  return cards.map((id) => ({ id, hidden: false, pinned: false }))
}
export function ordered(layout, device) {
  return (layout || defaults(device))
    .filter((c) => !c.hidden)
    .sort((a, b) => b.pinned - a.pinned)
    .map((c) => c.id)
}
export const modes = {
  ANY: 'Alla färdsätt',
  BUS: 'Buss',
  SHIP: 'Båt',
  TRAIN: 'Tåg',
  METRO: 'Tunnelbana',
  TRAM: 'Spårvagn',
}
export const maxRoutes = 12

// v1 settings and exports contained just one route. Keep its exact schedule and TV choice.
function validateRoutes(value) {
  const legacy = !Array.isArray(value)
  const routes = legacy ? [value] : value
  check(routes.length > 0 && routes.length <= maxRoutes, 'Du kan spara upp till 12 resor.')
  const ids = new Set()
  return routes.map((route) => {
    const keys = [
      'enabled',
      'tv',
      'site',
      'label',
      'line',
      'direction',
      'walk',
      'buffer',
      'start',
      'end',
      'days',
    ]
    fields(route, legacy ? keys : [...keys, 'id', 'mode', 'allDay'])
    const c = legacy ? { ...route, id: 'original', mode: 'ANY', allDay: false } : { ...route }
    check(!ids.has(id(c.id)))
    ids.add(c.id)
    check(typeof c.mode === 'string' && Object.hasOwn(modes, c.mode))
    check(typeof c.enabled === 'boolean' && typeof c.tv === 'boolean' && typeof c.allDay === 'boolean')
    check(Number.isSafeInteger(c.site) && c.site > 0, 'Välj en hållplats.')
    c.label = string(c.label, 60)
    c.line = string(c.line, 12, legacy)
    c.direction = string(c.direction, 60, legacy)
    for (const v of [c.walk, c.buffer]) check(Number.isInteger(v) && v >= 0 && v <= 180)
    for (const v of [c.start, c.end]) check(typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v))
    check(c.allDay || c.start !== c.end, 'Välj olika tider eller hela dagen.')
    check(
      Array.isArray(c.days) &&
        c.days.length > 0 &&
        c.days.length <= 7 &&
        c.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      'Välj minst en veckodag.',
    )
    return c
  })
}
export const initial = () => ({ name: '', shortcuts: [], layouts: {}, sources: {} })
export function validateSettings(value) {
  fields(value, ['name', 'shortcuts', 'layouts', 'sources'])
  const { name, shortcuts, layouts, sources } = value
  check(
    Array.isArray(shortcuts) &&
      shortcuts.length <= 60 &&
      new Set(shortcuts.map((s) => s?.id)).size === shortcuts.length,
  )
  fields(sources, ['cash', 'gym', 'dim', 'commute', 'weather', 'chess'])
  if ('chess' in sources) {
    fields(sources.chess, ['enabled'])
    check(typeof sources.chess.enabled === 'boolean')
  }
  const normalized = { ...sources }
  if ('commute' in sources) normalized.commute = validateRoutes(sources.commute)
  if ('weather' in sources) {
    const c = sources.weather
    fields(c, ['enabled', 'tv', 'lat', 'lon'])
    check(typeof c.enabled === 'boolean' && typeof c.tv === 'boolean')
    check(
      Number.isFinite(c.lat) &&
        Math.abs(c.lat) <= 90 &&
        Number.isFinite(c.lon) &&
        Math.abs(c.lon) <= 180,
    )
    for (const field of ['lat', 'lon'])
      check(c[field] === Number(c[field].toFixed(2)), 'Avrunda till två decimaler.')
  }
  if ('dim' in sources) check(typeof sources.dim === 'boolean')
  for (const key of ['cash', 'gym'])
    if (key in sources) {
      fields(sources[key], ['enabled', 'tv'])
      check(Object.values(sources[key]).every((v) => typeof v === 'boolean'))
    }
  fields(layouts, Object.keys(devices))
  for (const [key, cards] of Object.entries(layouts)) {
    const allowed = defaults(key).map((c) => c.id)
    check(
      Array.isArray(cards) &&
        cards.length === allowed.length &&
        new Set(cards.map((c) => c?.id)).size === cards.length,
    )
    for (const c of cards) {
      fields(c, ['id', 'hidden', 'pinned'])
      check(allowed.includes(c.id) && typeof c.hidden === 'boolean' && typeof c.pinned === 'boolean')
    }
  }
  return {
    name: string(name, 40, false),
    layouts,
    sources: normalized,
    shortcuts: shortcuts.map((s) => {
      fields(s, ['id', 'name', 'url', 'icon'])
      check(templates.some(([icon]) => icon === s.icon))
      return { id: id(s.id), name: string(s.name, 40), url: browserUrl(s.url), icon: s.icon }
    }),
  }
}
export function item(value) {
  const { name, quantity = '', category = '', done = false, archived = false } = value
  check(typeof done === 'boolean' && typeof archived === 'boolean' && (!archived || done))
  return {
    name: string(name, 120),
    quantity: string(quantity, 50, false),
    category: string(category, 50, false),
    done,
    archived,
  }
}
