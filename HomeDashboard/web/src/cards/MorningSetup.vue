<script setup>
import { ref } from 'vue'
import { PawPrint } from '@lucide/vue'
import { settings, change } from '../store'
import { validateSettings } from '../../../shared/schema'
import RouteSetup from './RouteSetup.vue'
const weather = ref({ lat: '', lon: '', tv: false, ...settings.value.sources.weather })
const error = ref('')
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
  <RouteSetup />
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
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
