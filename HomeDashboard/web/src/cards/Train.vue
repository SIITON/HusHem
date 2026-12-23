<script setup>
import { computed } from 'vue'
import { TrainFront, Footprints, Clock3 } from '@lucide/vue'
import { overview, settings } from '../store'
import { departure, clock } from '../../../shared/morning'
const props = defineProps({ now: Number, tv: Boolean })
const s = computed(() => settings.value.sources.commute)
const train = computed(() => departure(overview.value.commute, props.now))
</script>
<template>
  <section class="hero card train">
    <div class="row kicker"><TrainFront />{{ tv ? 'Nästa avgång' : s?.label }}</div>
    <h2 v-if="!overview.commute?.data && overview.commute?.status === 'loading'">Hämtar avgångar…</h2>
    <h2 v-else-if="train.expired">Tidtabellen kunde inte uppdateras</h2>
    <h2 v-else-if="train.empty">Ingen nåbar avgång</h2>
    <template v-else>
      <h2>{{ train.action }}</h2>
      <div class="line">
        <b>{{ s?.line || overview.commute.line }}</b> {{ train.direction }}
      </div>
      <div class="trip">
        Gå <strong>{{ clock(train.leave) }}</strong> · Avgång <strong>{{ clock(train.at) }}</strong>
        <span v-if="train.timetable"> · Tidtabell</span
        ><span v-else-if="train.delay > 0"> · +{{ train.delay }} min</span>
      </div>
      <div v-if="!tv" class="row meta">
        <Footprints />{{ s?.walk }} min gång <Clock3 />{{ s?.buffer }} min marginal
      </div>
      <p v-if="train.note">{{ train.note }}</p>
      <div class="next" v-if="train.next.length">
        Därefter
        <b v-for="d in train.next" :key="d.at"
          >{{ clock(d.at) }}{{ d.timetable ? ' (tidtabell)' : d.delay > 0 ? ' +' + d.delay : '' }}</b
        >
      </div>
    </template>
    <a href="https://www.trafiklab.se/api/other-apis/sl/transport/" rel="noreferrer" target="_blank"
      >SL via Trafiklab.se</a
    >
  </section>
</template>
