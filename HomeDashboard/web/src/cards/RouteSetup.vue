<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { MapPin, Plus, Copy, Pencil, Trash2, TrainFront, Pause, Play, Tv } from '@lucide/vue'
import { api, uid } from '../api'
import { settings, change, saveState, overview } from '../store'
import { clock, slForecastMinutes } from '../../../shared/morning'
import { maxRoutes, modes, validateSettings } from '../../../shared/schema'
import TransportIcon from './TransportIcon.vue'

const routes = computed(() => settings.value.sources.commute || [])
const days = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön']
const draft = ref(null),
  editor = ref(),
  search = ref(''),
  sites = ref([]),
  loading = ref(false),
  error = ref('')
const matches = computed(() =>
  sites.value
    .filter(
      (s) =>
        s.name.toLowerCase().includes(search.value.trim().toLowerCase()) ||
        String(s.id) === search.value.trim(),
    )
    .slice(0, 20),
)
const saved = computed(() => routes.value.find((s) => s.id === draft.value?.id))
const hint = computed(() => {
  const s = saved.value
  if (!s || s.site !== draft.value.site || s.mode !== draft.value.mode) return
  const feed = overview.value.commute?.routes.find((r) => r.id === s.id)
  if (!feed?.hint || overview.value.now - feed.asOf >= 120000) return
  if (feed.hint.reason !== 'line' && s.line !== draft.value.line) return
  return feed.hint
})
onMounted(() => {
  const id = location.hash.match(/^#\/installningar\/resor\/([a-z0-9_-]+)$/i)?.[1]
  const route = routes.value.find((s) => s.id === id)
  if (route) {
    history.replaceState(history.state, '', '#/installningar/resor')
    open(route)
  }
})
const summary = (s) =>
  (s.days.length === 7 ? 'Alla dagar' : s.days.map((n) => days[(n + 6) % 7]).join(', ')) +
  ' · ' +
  (s.allDay ? 'Hela dagen' : s.start + '–' + s.end)
let active = true,
  original
onUnmounted(() => (active = false))
function cancel() {
  draft.value = null
  error.value = ''
  search.value = ''
}
async function open(s, copy = false) {
  cancel()
  original = s && !copy ? JSON.stringify(s) : null
  draft.value = s
    ? {
        ...s,
        days: [...s.days],
        ...(copy ? { id: uid(), line: '', direction: '', mode: 'ANY', tv: false, enabled: true } : {}),
      }
    : {
        id: uid(),
        enabled: true,
        tv: false,
        site: null,
        label: '',
        mode: 'ANY',
        line: '',
        direction: '',
        walk: 6,
        buffer: 2,
        days: [1, 2, 3, 4, 5],
        allDay: false,
        start: '06:00',
        end: '09:00',
      }
  await nextTick()
  editor.value?.focus({ preventScroll: true })
  editor.value?.scrollIntoView({ block: 'nearest' })
}
function selectSite(s) {
  Object.assign(draft.value, { site: s.id, label: s.name.slice(0, 60) })
  search.value = ''
}
async function getSites() {
  loading.value = true
  error.value = ''
  try {
    while (active) {
      const res = await api('sites', 'POST', {})
      if (res.sites) {
        sites.value = res.sites
        break
      }
      if (res.status !== 'loading') throw Error()
      await new Promise((resolve) => setTimeout(resolve, 900))
    }
  } catch {
    error.value = 'Hållplatserna kunde inte hämtas. Försök igen senare.'
  } finally {
    loading.value = false
  }
}
function persist(trips) {
  const { revision, ...current } = settings.value
  const sources = { ...current.sources }
  if (trips.length) sources.commute = trips
  else delete sources.commute
  try {
    const valid = validateSettings({ ...current, sources })
    change({ sources: valid.sources })
    return true
  } catch (e) {
    error.value = e.message
    return false
  }
}
function save() {
  const s = draft.value
  if (!s.site) {
    error.value = 'Välj en hållplats.'
    return
  }
  if (original && original !== JSON.stringify(saved.value)) {
    error.value =
      'Resan har ändrats på en annan enhet. Ditt utkast finns kvar. Avbryt för att läsa in ändringen.'
    return
  }
  const next = routes.value.filter((r) => r.id !== s.id)
  if (
    next.some(
      (r) =>
        r.site === s.site &&
        r.mode === s.mode &&
        r.line === s.line &&
        r.direction === s.direction &&
        r.allDay === s.allDay &&
        (r.allDay || (r.start === s.start && r.end === s.end)) &&
        r.days.length === s.days.length &&
        r.days.every((d) => s.days.includes(d)) &&
        r.walk === s.walk &&
        r.buffer === s.buffer,
    )
  ) {
    error.value = 'Den resan finns redan.'
    return
  }
  if (persist(saved.value ? routes.value.map((r) => (r.id === s.id ? s : r)) : [...routes.value, s]))
    cancel()
}
function remove(s) {
  if (confirm('Ta bort ' + s.label + ' ' + s.line + ' från dina resor?'))
    persist(routes.value.filter((r) => r.id !== s.id))
}
</script>
<template>
  <section id="resor" class="card route-setup">
    <div class="row">
      <TrainFront />
      <h2>Resor med SL</h2>
      <small class="push" role="status">{{ saveState }}</small>
    </div>
    <p>
      Jämför när du behöver gå till olika hållplatser. Välj <strong>Samma hållplats</strong> för att
      lägga till en annan linje eller ett annat färdsätt.
    </p>
    <article v-for="s in routes" :key="s.id" class="saved-route">
      <span class="glyph" :class="{ media: s.mode === 'SHIP' }"><TransportIcon :mode="s.mode" /></span>
      <div class="route-info">
        <strong
          >{{ s.label }} · {{ modes[s.mode] }} {{ s.line }}
          {{ s.direction ? 'mot ' + s.direction : '' }}</strong
        >
        <small
          >{{ s.enabled ? summary(s) : 'Pausad' }} · {{ s.walk }} min gång · {{ s.buffer }} min marginal
          {{ s.tv ? ' · TV' : '' }}</small
        >
      </div>
      <div class="route-actions" v-if="!draft">
        <button :disabled="routes.length >= maxRoutes" @click="open(s, true)">
          <Copy />Samma hållplats
        </button>
        <button
          class="icon"
          :title="s.enabled ? 'Pausa' : 'Aktivera'"
          :aria-label="(s.enabled ? 'Pausa ' : 'Aktivera ') + s.label + ' ' + s.line"
          @click="persist(routes.map((r) => (r.id === s.id ? { ...r, enabled: !r.enabled } : r)))"
        >
          <Pause v-if="s.enabled" /><Play v-else />
        </button>
        <button
          class="icon"
          title="Redigera"
          :aria-label="'Redigera ' + s.label + ' ' + s.line"
          @click="open(s)"
        >
          <Pencil />
        </button>
        <button
          class="icon"
          title="Ta bort"
          :aria-label="'Ta bort ' + s.label + ' ' + s.line"
          @click="remove(s)"
        >
          <Trash2 />
        </button>
      </div>
    </article>
    <button v-if="!draft && routes.length < maxRoutes" @click="open()" class="primary">
      <Plus /> Lägg till resa
    </button>
    <form v-if="draft" ref="editor" tabindex="-1" class="editor" @submit.prevent="save">
      <div class="row">
        <MapPin />
        <h3>{{ saved ? 'Redigera resa' : 'Ny resa' }}</h3>
        <button type="button" class="push" @click="cancel">Avbryt</button>
      </div>
      <p>
        Registrera ett konto på
        <a href="https://www.trafiklab.se/" target="_blank" rel="noreferrer">Trafiklab.se</a> och godkänn
        <a href="https://www.trafiklab.se/api/other-apis/sl/licence/" target="_blank" rel="noreferrer"
          >SL:s villkor</a
        >
        innan du hämtar hållplatser. Ingen API-nyckel krävs. Sökningen sker lokalt. Aktiva resor skickar
        hållplats-ID till SL.
      </p>
      <div class="row wrap stops">
        <strong v-if="draft.site">{{ draft.label }} · {{ draft.site }}</strong>
        <button type="button" v-if="!sites.length" :disabled="loading" @click="getSites">
          {{ loading ? 'Hämtar…' : draft.site ? 'Byt hållplats' : 'Hämta hållplatser' }}
        </button>
        <label v-else
          >Sök hållplats<input
            type="search"
            v-model="search"
            placeholder="Namn eller hållplats-ID"
            @keydown.enter.prevent
        /></label>
      </div>
      <div v-if="search && sites.length" class="results">
        <button v-for="s in matches" type="button" :key="s.id" @click="selectSite(s)">
          {{ s.name }} · {{ s.id }}</button
        ><span v-if="!matches.length">Ingen träff</span>
      </div>
      <template v-if="draft.site">
        <div class="row wrap">
          <label>Namn på kortet<input v-model.trim="draft.label" maxlength="60" required /></label>
          <label
            >Färdsätt<select v-model="draft.mode">
              <option v-for="(label, id) in modes" :value="id" :key="id">{{ label }}</option>
            </select></label
          >
          <label
            >Linje<input v-model.trim="draft.line" maxlength="12" placeholder="Alla linjer"
          /></label>
          <label
            >Riktning<input v-model.trim="draft.direction" maxlength="60" placeholder="Alla riktningar"
          /></label>
        </div>
        <p class="muted">
          Lämna linje och riktning tomma för alla avgångar. Ange slutstation, riktningskod eller en plats
          som SL anger som via.
        </p>
        <div v-if="hint" class="help">
          <template v-if="hint.reason === 'direction' || hint.reason === 'line'">
            <strong>{{
              hint.reason === 'direction'
                ? 'Riktningen finns inte bland de närmaste avgångarna.'
                : 'Linjen finns inte bland de närmaste avgångarna.'
            }}</strong>
            <p v-if="hint.reason === 'direction'">
              SL visar oftast slutstationen. Om du ska gå av tidigare, välj rätt slutstation för resan.
            </p>
            <p v-if="hint.choices.length">Förslag från SL</p>
            <div class="row wrap">
              <button
                type="button"
                v-for="value in hint.choices"
                :key="value"
                :aria-pressed="draft[hint.reason] === value"
                @click="draft[hint.reason] = value"
              >
                {{ value }}
              </button>
              <button type="button" :aria-pressed="!draft[hint.reason]" @click="draft[hint.reason] = ''">
                {{ hint.reason === 'direction' ? 'Alla riktningar' : 'Alla linjer' }}
              </button>
            </div>
          </template>
          <template v-else-if="hint.reason === 'walk'"
            >Avgången {{ clock(hint.at) }} är för nära i tid för din gångtid och marginal. SL visar inga
            senare avgångar som du hinner med.</template
          >
          <template v-else
            >SL visar inga avgångar för valt färdsätt inom {{ slForecastMinutes / 60 }} timmar.
            Kontrollera hållplatsens ID, särskilt om bryggan har ett eget ID.</template
          >
        </div>
        <div class="numbers">
          <label
            >Gångtid (min)<input type="number" v-model="draft.walk" min="0" max="180" required
          /></label>
          <label
            >Marginal (min)<input type="number" v-model="draft.buffer" min="0" max="180" required
          /></label>
          <template v-if="!draft.allDay">
            <label>Från<input type="time" v-model="draft.start" required /></label>
            <label>Till<input type="time" v-model="draft.end" required /></label>
          </template>
        </div>
        <label class="inline"><input type="checkbox" v-model="draft.allDay" /> Hela dagen</label>
        <div class="week" role="group" aria-label="Veckodagar">
          <label v-for="(d, i) in days" :key="d"
            ><input type="checkbox" v-model="draft.days" :value="(i + 1) % 7" /><span>{{
              d
            }}</span></label
          >
        </div>
        <label class="inline"
          ><input type="checkbox" v-model="draft.tv" /> Visa avgångar på TV <Tv
        /></label>
        <button class="primary">{{ saved ? 'Spara ändringar' : 'Aktivera resa' }}</button>
      </template>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <small class="provider"
      >Avgångarna bygger på information från
      <a href="https://www.trafiklab.se/" target="_blank" rel="noreferrer">Trafiklab.se</a>.</small
    >
  </section>
</template>
<style scoped>
.help {
  margin: 12px 0 18px;
  padding: 14px;
  border-radius: 14px;
  background: white;
  font-size: 14px;
}
.help button {
  background: var(--mint);
  min-height: 44px;
  padding: 0 12px;
}
.help button[aria-pressed='true'] {
  background: var(--teal);
  color: white;
}
.provider {
  margin-top: 14px;
}
.provider a {
  min-height: 0;
  text-decoration: underline;
}
.route-setup {
  scroll-margin: 20px;
}
.saved-route,
.route-actions,
.week,
.stops {
  display: flex;
  align-items: center;
}
.saved-route {
  gap: 14px;
  flex-wrap: wrap;
  padding: 16px 0;
  border-top: 1px solid var(--line);
}
.route-actions {
  gap: 4px;
}
.route-info {
  flex: 1 1 270px;
}
.route-info small {
  margin-top: 5px;
}
.route-actions button:first-child {
  padding-right: 10px;
}
.editor {
  background: #f1f6f2;
  border-radius: 20px;
  padding: 20px;
  scroll-margin: 24px;
}
.editor:focus {
  outline: none;
}
.editor p {
  max-width: 90ch;
}
.editor p a {
  min-height: 0;
  font-size: inherit;
  text-decoration: underline;
}
.editor h3 {
  font-size: 20px;
}
.results {
  display: grid;
  max-height: 210px;
  overflow: auto;
  background: white;
  border-radius: 12px;
  padding: 0 12px;
}
.results button {
  justify-content: start;
}
.results button + button {
  border-top: 1px solid var(--line);
}
.numbers {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}
.week {
  gap: 4px;
  max-width: 480px;
}
.week label {
  position: relative;
  cursor: pointer;
}
.week span {
  border-radius: 11px;
  text-align: center;
  padding: 14px 0;
  background: white;
}
.week input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
  margin: 0;
}
.week input:checked + span {
  background: var(--teal);
  color: white;
}
.week input:focus-visible + span {
  outline: 3px solid #2279bc;
  outline-offset: 2px;
}
@media (max-width: 759px) {
  .saved-route {
    gap: 8px;
  }
  .route-info {
    flex-basis: 70%;
  }
  .route-actions {
    width: 100%;
    gap: 0;
    justify-content: space-between;
  }
  .route-actions button:first-child {
    font-size: 12px;
    padding: 0;
  }
  .numbers {
    grid-template-columns: 1fr 1fr;
  }
  .editor {
    margin: 0 -8px;
    padding: 14px;
  }
  .week {
    font-size: 12px;
  }
  .week span {
    font-size: 12px;
  }
}
</style>
