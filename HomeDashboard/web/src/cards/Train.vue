<script setup>
import { computed, ref, watch } from 'vue'
import { Footprints, Clock3, ChevronRight, Settings2, RotateCcw } from '@lucide/vue'
import { overview } from '../store'
import { compareTrips, clock } from '../../../shared/morning'
import { modes } from '../../../shared/schema'
import TransportIcon from './TransportIcon.vue'
const props = defineProps({ now: Number, tv: Boolean })
const selected = ref(null),
  expanded = ref(false)
const options = computed(() => compareTrips(overview.value.commute.routes, props.now))
const active = computed(
  () => options.value.find((o) => o.route.id === selected.value && o.trip.action) || options.value[0],
)
const train = computed(() => active.value.trip)
const s = computed(() => active.value.route)
const alternatives = computed(() => options.value.filter((o) => o !== active.value))
const showing = computed(() => {
  const rest = alternatives.value
  if (props.tv && rest.length > 2) {
    const start = (Math.floor(props.now / 12000) * 2) % rest.length
    return [rest[start], rest[(start + 1) % rest.length]]
  }
  return expanded.value ? rest : rest.slice(0, 2)
})
watch(options, (rows) => {
  if (selected.value && !rows.some((o) => o.route.id === selected.value && o.trip.action))
    selected.value = null
})
const destination = (d, route) => d.direction || route.direction || modes[d.mode || route.mode] || 'SL'
const status = (trip, route) =>
  trip.empty
    ? 'Ingen nåbar avgång'
    : route.status === 'loading' && !route.data
      ? 'Hämtar avgångar…'
      : 'Tidtabellen kunde inte uppdateras'
const mode = (d, route) => d.mode || route.mode
function focusRoute(id) {
  selected.value = options.value[0].route.id === id ? null : id
}
</script>
<template>
  <section class="card hero train" :class="{ multiple: options.length > 1 }">
    <div class="journey" :class="mode(train, s)">
      <div class="row kicker">
        <TransportIcon :mode="mode(train, s)" />{{ tv ? 'Nästa avgång' : s.label }}
        <button v-if="!tv && selected" class="reset" @click="selected = null">
          <RotateCcw /> Visa nästa
        </button>
      </div>
      <h2 v-if="!train.action" class="not-ready">{{ status(train, s) }}</h2>
      <template v-else>
        <h2>{{ train.action }}</h2>
        <div class="line">
          <b :class="train.mode">{{ train.line }}</b> <span>{{ destination(train, s) }}</span><span
            v-if="train.platform"
            class="platform"
            >Läge {{ train.platform }}</span
          >
        </div>
        <div class="trip">
          Gå <strong>{{ clock(train.leave) }}</strong> · Avgång <strong>{{ clock(train.at) }}</strong>
          <span v-if="train.timetable"> · Tidtabell</span
          ><span v-else-if="train.delay > 0"> · +{{ train.delay }} min</span>
        </div>
        <div v-if="!tv" class="row meta">
          <Footprints />{{ s.walk }} min gång <Clock3 />{{ s.buffer }} min marginal
        </div>
        <p v-if="train.note">{{ train.note }}</p>
        <div v-if="train.next.length && (!tv || options.length === 1)" class="next">
          Därefter
          <b v-for="(d, i) in train.next" :key="i">
            <template v-if="!tv && (d.line !== train.line || d.direction !== train.direction)"
              >{{ d.line }} {{ d.direction }} ·
            </template>
            {{ clock(d.at) }}{{ d.timetable ? ' (tidtabell)' : d.delay > 0 ? ' +' + d.delay : '' }}
          </b>
        </div>
      </template>
      <div class="credit">
        <a href="https://www.trafiklab.se/api/other-apis/sl/transport/" rel="noreferrer" target="_blank"
          >SL via Trafiklab.se</a
        >
        <a v-if="!tv" class="settings-link" href="#/installningar/resor"><Settings2 />Resor</a>
      </div>
    </div>
    <div v-if="alternatives.length" class="choices">
      <component
        :is="tv ? 'div' : 'button'"
        class="option"
        v-for="({ route, trip }, i) in showing"
        :key="route.id ?? i"
        :disabled="!tv && !trip.action ? true : undefined"
        @click="!tv && focusRoute(route.id)"
      >
        <span class="route-code" :class="mode(trip, route)"
          ><TransportIcon :mode="mode(trip, route)" />{{ trip.line || route.line || 'SL' }}</span
        >
        <span class="to"
          >{{ destination(trip, route)
          }}<small v-if="!tv"
            >{{ route.label }}{{ trip.platform ? ' · Läge ' + trip.platform : '' }}</small
          ></span
        >
        <span v-if="trip.action" class="option-time"
          >Gå {{ clock(trip.leave)
          }}<small
            >{{ trip.timetable ? 'Tidtabell' : 'Avgång' }} {{ clock(trip.at)
            }}{{ trip.delay > 0 ? ' +' + trip.delay : '' }}</small
          ></span
        >
        <small v-else class="option-time">{{ status(trip, route) }}</small>
        <ChevronRight v-if="!tv && trip.action" />
      </component>
      <button v-if="!tv && alternatives.length > 2" @click="expanded = !expanded">
        {{ expanded ? 'Visa färre' : 'Visa alla ' + options.length + ' resor' }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.grid > .train {
  padding: 0;
  background: #d9eee6;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.grid > .multiple {
  width: 100%;
}
.journey.BUS {
  --scene: url('/lake.svg#bus');
}
.journey.SHIP {
  --scene: url('/lake.svg#boat');
}
.journey {
  flex: 1;
  padding: 25px 30px 6px;
  background:
    linear-gradient(90deg, #d9eee6 29%, transparent 77%),
    var(--scene, url(/lake.svg)) right bottom / auto 100% no-repeat;
}
.multiple .journey {
  padding-top: 22px;
}
.multiple .journey h2 {
  margin: 8px 0;
}
.journey .not-ready {
  font-size: clamp(23px, 2.1vw, 34px);
  margin: 24px 0;
}
.line {
  flex-wrap: wrap;
}
.line b.BUS,
.route-code.BUS {
  background: #a34535;
}
.line b.SHIP,
.route-code.SHIP {
  background: #245d91;
}
.line b.TRAM,
.route-code.TRAM {
  background: #78559c;
}
.platform {
  font-size: 13px;
  border-left: 1px solid #95b9ac;
  padding-left: 9px;
}
.credit {
  display: flex;
  align-items: center;
  gap: 18px;
}
.settings-link svg,
.reset svg {
  width: 16px;
  height: 16px;
}
.reset {
  min-height: 36px;
  font-size: 13px;
}
.credit .settings-link {
  text-decoration: none;
  gap: 5px;
  font-size: 13px;
}
.choices {
  background: #f7fcf9;
  padding: 0 24px;
}
.option {
  display: flex;
  gap: 14px;
  width: 100%;
  padding: 11px 0;
  text-align: left;
  color: var(--ink);
  font-size: 16px;
  justify-content: start;
  align-items: center;
  border-radius: 0;
}
.option + .option {
  border-top: 1px solid #dfece6;
}
.option:focus-visible {
  outline-offset: -3px;
}
.option:hover {
  color: var(--teal);
  text-decoration: none;
}
.option:hover .to {
  text-decoration: underline;
}
.option:disabled {
  opacity: 1;
  cursor: default;
}
.option small {
  font-size: 13px;
}
.option-time {
  margin-left: auto;
  text-align: right;
  flex-shrink: 0;
  max-width: 38%;
}
.route-code {
  background: #1a6580;
  color: white;
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  border-radius: 9px;
  padding: 5px 8px;
  min-width: 72px;
  font-size: 14px;
  font-weight: 800;
}
.route-code svg {
  width: 17px;
}
.option > svg {
  color: var(--teal);
  width: 18px;
}
@media (max-width: 1020px) {
  .journey {
    padding: 18px 18px 76px;
    background-size:
      100% 100%,
      auto 49%;
    background-image: linear-gradient(90deg, #d9eee6 16%, transparent 84%), var(--scene, url(/lake.svg));
  }
  .choices {
    padding: 0 14px;
  }
  .option {
    gap: 9px;
    font-size: 14px;
  }
  .option small {
    font-size: 12px;
  }
  .route-code {
    font-size: 13px;
    min-width: 58px;
    padding: 4px;
    gap: 4px;
  }
  .option > svg {
    width: 14px;
  }
  .journey .meta {
    margin-bottom: 6px;
  }
  .journey .next {
    gap: 8px;
  }
  .multiple .journey {
    padding-top: 16px;
    padding-bottom: 58px;
  }
  .multiple .journey h2 {
    font-size: 34px;
  }
}
.tv .grid > .train {
  padding: 2vw;
  overflow: hidden;
}
.tv.dim .grid > .train {
  background: var(--paper);
}
.tv .grid > .multiple {
  padding-block: 2.5vh;
  line-height: 1.25;
}
.tv .grid .journey {
  padding: 0;
  background: none;
  flex: none;
}
.tv .choices {
  background: none;
  padding: 0;
}
.tv .option {
  color: var(--ink);
  font-size: 1.35vw;
  font-weight: 700;
  gap: 0.7vw;
  padding: 1vh 0;
}
.tv .option-time {
  max-width: 46%;
}
.tv .option small {
  font-size: 1.05vw;
  color: var(--ink);
}
.tv .route-code {
  font-size: 1.18vw;
  min-width: 4vw;
}
.tv .to,
.tv .line span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tv .line {
  flex-wrap: nowrap;
}
.tv .multiple .journey h2 {
  font-size: 2.9vw;
}
.tv .multiple .journey .trip {
  font-size: 1.3vw;
  margin-top: 0.6vh;
}
.tv .multiple .journey .trip strong {
  font-size: inherit;
}
.tv .multiple .journey .credit a {
  min-height: 3.4vh;
  font-size: 1vw;
}
.tv .multiple .journey .not-ready {
  font-size: 2vw;
  margin: 1vh 0;
}
</style>
