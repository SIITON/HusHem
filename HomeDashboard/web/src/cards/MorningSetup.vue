<script setup>
import { computed, ref, onUnmounted } from 'vue'
import { TrainFront, PawPrint } from '@lucide/vue'
import { api } from '../api'
import { settings, change } from '../store'
import { validateSettings } from '../../../shared/schema'
const weather = ref({ ...{ lat: '', lon: '', tv: false }, ...settings.value.sources.weather })
const commute = ref({
  label: '',
  site: null,
  line: '',
  direction: '',
  days: [1, 2, 3, 4, 5],
  walk: 6,
  buffer: 2,
  start: '06:00',
  end: '09:00',
  tv: false,
  ...settings.value.sources.commute,
})
const search = ref(''),
  sites = ref([]),
  loading = ref(false),
  error = ref('')
const matches = computed(() =>
  sites.value
    .filter((s) => s.name.toLowerCase().includes(search.value.trim().toLowerCase()))
    .slice(0, 20),
)
let active = true
onUnmounted(() => (active = false))
function selectSite(s) {
  commute.value.site=s.id
  commute.value.label=s.name
  search.value=''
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
    error.value = 'Hållplatserna kunde inte hämtas.'
  } finally {
    loading.value = false
  }
}
function save(id, values) {
  const { revision, ...current } = settings.value
  const sources = { ...current.sources, [id]: { ...values, enabled: true } }
  try {
    validateSettings({ ...current, sources })
    error.value = ''
    change({ sources })
  } catch {
    error.value = 'Kontrollera valda uppgifter, dagar och tider.'
  }
}
function remove(id) {
  const sources = { ...settings.value.sources }
  delete sources[id]
  change({ sources })
}
</script>
<template>
  <section class="card">
    <div class="row">
      <TrainFront />
      <h2>Resa med SL</h2>
    </div>
    <p>
      Registrera ett konto på
      <a href="https://www.trafiklab.se/" target="_blank" rel="noreferrer">Trafiklab.se</a> och godkänn
      <a href="https://www.trafiklab.se/api/other-apis/sl/licence/" target="_blank" rel="noreferrer"
        >SL:s villkor</a
      >
      innan du hämtar hållplatser. Ingen API-nyckel krävs. Sökningen sker lokalt. Vid aktivering skickas
      ditt hållplats-ID till SL.
    </p>
    <button v-if="!sites.length" :disabled="loading" @click="getSites">
      {{ loading ? 'Hämtar…' : 'Hämta hållplatser' }}
    </button>
    <template v-else>
      <label>Sök hållplats<input v-model="search" type="search" /></label>
      <div v-if="search" class="row wrap">
        <button
          v-for="s in matches"
          :key="s.id"
          @click="selectSite(s)"
        >
          {{ s.name }} · {{ s.id }}</button
        ><span v-if="!matches.length">Ingen träff</span>
      </div>
    </template>
    <form v-if="commute.site" @submit.prevent="save('commute', commute)">
      <p>
        Hållplats {{ commute.site }} · Ange linjens beteckning och exakt riktning, mål eller
        riktningskod.
      </p>
      <div class="row wrap">
        <label>Namn på kortet<input v-model.trim="commute.label" maxlength="60" required /></label>
        <label>Linje<input v-model.trim="commute.line" maxlength="12" required /></label>
        <label>Riktning<input v-model.trim="commute.direction" maxlength="60" required /></label>
        <label
          >Gångtid (min)<input type="number" v-model="commute.walk" min="0" max="180" required
        /></label>
        <label
          >Marginal (min)<input type="number" v-model="commute.buffer" min="0" max="180" required
        /></label>
      </div>
      <div class="row wrap">
        <label>Från<input type="time" v-model="commute.start" required /></label
        ><label>Till<input type="time" v-model="commute.end" required /></label>
      </div>
      <div class="row wrap">
        <label
          class="inline"
          v-for="(d, i) in ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön']"
          :key="d"
          ><input type="checkbox" v-model="commute.days" :value="(i + 1) % 7" />{{ d }}</label
        >
      </div>
      <label class="inline"><input type="checkbox" v-model="commute.tv" />Visa avgångar på TV</label>
      <div class="row">
        <button class="primary">Aktivera resa</button
        ><button type="button" v-if="settings.sources.commute" @click="remove('commute')">
          Koppla från SL
        </button>
      </div>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
  <section class="card">
    <div class="row">
      <PawPrint />
      <h2>Hundpromenad</h2>
    </div>
    <p>
      När du aktiverar vädret skickas avrundade koordinater till
      <a href="https://open-meteo.com/en/terms" rel="noreferrer" target="_blank">Open-Meteo</a> var 30:e
      minut för privat, icke-kommersiellt bruk. Ingen platsspårning. Välj en ungefärlig plats med högst
      två decimaler.
    </p>
    <form @submit.prevent="save('weather', weather)">
      <div class="row wrap">
        <label
          >Latitud<input type="number" step="0.01" min="-90" max="90" required v-model="weather.lat"
        /></label>
        <label
          >Longitud<input type="number" step="0.01" min="-180" max="180" required v-model="weather.lon"
        /></label>
      </div>
      <label class="inline"><input type="checkbox" v-model="weather.tv" />Visa väder på TV</label>
      <div class="row">
        <button class="primary">Aktivera väder</button
        ><button type="button" v-if="settings.sources.weather" @click="remove('weather')">
          Koppla från väder
        </button>
      </div>
    </form>
  </section>
</template>
