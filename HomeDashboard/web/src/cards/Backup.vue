<script setup>
import { ref } from 'vue'
import { api } from '../api'
import { overview } from '../store'
const error = ref(''),
  file = ref(),
  busy = ref(false)
async function restore() {
  if (
    !file.value ||
    !confirm('Ersätt alla nuvarande uppgifter med filens innehåll? En säkerhetskopia sparas först.')
  )
    return
  busy.value = true
  try {
    await api('import', 'POST', JSON.parse(await file.value.text()))
    location.reload()
  } catch {
    error.value = 'Återställningen kunde inte bekräftas. Kontrollera filen och läs in sidan på nytt.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="card">
    <h2>Säkerhetskopia</h2>
    <p>Exporten innehåller privata uppgifter, inställningar och historik. Förvara filen säkert.</p>
    <a href="/api/export" download>Hämta export</a>
    <label
      >Välj exportfil<input type="file" accept=".json" @change="file = $event.target.files[0]"
    /></label>
    <button :disabled="busy || !file" @click="restore">Återställ från fil</button>
    <p v-if="error" role="alert">{{ error }}</p>
    <small>Hemma {{ overview.version }}</small>
  </section>
</template>
