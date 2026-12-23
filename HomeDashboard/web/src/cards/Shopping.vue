<script>
// Keep drafts and retry receipts in memory across the Today/List route switch.
import { ref } from 'vue'
const empty = () => ({ name: '', quantity: '', category: '' })
const draft = ref(empty()),
  editing = ref(null),
  detail = ref(false),
  undo = ref()
const pending = ref([]),
  failed = ref([]),
  message = ref('')
</script>
<script setup>
import { computed } from 'vue'
import {
  ShoppingBasket,
  Plus,
  Check,
  ArrowUpRight,
  SlidersHorizontal,
  Undo2,
  Pencil,
  Archive,
} from '@lucide/vue'
import { list, syncList } from '../store'
import { api, uid } from '../api'
defineProps({ full: Boolean })
const input = ref(),
  archived = ref([]),
  showArchive = ref(false)
function toggleArchive(e) {
  showArchive.value=e.target.open
  if (showArchive.value) loadArchive()
}
function restoreLast(){
  write(undo.value)
  undo.value=null
}
async function loadArchive() {
  try {
    archived.value = (await api('list?archive=1')).items.filter((i) => i.archived)
  } catch {
    message.value = 'Kunde inte läsa arkivet.'
  }
}
const items = computed(() => [...list.value.items].sort((a, b) => a.done - b.done))
const count = computed(() => items.value.filter((i) => !i.done).length)
async function write(job) {
  failed.value = failed.value.filter((f) => f.key !== job.key)
  pending.value.push(job.key)
  message.value = ''
  try {
    const saved = await api('list/' + job.key, 'PUT', job.data)
    if (job.reverse) undo.value = { key: saved.id, data: { revision: saved.revision, ...job.reverse } }
    await syncList()
    if (showArchive.value) await loadArchive()
    message.value = 'Sparat'
  } catch (e) {
    if (e.current) {
      job.current = e.current
      job.data.revision = e.current.revision
      await syncList().catch(() => {})
    }
    job.error = e.status === 400 ? e.message : 'Kunde inte spara'
    failed.value.push(job)
  } finally {
    pending.value = pending.value.filter((k) => k !== job.key)
  }
}
function add() {
  if (!draft.value.name.trim()) return
  const old = editing.value
  write({
    key: old?.id || uid(),
    data: { revision: old?.revision || 0, ...draft.value },
    reverse: old
      ? { name: old.name, quantity: old.quantity, category: old.category }
      : { archived: true, done: true },
  })
  cancel()
  input.value.focus()
}
function cancel() {
  editing.value = null
  draft.value = empty()
  detail.value = false
}
function edit(i) {
  editing.value = i
  draft.value = { name: i.name, quantity: i.quantity, category: i.category }
  detail.value = true
  input.value.focus()
}
function toggle(i) {
  write({ key: i.id, data: { revision: i.revision, done: !i.done }, reverse: { done: i.done } })
}
function archive() {
  for (const i of items.value.filter((i) => i.done))
    write({ key: i.id, data: { revision: i.revision, archived: true }, reverse: { archived: false } })
}
</script>
<template>
  <section class="card shopping">
    <div class="row">
      <ShoppingBasket />
      <h2>Inköpslista</h2>
      <span class="pill">{{ count }} kvar</span>
      <a v-if="!full" class="icon push" href="#/lista" aria-label="Öppna hela listan"
        ><ArrowUpRight
      /></a>
    </div>
    <form @submit.prevent="add">
      <div class="entry">
        <input
          ref="input"
          v-model="draft.name"
          aria-label="Vara"
          placeholder="Lägg till en vara…"
          maxlength="120"
          enterkeyhint="next"
          required
        />
        <button
          type="button"
          class="icon"
          aria-label="Mängd och kategori"
          :aria-expanded="detail"
          @click="detail = !detail"
        >
          <SlidersHorizontal />
        </button>
        <button class="primary icon" :aria-label="editing ? 'Spara vara' : 'Lägg till vara'">
          <Check v-if="editing" /><Plus v-else />
        </button>
      </div>
      <div class="row wrap" v-if="detail">
        <input aria-label="Mängd" placeholder="Mängd" maxlength="50" v-model="draft.quantity" /><input
          aria-label="Kategori"
          placeholder="Kategori"
          maxlength="50"
          v-model="draft.category"
        /><button type="button" @click="cancel">Avbryt</button>
      </div>
    </form>
    <div v-for="i in items.slice(0, full ? undefined : 4)" :key="i.id" class="item row">
      <button class="tick" :aria-pressed="i.done" :disabled="pending.includes(i.id)" @click="toggle(i)">
        <span class="box"><Check v-if="i.done" /></span>
        <span
          >{{ i.name }} <small>{{ i.category }}</small></span
        ><small class="push">{{ i.quantity }}</small>
      </button>
      <button v-if="full" class="icon" :aria-label="'Redigera ' + i.name" @click="edit(i)">
        <Pencil />
      </button>
    </div>
    <p v-if="!items.length" class="muted">Listan är tom. Lägg till något så ser alla det här.</p>
    <a v-if="!full && items.length > 4" href="#/lista">Visa alla {{ items.length }} varor →</a>
    <div class="row wrap">
      <small role="status">{{ pending.length ? 'Sparar…' : message }}</small>
      <button
        v-if="undo"
        @click="restoreLast"
      >
        <Undo2 />Ångra
      </button>
      <button v-if="full && items.length > count" @click="archive" class="push">
        <Archive />Arkivera klara
      </button>
    </div>
    <div v-for="f in failed" :key="f.key" role="alert" class="warn">
      <template v-if="f.current"
        >Ny version · {{ f.current.name }} {{ f.current.quantity }} {{ f.current.category }} ·
        {{ f.current.done ? 'klar' : 'kvar' }}. Ditt utkast</template
      >
      <template v-else>{{ f.error }}</template> ·
      {{ f.data.name || items.find((i) => i.id === f.key)?.name }} {{ f.data.quantity }}
      {{ f.data.category }}
      <div class="row wrap">
        <button @click="write(f)">{{ f.current ? 'Använd utkast' : 'Försök igen' }}</button>
        <button @click="failed = failed.filter((j) => j !== f)">Ta bort utkast</button>
      </div>
    </div>
    <details
      v-if="full"
      @toggle="toggleArchive"
    >
      <summary>Arkiverade varor</summary>
      <p v-if="!archived.length">Arkivet är tomt.</p>
      <div v-for="i in archived" :key="i.id" class="row item">
        {{ i.name }} · {{ i.quantity }}
        <button
          class="push"
          @click="write({ key: i.id, data: { revision: i.revision, archived: false, done: false } })"
        >
          Återställ
        </button>
      </div>
    </details>
  </section>
</template>
