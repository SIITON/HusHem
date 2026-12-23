<script setup>
import { computed } from 'vue'
import { overview } from '../store'
import { ordered } from '../../../shared/schema'
import Train from './Train.vue'
import Weather from './Weather.vue'
import Health from './Health.vue'
defineProps({ clock: String, date: String, now: Number })
const cards = computed(() => ordered(overview.value.layout, 'tv'))
</script>
<template>
  <main class="tv" :class="{ dim: overview.dim }">
    <div class="row">
      <a class="brand" href="#/idag"><img src="/mark.svg" alt="" /> Hemma</a
      ><span class="push">{{ date }}</span>
    </div>
    <h1>{{ clock }}</h1>
    <div class="grid">
      <template v-for="c in cards" :key="c">
        <Train v-if="c === 'commute' && overview.commute" :now="now" tv />
        <Weather v-else-if="c === 'weather' && overview.weather" :now="now" tv />
        <Health v-else-if="c === 'health'" tv />
        <section v-else class="card">
          <h2>{{ c === 'commute' ? 'Avgångar' : 'Väder' }}</h2>
          <p>Inte ansluten</p>
        </section>
      </template>
    </div>
  </main>
</template>
