import axe from 'axe-core'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { serve, temp } from '../../server/test/support.js'
import { bus, boat, other, harbor, park, fixture, now, weather } from '../../server/test/fixtures.js'
import { templates } from '../../shared/schema.js'
const { dir, clean } = temp()
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
})
const calls = []
const tram = { ...other, mode: 'TRAM', line: '22', walk: 14 }
const tramBoard = {
  departures: park.departures.map((d, i) => ({
    ...d,
    journey: { state: 'NORMALPROGRESS', prediction_state: 'NORMAL' },
    line: { designation: tram.line, transport_mode: tram.mode },
    expected: i ? d.expected : '2026-09-16T07:52:00',
    scheduled: i ? d.scheduled : '2026-09-16T07:52:00',
  })),
}
const get = async (url) => {
  if (url.includes('departures')) {
    calls.push(url)
    return url.includes('/1002/') ? tramBoard : harbor
  }
  return fixture(url)
}
const s = await serve(dir, {}, { now: () => now, automatic: false, get })
const errors = []
async function open(width, height, hash = 'idag') {
  const p = await browser.newPage({ viewport: { width, height }, locale: 'sv-SE' })
  p.setDefaultTimeout(7500)
  p.on('pageerror', (err) => {
    errors.push(err)
    console.log(err)
  })
  await p.clock.setFixedTime(new Date(now))
  await p.goto(s.url + '/#/' + hash)
  return p
}
async function shot(p, name) {
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: '../evidence/' + name + '.png' })
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name)
  await p.evaluate(axe.source)
  const violations = await p.evaluate(async () => {
    const r = await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
    return r.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])
  })
  assert.deepEqual(violations, [])
}
const button = (p, name) => p.getByRole('button', { name, exact: true })
async function patch(p, name) {
  const [r] = await Promise.all([
    p.waitForResponse((r) => r.request().method() === 'PATCH'),
    button(p, name).click(),
  ])
  assert.equal(r.status(), 200)
}
async function fill(p, route, mode) {
  await p.getByRole('combobox', { name: 'Färdsätt' }).selectOption(mode)
  await p.getByLabel('Linje', { exact: true }).fill(route.line)
  await p.getByLabel('Riktning', { exact: true }).fill(route.direction)
  await p.getByLabel('Gångtid (min)').fill(String(route.walk))
  if (route.tv) await p.getByLabel('Visa avgångar på TV').check()
  await patch(p, 'Aktivera resa')
}
try {
  mkdirSync('../evidence', { recursive: true })
  s.store.patch({
    name: 'Björkbacken',
    revision: 1,
    sources: { weather, commute: [bus] },
    shortcuts: templates.slice(0, 5).map(([icon, name, port]) => ({
      id: icon,
      name,
      url: port ? 'http://127.0.0.1:' + port : 'http://example.invalid/',
      icon,
    })),
  })
  const phone = await open(390, 844, 'installningar')
  await button(phone, 'Samma hållplats').click()
  assert.equal(await phone.getByLabel('Visa avgångar på TV').isChecked(), false)
  await fill(phone, boat, 'SHIP')
  await button(phone, 'Lägg till resa').click()
  await button(phone, 'Hämta hållplatser').click()
  await phone.getByLabel('Sök hållplats').fill('park')
  await button(phone, 'Parkvägen · 1002').click()
  await fill(phone, { ...tram, line: '', direction: 'Mellanby' }, 'TRAM')
  await s.send('overview?visible=commute,weather')
  await phone.getByRole('link', { name: 'Idag', exact: true }).click()
  await phone.getByText('Kontrollera riktning').waitFor()
  await shot(phone, 'sl-no-match')
  await phone.getByText('Kontrollera riktning').click()
  await button(phone, 'Östra').waitFor()
  await phone.locator('.help').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shot(phone, 'sl-directions')
  await button(phone, 'Östra').click()
  await patch(phone, 'Spara ändringar')
  assert.equal(s.store.settings().sources.commute[2].direction, 'Östra')
  await phone.reload()
  await phone.locator('.saved-route').nth(2).waitFor()
  await phone.locator('#resor').evaluate((el) => el.scrollIntoView())
  await shot(phone, 'sl-settings')
  assert.deepEqual(s.store.settings().sources.weather, weather)
  await s.send('overview?visible=commute,weather')
  await phone.getByRole('link', { name: 'Idag', exact: true }).click()
  const desktop = await open(1440, 1000)
  for (const p of [desktop, phone]) {
    await p.getByText('Gå om 3 min', { exact: true }).waitFor()
    await p.locator('.option').nth(1).waitFor()
    assert.match(await p.locator('.option').first().innerText(), /07:36/)
    assert.equal(await p.locator('.option .to strong').first().innerText(), 'Parkvägen')
    assert.equal(await p.locator('.train a[href*="trafiklab"]').count(), 0)
    assert.doesNotMatch(await p.locator('#appar').innerText(), /Genväg/)
    const links = p.locator('#appar .links')
    assert.equal(await links.evaluate((el) => el.scrollWidth > el.clientWidth), false)
    assert.equal(
      await links
        .locator('a > span:nth-child(2)')
        .evaluateAll((labels) =>
          labels.every(
            (label) => label.clientHeight <= parseFloat(getComputedStyle(label).lineHeight) + 1,
          ),
        ),
      true,
    )
    await shot(p, p === phone ? 'sl-phone' : 'sl-desktop')
    await p.locator('.option').filter({ hasText: 'Parkvägen' }).click()
    await p.getByText('Gå om 5 min', { exact: true }).waitFor()
    assert.match(await p.locator('.journey').innerText(), /14 min gång/)
    await button(p, 'Visa nästa').click()
    await p.locator('.option').filter({ hasText: 'Slussen' }).click()
    await p.getByText('Gå om 7 min', { exact: true }).waitFor()
    assert.match(await p.locator('.journey').innerText(), /Läge 3/)
    if (p === phone) await shot(p, 'sl-boat')
    await button(p, 'Visa nästa').click()
    await p.getByText('Gå om 3 min', { exact: true }).waitFor()
  }
  const tv = await open(1920, 1080, 'tv')
  await tv.getByText('Slussen', { exact: true }).waitFor()
  await shot(tv, 'sl-tv')
  assert.doesNotMatch(await tv.locator('body').innerText(), /Hamntorget|Parkvägen|Östra|Björkbacken/)
  assert.equal(await tv.locator('.train').evaluate((el) => el.scrollHeight > el.clientHeight), false)
  assert.equal(calls.length, 2)
  await phone.locator('.settings-link').click()
  await button(phone, 'Redigera Hamntorget 82').click()
  await phone.getByLabel('Gångtid (min)').fill('5')
  await phone.getByLabel('Hela dagen').check()
  await patch(phone, 'Spara ändringar')
  const saved = s.store.settings().sources.commute
  assert.equal(saved[1].allDay, true)
  assert.equal(saved[1].walk, 5)
  assert.equal(saved[0].walk, 6)
  assert.equal(saved[0].allDay, false)
  await patch(phone, 'Pausa Hamntorget 82')
  assert.equal(s.store.settings().sources.commute[1].enabled, false)
  await patch(phone, 'Aktivera Hamntorget 82')
  phone.once('dialog', (d) => d.accept())
  await patch(phone, 'Ta bort Parkvägen')
  assert.equal(s.store.settings().sources.commute.length, 2)
  assert.equal(s.store.settings().shortcuts.length, 5)
  const current = s.store.settings()
  const extra = Array.from({ length: 10 }, (_, i) => ({
    ...tram,
    tv: true,
    id: 'walk' + i,
    label: 'Promenad ' + i,
    walk: i,
  }))
  // Two earlier alternatives share the featured stop. Keep the second stop visible.
  extra[0] = { ...bus, id: 'walk0', walk: 5 }
  s.store.patch({
    revision: current.revision,
    sources: { weather, commute: [...current.sources.commute, ...extra] },
  })
  await desktop.reload()
  await button(desktop, 'Visa alla 12 resor').click()
  assert.equal(await desktop.locator('.option').count(), 11)
  await button(desktop, 'Visa färre').click()
  assert.equal(await desktop.locator('.option').count(), 2)
  assert.equal(await desktop.locator('.option .TRAM').count(), 1)
  await tv.reload()
  await tv.locator('.option').nth(1).waitFor()
  await tv.evaluate(() => document.fonts.ready)
  await shot(tv, 'sl-tv-many')
  assert.equal(await tv.locator('.train').evaluate((el) => el.scrollHeight > el.clientHeight), false)
  const bright = s.store.settings()
  s.store.patch({ revision: bright.revision, sources: { ...bright.sources, dim: true } })
  await tv.reload()
  await tv.locator('.dim .option').nth(1).waitFor()
  await shot(tv, 'sl-tv-dim')
  assert.equal(await tv.locator('.train').evaluate((el) => el.scrollHeight > el.clientHeight), false)
  assert.equal(calls.length, 2)
  const closed = s.store.settings()
  s.store.patch({
    revision: closed.revision,
    sources: { weather, commute: closed.sources.commute.map((route) => ({ ...route, enabled: false })) },
  })
  await desktop
    .getByRole('button', { name: /Uppdatera/ })
    .first()
    .click()
  await desktop.locator('.train').waitFor({ state: 'detached' })
  console.log(
    'SL comparison, editing, copy, new station, pause, removal, privacy, coalescing and accessibility passed',
  )
  for (const [id, name, quantity, category] of [
    ['1', 'Mjölk', '2 liter', 'Mejeri'],
    ['2', 'Smör', '1 paket', 'Mejeri'],
    ['3', 'Äpplen', '6 st', 'Frukt & grönt'],
    ['4', 'Gurka', '1 st', 'Frukt & grönt'],
    ['5', 'Kaffe', '500 g', ''],
  ])
    s.store.put(id, { revision: 0, name, quantity, category })
  s.store.put('6', {
    revision: 0,
    name: 'Päron',
    quantity: '4 st',
    category: 'Frukt & grönt',
    done: true,
    archived: true,
  })
  await phone.getByRole('link', { name: 'Lista', exact: true }).click()
  await button(phone, 'Köp igen').click()
  await phone.getByRole('button', { name: /Päron/ }).click()
  await phone.locator('.tick').filter({ hasText: 'Päron' }).waitFor()
  await button(phone, 'Butiksläge').click()
  await phone.getByText('Mejeri', { exact: false }).first().waitFor()
  await phone.evaluate(() => window.scrollTo(0, 0))
  await shot(phone, 'shopping-mode')
  assert.equal(await phone.locator('.aisle').count(), 3)
  assert.match(await phone.locator('.aisle').first().innerText(), /Päron/)
  await phone.locator('.tick').filter({ hasText: 'Päron' }).click()
  await phone.locator('.tick').filter({ hasText: 'Päron' }).waitFor({ state: 'hidden' })
  await button(phone, 'Ångra').click()
  await phone.locator('.tick').filter({ hasText: 'Päron' }).waitFor()
  assert.equal(s.store.list().items.find((i) => i.name === 'Päron').quantity, '4 st')
  console.log('Repeat shopping, grouping by category, check and undo passed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await s.stop()
  clean()
}
