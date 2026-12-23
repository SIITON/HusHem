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
import { recentItems, shoppingGroups } from '../../../shared/shopping'
import { computed, watch } from 'vue'
import {
  ShoppingBasket,
  ShoppingCart,
  RotateCcw,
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
const props = defineProps({ full: Boolean })
const inStore = ref(false)
const recentOpen = ref(false)
const groups = computed(() =>
  inStore.value
    ? shoppingGroups(items.value)
    : [{ id: 'all', items: items.value.slice(0, props.full ? undefined : 4) }],
)
const recent = computed(() => recentItems(items.value, archived.value, draft.value.name))
const categories = computed(() =>
  [...new Set([...items.value, ...archived.value].map((i) => i.category).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'sv-SE'),
  ),
)
function buyAgain(i) {
  if (pending.value.includes(i.id)) return
  write({
    key: i.id,
    data: { revision: i.revision, archived: false, done: false },
    reverse: { done: true, archived: i.archived },
  })
  if (draft.value.name) cancel()
}
const input = ref(),
  archived = ref([]),
  showArchive = ref(false)
watch(
  () => [list.value.revision, showArchive.value, recentOpen.value, detail.value],
  () => {
    if (props.full && (showArchive.value || recentOpen.value || detail.value)) loadArchive()
  },
)
let read = 0
function restoreLast() {
  write(undo.value)
  undo.value = null
}
async function loadArchive() {
  try {
    const current = ++read
    const response = await api('list?archive=1')
    if (current === read) archived.value = response.items.filter((i) => i.archived)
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
    <div v-if="full" class="shop-controls">
      <button class="shop-toggle" :aria-pressed="inStore" @click="inStore = !inStore">
        <ShoppingCart />Butiksläge
      </button>
      <button v-if="!inStore" :aria-expanded="recentOpen" @click="recentOpen = !recentOpen">
        <RotateCcw />Köp igen
      </button>
      <button v-else-if="undo" @click="restoreLast"><Undo2 />Ångra</button>
    </div>
    <p class="muted" v-if="inStore && count">Kvar att handla, sorterat efter kategori.</p>
    <form v-if="!inStore" @submit.prevent="add">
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
          list="categories"
          aria-label="Kategori"
          placeholder="Kategori"
          maxlength="50"
          v-model="draft.category"
        /><datalist id="categories">
          <option v-for="category in categories" :key="category" :value="category" /></datalist
        ><button type="button" @click="cancel">Avbryt</button>
      </div>
    </form>
    <div v-if="full && recentOpen && !inStore && !editing" class="repeat">
      <p class="muted" v-if="!recent.length">Inga tidigare köp att lägga till.</p>
      <button v-for="i in recent" :key="i.id" :disabled="pending.includes(i.id)" @click="buyAgain(i)">
        <Plus />{{ i.name }} <small>{{ i.quantity }}</small>
      </button>
    </div>
    <div v-for="group in groups" :key="group.id" :class="{ aisle: inStore }">
      <h3 v-if="inStore">
        {{ group.category || 'Övrigt' }} <span>{{ group.items.length }}</span>
      </h3>
      <div v-for="i in group.items" :key="i.id" class="item row">
        <button
          class="tick"
          :aria-pressed="i.done"
          :disabled="pending.includes(i.id)"
          @click="toggle(i)"
        >
          <span class="box"><Check v-if="i.done" /></span>
          <span
            >{{ i.name }} <small v-if="!inStore">{{ i.category }}</small></span
          ><small class="push">{{ i.quantity }}</small>
        </button>
        <button v-if="full && !inStore" class="icon" :aria-label="'Redigera ' + i.name" @click="edit(i)">
          <Pencil />
        </button>
      </div>
    </div>
    <p v-if="inStore && !count" role="status">Allt klart! Inget kvar att handla.</p>
    <p v-else-if="!items.length" class="muted">Listan är tom. Lägg till något så ser alla det här.</p>
    <a v-if="!full && items.length > 4" href="#/lista">Visa alla {{ items.length }} varor →</a>
    <div class="row wrap">
      <small role="status">{{ pending.length ? 'Sparar…' : message }}</small>
      <button v-if="undo && !inStore" @click="restoreLast"><Undo2 />Ångra</button>
      <button v-if="full && !inStore && items.length > count" @click="archive" class="push">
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
    <details v-if="full && !inStore" @toggle="showArchive = $event.target.open">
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
<style scoped>
.shop-controls,
.repeat {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 15px 0;
}
.shop-toggle,
.repeat button {
  background: var(--mint);
  padding: 0 12px;
}
.shop-toggle[aria-pressed='true'] {
  background: var(--teal);
  color: white;
}
.shop-controls button + button {
  margin-left: auto;
}
.repeat {
  gap: 7px;
}
.repeat button {
  border-radius: 24px;
  padding-right: 16px;
}
.repeat button svg {
  width: 16px;
}
.aisle {
  margin-top: 22px;
}
.aisle h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  letter-spacing: 0;
  color: var(--teal);
  background: #edf5ef;
  border-radius: 12px;
  padding: 10px 12px;
}
.aisle h3 span {
  margin-left: auto;
  color: var(--muted);
  font-size: 14px;
}
.aisle .tick {
  padding: 0 8px;
  min-height: 60px;
  font-size: 18px;
  gap: 13px;
}
.aisle .tick small {
  font-size: 16px;
  max-width: 42%;
}
.aisle .box {
  height: 27px;
  width: 27px;
}
</style>
