<script setup>
import { computed, ref, onMounted, nextTick } from 'vue'
import Backup from './cards/Backup.vue'
import Chess from './cards/Chess.vue'
import Train from './cards/Train.vue'
import Weather from './cards/Weather.vue'
import MorningSetup from './cards/MorningSetup.vue'
import Layouts from './cards/Layouts.vue'
import TV from './cards/TV.vue'
import Health from './cards/Health.vue'
import { ordered } from '../../shared/schema'
import './cards/layout.css'
import {
  Eye,
  EyeOff,
  History,
  Tv,
  House,
  ShoppingBasket,
  Settings,
  RefreshCw,
  ArrowRight,
} from '@lucide/vue'
import Apps from './cards/Apps.vue'
import Shopping from './cards/Shopping.vue'
import {
  settings,
  refresh,
  flush,
  change,
  saveState,
  newer,
  resolveDraft,
  ready,
  offline,
  lastRead,
  overview,
  clearOwner,
} from './store'
const tabs = [
  ['idag', 'Idag', House],
  ['lista', 'Lista', ShoppingBasket],
  ['historik', 'Historik', History],
  ['installningar', 'Inställningar', Settings],
]
const readRoute = () => location.hash.split('/')[1] || 'idag'
const route = ref(readRoute())
const privacy = ref(false)
const device = ref(innerWidth < 760 ? 'phone' : 'desktop')
window.addEventListener('resize', () => (device.value = innerWidth < 760 ? 'phone' : 'desktop'))
const cards = computed(() => {
  const saved = settings.value.layouts[device.value]
  if (saved || overview.value.commute) return ordered(saved, device.value)
  if (welcome.value || !settings.value.name)
    return ['commute', 'shopping', 'apps', 'weather', 'health', 'summary']
  const order = ['commute', 'shopping', 'weather', 'health', 'apps', 'summary']
  if (overview.value.weather) return ['commute', 'shopping', 'weather', 'apps', 'health', 'summary']
  return order
})
const connected = computed(() => overview.value.health?.some((s) => s.status !== 'paused'))
const now = ref(Date.now())
const updateClock = () =>
  (now.value = (overview.value.now || lastRead.value) + Date.now() - lastRead.value)
const format = (t, options) =>
  new Date(t).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', ...options })
const time = (t) => format(t, { hour: '2-digit', minute: '2-digit' })
const greeting = computed(() => {
  const h = +time(now.value).slice(0, 2)
  return h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 17 ? 'God dag' : 'God kväll'
})
const welcome = ref()
let timer,
  cycle = 0
async function load() {
  clearTimeout(timer)
  if (document.hidden) return
  const current = ++cycle
  updateClock()
  const tv = route.value === 'tv'
  const visible = tv ? ordered(overview.value.layout, 'tv') : route.value === 'idag' ? cards.value : []
  await refresh(tv, ['idag', 'lista'].includes(route.value), visible, device.value)
  if (current !== cycle) return
  updateClock()
  if (ready.value && welcome.value === undefined) welcome.value = !settings.value.name
  timer = setTimeout(load, 5000)
}
onMounted(() => {
  if (!location.hash) history.replaceState(null, '', '#/idag')
  window.addEventListener('hashchange', () => {
    flush()
    if (route.value === 'tv' || readRoute() === 'tv') {
      clearOwner()
      location.reload()
      return
    }
    if (settings.value.name) welcome.value = false
    route.value = readRoute()
    if (location.hash === '#/installningar/resor')
      nextTick(() => document.getElementById('resor')?.scrollIntoView())
    else window.scrollTo(0, 0)
    load()
  })
  document.addEventListener('visibilitychange', () => (document.hidden ? flush() : load()))
  window.addEventListener('pagehide', flush)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) load()
  })
  setInterval(updateClock, 1000)
  load().then(async () => {
    if (location.hash === '#/installningar/resor') document.getElementById('resor')?.scrollIntoView()
    if (!history.state?.backY) return
    await nextTick()
    const { backY, ...state } = history.state
    history.replaceState(state, '')
    window.scrollTo(0, backY)
  })
})
</script>
<template>
  <template v-if="route === 'tv'">
    <TV
      :now="now"
      v-if="ready"
      :clock="time(now)"
      :date="format(now, { weekday: 'long', day: 'numeric', month: 'long' })"
    />
    <p v-else-if="offline">Ingen kontakt med Hemma.</p>
  </template>
  <template v-else>
    <header>
      <div class="shell row">
        <a class="brand" href="#/idag"><img src="/mark.svg" alt="" /> Hemma</a>
        <nav>
          <a
            v-for="[key, title, icon] in tabs"
            :key="key"
            :href="'#/' + key"
            :aria-current="route === key ? 'page' : null"
            ><component :is="icon" />{{ title }}</a
          >
        </nav>
        <button
          class="push status"
          @click="load"
          :aria-label="lastRead ? 'Uppdaterad ' + time(lastRead) + '. Uppdatera nu' : 'Uppdatera'"
        >
          <RefreshCw /><span class="desktop">{{
            lastRead ? 'Uppdaterad ' + time(lastRead) : 'Uppdatera'
          }}</span>
        </button>
        <button
          class="icon"
          aria-label="Dölj privata uppgifter"
          :aria-pressed="privacy"
          @click="privacy = !privacy"
        >
          <EyeOff v-if="privacy" /><Eye v-else />
        </button>
        <a class="icon" href="#/tv" aria-label="TV-vy"><Tv /></a>
      </div>
    </header>
    <main class="shell">
      <div class="warn" role="alert" v-if="offline">
        Ingen kontakt med Hemma. <button @click="load">Försök igen</button>
      </div>
      <div
        class="warn"
        v-if="!privacy && saveState && !['Sparar…', 'Sparat'].includes(saveState)"
        role="alert"
      >
        {{ saveState }}
        <details v-if="newer">
          <summary>Nyare värden</summary>
          <pre>{{ JSON.stringify(newer, null, 2) }}</pre>
        </details>
        <button @click="resolveDraft(true)">Försök igen</button
        ><button v-if="newer" @click="resolveDraft(false)">Läs in nyare</button>
      </div>
      <template v-if="ready">
        <div class="heading row">
          <div>
            <small>{{ format(now, { weekday: 'long', day: 'numeric', month: 'long' }) }}</small>
            <h1>
              {{
                route === 'idag'
                  ? greeting + (!privacy && settings.name ? ', ' + settings.name : '') + '!'
                  : tabs.find((t) => t[0] === route)?.[1]
              }}
            </h1>
          </div>
          <strong class="clock push">{{ time(now) }}</strong>
        </div>
        <p v-if="privacy && route !== 'idag'">
          Privata uppgifter är dolda. <button @click="privacy = false">Visa igen</button>
        </p>
        <div v-else-if="route === 'installningar'" class="stack">
          <section class="card">
            <div class="row">
              <h2>Hushåll</h2>
              <small role="status">{{ saveState }}</small>
            </div>
            <label
              >Hushållets namn<input
                maxlength="40"
                :value="settings.name"
                @input="change({ name: $event.target.value }, false)"
            /></label>
          </section>
          <Apps edit /><MorningSetup /><Layouts /><Backup />
        </div>
        <Health full v-else-if="route === 'historik'" />
        <Shopping full v-else-if="route === 'lista'" />
        <div v-else class="grid" :class="{ local: !connected && !overview.weather }">
          <template v-for="c in cards" :key="c">
            <Train v-if="c === 'commute' && overview.commute" :now="now" />
            <Weather v-else-if="c === 'weather' && overview.weather" :now="now" />
            <section
              v-else-if="c === 'commute' && !privacy && (welcome || !settings.name)"
              class="hero card"
            >
              <h2>{{ settings.name ? 'Ditt hem' : 'Välkommen hem' }}</h2>
              <p>Samla appar, dela inköpslistan och planera dagen tillsammans.</p>
              <label v-if="!settings.name || saveState"
                >Hushållets namn<input
                  maxlength="40"
                  placeholder="Välj ett namn"
                  :value="settings.name"
                  @input="change({ name: $event.target.value }, false)"
              /></label>
              <a class="primary" href="#/installningar">Anpassa Hemma <ArrowRight /></a>
            </section>
            <Shopping
              v-else-if="c === 'shopping' && !privacy"
              :class="{
                featured: !overview.commute && !welcome && settings.name && !settings.layouts[device],
              }"
            />
            <Chess v-else-if="c === 'summary' && !privacy" />
            <Apps v-else-if="c === 'apps'" />
            <Health v-else-if="c === 'health' && connected" />
          </template>
        </div>
      </template>
    </main>
  </template>
</template>
