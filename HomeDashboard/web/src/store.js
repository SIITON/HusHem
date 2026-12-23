import { ref } from 'vue'
import { api } from './api'
import { initial } from '../../shared/schema'
export const settings = ref(initial()),
  overview = ref({}),
  list = ref({ revision: -1, items: [] })
export const saveState = ref(''),
  offline = ref(false),
  ready = ref(false),
  lastRead = ref(0)
let queue = {},
  timer,
  busy = false,
  epoch = 0
export function clearOwner() {
  epoch++
  settings.value = initial()
  list.value = { revision: -1, items: [] }
  overview.value = {}
  ready.value = false
  queue = {}
  saveState.value = ''
}
export async function syncList() {
  const stamp = epoch
  const result = await api('list', 'GET', undefined, {
    'If-None-Match': '"list-' + list.value.revision + '"',
  })
  if (result && stamp === epoch && result.revision >= list.value.revision) list.value = result
}
export async function refresh(tv, withList, visible = [], device = 'desktop') {
  const stamp = epoch
  try {
    const data = await api(
      (tv ? 'tv' : 'overview') + '?visible=' + visible.join(',') + '&layout=' + device,
    )
    if (stamp !== epoch) return
    overview.value = data
    if (
      !tv &&
      !busy &&
      !Object.keys(queue).length &&
      data.settings.revision >= (settings.value.revision ?? 0)
    )
      settings.value = data.settings
    ready.value = true
    lastRead.value = Date.now()
    if (!tv && withList) await syncList()
    offline.value = false
  } catch {
    if (stamp === epoch) offline.value = true
  }
}
export function change(patch, immediate = true) {
  Object.assign(settings.value, patch)
  Object.assign(queue, patch)
  saveState.value = 'Sparar…'
  clearTimeout(timer)
  if (immediate) flush()
  else timer = setTimeout(flush, 450)
}
export const newer = ref(null)
export async function flush() {
  if (!Object.keys(queue).length || busy || newer.value) return
  const patch = queue,
    stamp = epoch
  queue = {}
  busy = true
  try {
    const result = await api('settings', 'PATCH', { ...patch, revision: settings.value.revision })
    if (stamp === epoch) {
      settings.value = { ...result, ...queue }
      saveState.value = 'Sparat'
    }
  } catch (e) {
    if (stamp === epoch) {
      queue = { ...patch, ...queue }
      newer.value = e.current || null
      saveState.value = e.current
        ? 'Ändrat på en annan enhet. Ditt utkast finns kvar.'
        : e.status === 400
          ? e.message
          : 'Kunde inte spara.'
    }
    return
  } finally {
    busy = false
  }
  if (Object.keys(queue).length) flush()
}
export function resolveDraft(keep) {
  if (newer.value) {
    if (!keep) queue = {}
    settings.value = { ...newer.value, ...queue }
    newer.value = null
    saveState.value = ''
  }
  flush()
}
