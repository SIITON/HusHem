<script setup>
import { Crown, ArrowUpRight } from '@lucide/vue'
import { overview } from '../store'
import { labels } from '../../../shared/health'
const when = (t) =>
  new Date(t).toLocaleString('sv-SE', {
    timeZone: 'Europe/Stockholm',
    dateStyle: 'short',
    timeStyle: 'short',
  })
</script>
<template>
  <section class="card" v-if="overview.chess">
    <div class="row">
      <Crown />
      <h2>Schack</h2>
    </div>
    <template v-if="overview.chess.data">
      <p>
        {{ overview.chess.data.metrics.unreviewedGames }} partier att gå igenom ·
        {{ overview.chess.data.metrics.duePositions }} övningar
      </p>
      <small
        >{{ overview.chess.stale ? 'Äldre uppgifter' : 'Uppdaterat' }} ·
        {{ when(overview.chess.asOf) }}</small
      >
      <a :href="overview.chess.data.href" rel="noreferrer">Gå till analys <ArrowUpRight /></a>
    </template>
    <p v-else>
      {{
        overview.chess.status === 'loading'
          ? 'Hämtar…'
          : labels[overview.chess.status] || 'Ingen sammanfattning'
      }}
    </p>
  </section>
</template>
