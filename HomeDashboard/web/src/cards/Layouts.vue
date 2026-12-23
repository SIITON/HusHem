<script setup>
import { ref, computed } from 'vue'
import { ArrowUp, ArrowDown, Pin, Eye, EyeOff, Tv, RotateCcw } from '@lucide/vue'
import { defaults, devices, cardNames } from '../../../shared/schema'
import { settings, change, overview } from '../store'
const device = ref('desktop')
function reset() {
  const layouts = { ...settings.value.layouts }
  delete layouts[device.value]
  change({ layouts })
}
const cards = computed(() => settings.value.layouts[device.value] || defaults(device.value))
function save(next) {
  change({ layouts: { ...settings.value.layouts, [device.value]: next } })
}
function move(i, by) {
  const next = cards.value.slice()
  next.splice(i + by, 0, ...next.splice(i, 1))
  save(next)
}
function toggle(i, key) {
  save(cards.value.map((c, j) => (i === j ? { ...c, [key]: !c[key] } : c)))
}
function source(id, prop) {
  const s = settings.value.sources
  change({ sources: { ...s, [id]: { ...s[id], [prop]: !s[id]?.[prop] } } })
}
</script>
<template>
  <section class="card">
    <h2>Anslutningar</h2>
    <label v-if="overview.privateReady" class="inline"
      ><input
        type="checkbox"
        :checked="settings.sources.chess?.enabled"
        @change="source('chess', 'enabled')"
      />Visa privat schacksammanfattning</label
    >
    <p>
      Aktivera kontroller separat från genvägarna. Endast appar med en serveradress i Docker kan
      kontrolleras.
    </p>
    <div v-for="h in overview.health" :key="h.id" class="row wrap item">
      <strong>{{ h.name }}</strong>
      <label class="inline"
        ><input
          type="checkbox"
          :checked="settings.sources[h.id]?.enabled"
          @change="source(h.id, 'enabled')"
        />Kontrollera status</label
      >
      <label class="inline"
        ><input type="checkbox" :checked="settings.sources[h.id]?.tv" @change="source(h.id, 'tv')" />Visa
        på TV</label
      >
    </div>
  </section>
  <section class="card">
    <div class="row wrap">
      <h2>Ordna kort</h2>
      <a href="#/tv" class="push"><Tv /> Förhandsvisa TV</a>
    </div>
    <p>Fäst de viktigaste korten överst. Dolda kort visas inte i den valda vyn.</p>
    <div class="row wrap">
      <button
        v-for="(label, id) in devices"
        :key="id"
        :aria-pressed="device === id"
        :class="{ primary: device === id }"
        @click="device = id"
      >
        {{ label }}
      </button>
    </div>
    <div class="row item compact" v-for="(c, i) in cards" :key="c.id">
      <span>{{ cardNames[c.id] }}</span>
      <button
        class="push icon"
        :aria-label="'Fäst ' + cardNames[c.id]"
        :aria-pressed="c.pinned"
        @click="toggle(i, 'pinned')"
      >
        <Pin />
      </button>
      <button
        class="icon"
        :aria-label="'Dölj ' + cardNames[c.id]"
        :aria-pressed="c.hidden"
        @click="toggle(i, 'hidden')"
      >
        <EyeOff v-if="c.hidden" /><Eye v-else />
      </button>
      <button
        class="icon"
        :aria-label="'Flytta upp ' + cardNames[c.id]"
        :disabled="i === 0"
        @click="move(i, -1)"
      >
        <ArrowUp />
      </button>
      <button
        class="icon"
        :aria-label="'Flytta ned ' + cardNames[c.id]"
        :disabled="i === cards.length - 1"
        @click="move(i, 1)"
      >
        <ArrowDown />
      </button>
    </div>
    <button @click="reset"><RotateCcw />Återställ {{ devices[device] }}</button>
    <label class="inline"
      ><input
        type="checkbox"
        :checked="settings.sources.dim"
        @change="change({ sources: { ...settings.sources, dim: !settings.sources.dim } })"
      />Dämpad TV-vy</label
    >
    <p>TV-vyn är endast för betrodda enheter. Alla som är inloggade kan öppna resten av Hemma.</p>
  </section>
</template>
