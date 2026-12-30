<script setup>
import { computed, ref, watch } from 'vue'
import { Footprints, Clock3, ChevronRight, Settings2, RotateCcw } from '@lucide/vue'
import { overview } from '../store'
import { compareTrips, clock, slForecastMinutes } from '../../../shared/morning'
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
  if (expanded.value || rest.length <= 2) return rest
  // Give other stations a place before showing more services at the same stop.
  const seen = new Set([s.value.site])
  const first = []
  for (const option of rest) {
    if (seen.has(option.route.site)) continue
    seen.add(option.route.site)
    first.push(option)
    if (first.length === 2) break
  }
  for (const option of rest) {
    if (first.length === 2) break
    if (!first.includes(option)) first.push(option)
  }
  return rest.filter((option) => first.includes(option))
})
watch(options, (rows) => {
  if (selected.value && !rows.some((o) => o.route.id === selected.value && o.trip.action))
    selected.value = null
})
const destination = (d, route) => d.direction || route.direction || modes[d.mode || route.mode] || 'SL'
function status(trip, route) {
  if (!trip.empty)
    return route.status === 'loading' && !route.data ? 'Hämtar avgångar…' : 'Ingen uppdatering'
  switch (route.hint?.reason) {
    case 'direction':
      return 'Kontrollera riktning'
    case 'line':
      return 'Kontrollera linje'
    case 'walk':
      return 'Hinner inte fram'
    case 'none':
      return 'Inga avgångar inom ' + slForecastMinutes / 60 + ' h'
    default:
      return 'Ingen nåbar avgång'
  }
}
const editUrl = (route) => '#/installningar/resor/' + route.id
const mode = (d, route) => d.mode || route.mode
function focusRoute(id) {
  selected.value = options.value[0].route.id === id ? null : id
}
</script>
<template>
  <section class="card hero train" :class="{ multiple: options.length > 1 }">
    <div class="journey" :class="mode(train, s)">
      <div class="row kicker">
        <TransportIcon :mode="mode(train, s)" /><span>{{ tv ? 'Nästa avgång' : s.label }}</span>
        <a v-if="!tv" class="settings-link push" href="#/installningar/resor" aria-label="Resor med SL"
          ><Settings2 />Resor</a
        >
        <button v-if="!tv && selected" class="reset" @click="selected = null">
          <RotateCcw /> Visa nästa
        </button>
      </div>
      <template v-if="!train.action">
        <h2 class="not-ready">{{ status(train, s) }}</h2>
        <a v-if="!tv" class="fix" :href="editUrl(s)">
          {{ modes[s.mode] }} {{ s.line }}{{ s.direction ? ' mot ' + s.direction : '' }} · Ändra
          <ChevronRight />
        </a>
      </template>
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
    </div>
    <div v-if="alternatives.length" class="choices" :class="{ compare: !tv }">
      <component
        :is="tv ? 'div' : trip.action ? 'button' : 'a'"
        class="option"
        v-for="({ route, trip }, i) in showing"
        :key="route.id ?? i"
        :href="!tv && !trip.action ? editUrl(route) : undefined"
        @click="!tv && trip.action && focusRoute(route.id)"
      >
        <span class="route-code" :class="mode(trip, route)"
          ><TransportIcon :mode="mode(trip, route)" />{{
            trip.line || route.line || (tv ? 'SL' : '')
          }}</span
        >
        <span v-if="tv" class="to">{{ destination(trip, route) }}</span>
        <span v-else class="to">
          <strong>{{ route.label }}</strong>
          <small
            ><template v-if="!trip.line && !route.line && route.direction"
              >{{ modes[route.mode] }} · </template
            >{{ trip.direction || route.direction || modes[mode(trip, route)]
            }}{{ trip.platform ? ' · Läge ' + trip.platform : '' }}</small
          >
        </span>
        <span v-if="trip.action" class="option-time"
          >Gå {{ clock(trip.leave)
          }}<small
            >{{ trip.timetable ? 'Tidtabell' : 'Avgång' }} {{ clock(trip.at)
            }}{{ trip.delay > 0 ? ' +' + trip.delay : '' }}</small
          ></span
        >
        <small v-else class="option-time">{{ status(trip, route) }}</small>
        <ChevronRight v-if="!tv" />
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
  padding: 20px 30px 26px;
  background:
    linear-gradient(90deg, #d9eee6 29%, transparent 77%),
    var(--scene, url(/lake.svg)) right bottom / auto 100% no-repeat;
}
.multiple .journey {
  padding-top: 16px;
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
.journey .kicker {
  max-width: 100%;
  flex-wrap: wrap;
  row-gap: 0;
}
.journey .settings-link,
.journey .fix {
  min-height: 40px;
  padding: 0 12px;
  border-radius: 14px;
  background: #f7fcf9dc;
  text-decoration: none;
  gap: 5px;
  font-size: 13px;
}
.journey .settings-link:hover,
.journey .fix:hover {
  background: white;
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
.compare {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  padding: 12px;
  gap: 10px;
  background: #edf6f1;
}
.compare .option {
  padding: 14px;
  border: 1px solid #d6e8df;
  border-radius: 15px;
  background: var(--paper);
  gap: 12px;
  text-decoration: none;
}
.compare .option:hover {
  border-color: #81b9a7;
  background: white;
}
.compare .to strong {
  display: block;
  font-size: 17px;
  letter-spacing: -0.02em;
}
.compare .option-time {
  color: var(--teal);
  font-weight: 800;
}
.compare small.option-time {
  font-size: 13px;
  font-weight: 650;
}
.compare button:not(.option) {
  grid-column: 1/-1;
}
.compare .route-code {
  min-width: 56px;
  flex-shrink: 0;
  max-width: 25%;
  padding: 5px 7px;
}
.compare .option > svg {
  width: 15px;
}
.choices:not(.compare) .option + .option {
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
  .compare {
    padding: 9px;
    gap: 7px;
    grid-template-columns: 1fr;
  }
  .compare .option {
    padding: 10px;
    gap: 8px;
  }
  .compare .to strong {
    font-size: 15px;
  }
  .compare .route-code {
    min-width: 50px;
    padding: 5px;
  }
  .compare small.option-time {
    font-size: 12px;
  }
  .journey .kicker:has(.reset) .settings-link {
    display: none;
  }
  .reset {
    margin-left: auto;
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
    padding-bottom: 82px;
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
  padding: 1.5vh 0 0;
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
.tv .multiple .journey .not-ready {
  font-size: 2vw;
  margin: 1vh 0;
}
</style>
