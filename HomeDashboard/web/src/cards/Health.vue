<script setup>
import { computed, ref, watch } from 'vue'
import { Activity, ArrowUpRight, RefreshCw } from '@lucide/vue'
import { api } from '../api'
import { overview } from '../store'
import { labels } from '../../../shared/health'
const props = defineProps({ full: Boolean, tv: Boolean })
const reports = ref([]),
  note = ref('')
const rows = computed(() =>
  props.full ? reports.value : overview.value.health?.filter((h) => h.status !== 'paused'),
)
const stamp = (t) =>
  t
    ? new Date(t).toLocaleString('sv-SE', {
        timeZone: 'Europe/Stockholm',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '–'
const percent = (value) =>
  value == null ? '–' : value.toLocaleString('sv-SE', { maximumFractionDigits: 1 }) + ' %'
watch(
  () => overview.value,
  async () => {
    if (!props.full) return
    try {
      reports.value = (await api('history?days=7')).health
    } catch {
      note.value = 'Kunde inte läsa historiken.'
    }
  },
  { immediate: true },
)
async function retry(id) {
  try {
    await api('sources/' + id + '/refresh', 'POST', {})
    note.value = 'Ny kontroll vid nästa tillåtna tid.'
  } catch {
    note.value = 'Kontrollen kunde inte starta.'
  }
}
</script>
<template>
  <section class="card health">
    <div class="row">
      <Activity />
      <h2>{{ full ? 'Senaste sju dagarna' : 'Appstatus' }}</h2>
      <a v-if="!tv && !full" class="push" href="#/historik">Historik <ArrowUpRight /></a>
    </div>
    <p v-if="full">Tillgänglighet räknas på genomförda kontroller. Luckor ingår inte.</p>
    <p v-if="!rows?.length">Inga aktiva kontroller.</p>
    <article v-for="h in rows" :key="h.name">
      <div class="row wrap">
        <strong>{{ h.name }}</strong
        ><span class="push" :class="h.status"><i class="dot" />{{ labels[h.status] }}</span>
      </div>
      <small v-if="!tv && ['degraded', 'unavailable'].includes(h.status)"
        >{{ labels[h.result] }} · Senast nåbar {{ stamp(h.lastSuccess) }}</small
      >
      <template v-if="full">
        <p>
          {{ percent(h.percent) }} tillgänglighet · {{ h.samples }} kontroller · Median
          {{ h.median ?? '–' }} ms
        </p>
        <svg
          class="trend"
          viewBox="0 0 280 14"
          role="img"
          aria-label="Tillgänglighet per sex timmar, grått betyder okänt"
          preserveAspectRatio="none"
        >
          <rect
            v-for="(v, i) in h.trend"
            :key="i"
            :x="10 * i"
            width="8"
            height="14"
            rx="2"
            :fill="v === null ? '#d8dfdc' : v === 1 ? '#208475' : '#bd6f2e'"
          />
        </svg>
        <details>
          <summary>
            {{ h.gaps.length }} {{ h.gaps.length === 1 ? 'lucka' : 'luckor' }} · {{ h.incidents.length }}
            {{ h.incidents.length === 1 ? 'störning' : 'störningar' }}
          </summary>
          <p v-for="g in h.gaps" :key="g[0]">{{ stamp(g[0]) }} – {{ stamp(g[1]) }} · Okänt</p>
          <p v-for="g in h.incidents" :key="g.start">
            {{ stamp(g.start) }} – {{ stamp(g.end) }} · {{ labels[g.reason] }}
          </p>
        </details>
        <button v-if="h.status !== 'paused'" @click="retry(h.id)"><RefreshCw /> Försök igen</button>
      </template>
    </article>
    <small role="status">{{ note }}</small>
    <a v-if="!tv && !rows?.length" href="#/installningar">Anslut en app <ArrowUpRight /></a>
  </section>
</template>
