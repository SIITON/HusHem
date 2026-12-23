<script setup>
import { computed, ref } from 'vue'
import { PawPrint, Droplets, Wind, ChevronDown } from '@lucide/vue'
import { overview } from '../store'
import { forecast, clock } from '../../../shared/morning'
const props = defineProps({ now: Number, tv: Boolean })
const expanded = ref(false)
const f = computed(() => forecast(overview.value.weather, props.now))
const best = computed(() => f.value.best)
const n = (value) => value?.toLocaleString('sv-SE', { maximumFractionDigits: 1 }) ?? '–'
const hour = (t) => clock(t).slice(0, 2)
</script>
<template>
  <section class="weather card">
    <div class="row kicker"><PawPrint />Hundpromenad</div>
    <div class="row weather-heading">
      <h2 v-if="best">{{ hour(best.at) }}–{{ hour(best.end) }}</h2>
      <h2 v-else class="unknown">Ingen prognos</h2>
      <svg
        v-if="best && best.risk < 50"
        class="sky push"
        viewBox="0 0 96 76"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="#e9a23c" stroke-width="4" stroke-linecap="round">
          <path d="M56 3v7m0 48v8M24 35h7m49 0h8M34 12l5 5m34 35 6 6M33 57l5-5m35-35 6-6" />
        </g>
        <circle cx="56" cy="35" r="18" fill="#ffbf4a" />
        <path
          d="M18 70a14 14 0 0 1-3-28 20 20 0 0 1 39-2 15 15 0 1 1 3 30Z"
          fill="#fffdf8"
          stroke="#dacba9"
          stroke-width="2"
        /></svg
      ><Droplets v-else-if="best" class="push" />
    </div>
    <template v-if="best">
      <strong>{{ n(best.risk) }} % risk för nederbörd</strong>
      <div class="row meta">
        {{ n(best.temp) }} °C <Droplets />{{ n(best.rain) }} mm <Wind />{{ n(best.wind) }} m/s
      </div>
    </template>
    <p v-if="f.stale">{{ overview.weather?.data ? 'Äldre prognos' : 'Vädret kunde inte uppdateras' }}</p>
    <small v-else>Lokalt beräknat · Nu {{ n(f.current) }} °C</small>
    <button v-if="!tv" :aria-expanded="expanded" @click="expanded = !expanded">
      Sex timmar <ChevronDown />
    </button>
    <div class="strip" v-if="expanded && !tv">
      <div v-for="slot in f.slots" :key="slot.at" :class="{ best: slot === best }">
        {{ hour(slot.at) }}–{{ hour(slot.end) }}<b>{{ n(slot.risk) }} %</b>{{ n(slot.temp) }}°
      </div>
    </div>
    <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
  </section>
</template>
