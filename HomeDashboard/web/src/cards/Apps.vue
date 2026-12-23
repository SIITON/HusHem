<script setup>
import { ref } from 'vue'
import {
  Wallet,
  Dices,
  Triangle,
  Dumbbell,
  Crown,
  Blocks,
  ArrowUpRight,
  Plus,
  LayoutGrid,
  Pencil,
  Trash2,
} from '@lucide/vue'
import { labels } from '../../../shared/health'
import { settings, change, overview } from '../store'
import { uid } from '../api'
import { templates, browserUrl } from '../../../shared/schema'
defineProps({ edit: Boolean })
const status = (s) =>
  overview.value.health?.find((h) => h.id === s.icon && h.status !== 'paused')?.status
const icons = { cash: Wallet, dice: Dices, media: Triangle, gym: Dumbbell, chess: Crown, app: Blocks }
function remember() {
  history.replaceState({ ...history.state, backY: window.scrollY }, '')
}
const blank = () => ({ id: uid(), name: '', url: '', icon: 'app' })
const link = ref(blank()),
  error = ref('')
function select() {
  const [icon, name, port] = templates.find(([icon]) => icon === link.value.icon)
  link.value = {
    id: link.value.id,
    icon,
    name: icon === 'app' ? '' : name,
    url: port ? 'http://' + location.hostname + ':' + port + '/' : '',
  }
}
function save() {
  error.value = ''
  try {
    browserUrl(link.value.url)
  } catch (e) {
    error.value = e.message
    return
  }
  const a = settings.value.shortcuts.slice()
  const i = a.findIndex((s) => s.id === link.value.id)
  a[i === -1 ? a.length : i] = { ...link.value }
  change({ shortcuts: a })
  link.value = blank()
}
</script>
<template>
  <section class="apps" :class="{ card: edit }" id="appar">
    <div class="row">
      <LayoutGrid />
      <h2>Appar</h2>
      <a v-if="!edit" class="push" href="#/installningar/appar"><Plus /> Lägg till app</a>
    </div>
    <div class="links" v-if="settings.shortcuts.length">
      <div v-for="s in settings.shortcuts" :key="s.id" class="app">
        <a :href="s.url" rel="noreferrer" @click="remember"
          ><span class="glyph" :class="s.icon"><component :is="icons[s.icon]" /></span>
          <span
            >{{ s.name
            }}<small :class="status(s)"
              ><i v-if="status(s)" class="dot" />{{ labels[status(s)] || 'Genväg' }}</small
            ></span
          ><ArrowUpRight class="push"
        /></a>
        <template v-if="edit">
          <button class="icon" :aria-label="'Redigera ' + s.name" @click="link = { ...s }">
            <Pencil />
          </button>
          <button
            class="icon"
            :aria-label="'Ta bort ' + s.name"
            @click="change({ shortcuts: settings.shortcuts.filter((o) => o.id !== s.id) })"
          >
            <Trash2 />
          </button>
        </template>
      </div>
    </div>
    <p v-else-if="!edit">Samla dina appar här. Lägg till den första genvägen för att komma igång.</p>
    <form v-if="edit" @submit.prevent="save">
      <p>
        Välj en mall eller länka en egen app. Kontrollera adressen och lägg till rätt vy, till exempel
        /#/tv. Använd inga hemligheter i länken.
      </p>
      <div class="row wrap">
        <label
          >Mall<select v-model="link.icon" @change="select">
            <option v-for="[icon, name] in templates" :key="icon" :value="icon">{{ name }}</option>
          </select></label
        >
        <label>Namn<input v-model.trim="link.name" required maxlength="40" /></label>
        <label
          >Webbläsaradress<input
            type="url"
            required
            v-model.trim="link.url"
            placeholder="http://…"
            maxlength="1024"
        /></label>
        <button class="primary">
          {{ settings.shortcuts.some((s) => s.id === link.id) ? 'Spara app' : 'Lägg till app' }}
        </button>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
    </form>
  </section>
</template>
