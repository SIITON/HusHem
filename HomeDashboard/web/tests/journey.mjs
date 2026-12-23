import axe from 'axe-core'
import { chessEnv, chess, fixture, now, weather, commute } from '../../server/test/fixtures.js'
import { templates } from '../../shared/schema.js'
import { monitor } from '../../server/src/db/health.js'
import { chromium } from 'playwright-core'
import { serve, temp } from '../../server/test/support.js'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const { dir, clean } = temp()
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
})
let s = await serve(dir)
const errors = []
async function open(width, height) {
  const p = await browser.newPage({ viewport: { width, height }, locale: 'sv-SE' })
  p.setDefaultTimeout(8500)
  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  if (s.workers.now() === now) await p.clock.setFixedTime(new Date(now))
  await p.goto(s.url)
  return p
}
const audit = async (p) => {
  await p.evaluate(axe.source)
  const violations = await p.evaluate(async () => {
    const result = await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
    return result.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])
  })
  if (violations.length) console.log(JSON.stringify(violations))
  assert.deepEqual(violations, [])
}
const shot = async (p, name) => {
  await p.evaluate(() => document.fonts.ready)
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name)
  await p.screenshot({ path: '../evidence/' + name + '.png' })
}
try {
  mkdirSync('../evidence', { recursive: true })
  const a = await open(1440, 960),
    b = await open(390, 844)
  await a.getByText('Välkommen hem').waitFor()
  await shot(a, 'welcome')
  await a.getByLabel('Hushållets namn').fill('Björkbacken')
  await a.waitForResponse((r) => r.request().method() === 'PATCH')
  await a.getByText('Anpassa Hemma').click()
  await a.getByLabel('Mall').selectOption('dice')
  await a.getByLabel('Webbläsaradress').fill('http://127.0.0.1:8091/#/tv')
  await Promise.all([
    a.waitForResponse((r) => r.request().method() === 'PATCH'),
    a.getByText('Lägg till app').click(),
  ])
  await a.getByText('Idag', { exact: true }).click()
  const input = a.getByRole('textbox', { name: 'Vara', exact: true })
  await input.fill('Havregryn')
  await input.press('Enter')
  await b.getByRole('button', { name: 'Havregryn' }).click()
  await a.locator('.tick[aria-pressed=true]').waitFor()
  for (const p of [a, b]) {
    await p.reload()
    await p.locator('.tick[aria-pressed=true]').waitFor()
    assert.equal(await p.locator('.app a').first().getAttribute('href'), 'http://127.0.0.1:8091/#/tv')
  }
  await s.stop()
  s = await serve(dir, {}, {}, s.port)
  for (const p of [a, b]) {
    await p.reload()
    await p.locator('.tick[aria-pressed=true]').waitFor()
  }
  console.log('Two browser contexts synced, reloaded and persisted after server restart.')
  await shot(a, 'local')
  await shot(b, 'local-phone')
  await s.stop()
  s = await serve(dir, { HUSKASSAN_INTERNAL_ORIGIN: 'http://127.0.0.1:1' }, { automatic: false }, s.port)
  s.store.patch({
    revision: s.store.settings().revision,
    sources: { cash: { enabled: true, tv: true } },
  })
  const history = monitor(s.store)
  const minute = 60000,
    at = Math.floor(Date.now() / minute) * minute
  ;[8, 7, 1, 0].forEach((m, i) =>
    history.record('cash', at - m * minute, i === 1 ? 'timeout' : 'ok', 10 + i),
  )
  await a.getByText('Historik', { exact: true }).first().click()
  await a.getByText(/75 % tillgänglighet/).waitFor()
  await shot(a, 'history')
  await a.getByRole('link', { name: 'TV-vy' }).click()
  await a.locator('.tv').waitFor()
  await a.getByText('HusKassan').waitFor()
  await b.getByText('Inställningar', { exact: true }).click()
  await Promise.all([
    b.waitForResponse((r) => r.request().method() === 'PATCH'),
    b.getByRole('button', { name: 'Fäst Appar' }).click(),
  ])
  await b.reload()
  await b.locator('[aria-label="Fäst Appar"][aria-pressed=true]').waitFor()
  console.log('History showed 75%, approved TV service visible, pinned layout persisted.')
  await a.close()
  await b.close()
  await s.stop()
  s = await serve(
    dir,
    { HUSKASSAN_INTERNAL_ORIGIN: 'http://127.0.0.1:1', HUSGYM_INTERNAL_ORIGIN: 'http://127.0.0.1:2' },
    { automatic: false, now: () => now, get: fixture },
  )
  s.store.patch({
    revision: s.store.settings().revision,
    name: 'Björkbacken',
    layouts: {},
    shortcuts: templates
      .slice(0, 4)
      .map(([icon, name, port]) => ({ id: icon, name, icon, url: 'http://127.0.0.1:' + port + '/' })),
    sources: { commute, weather, cash: { enabled: true, tv: true }, gym: { enabled: true, tv: true } },
  })
  for (const [id, name, quantity] of [
    ['1', 'Mjölk', '2 liter'],
    ['2', 'Surdegsbröd', '1 st'],
    ['3', 'Äpplen', '6 st'],
  ])
    s.store.put(id, { revision: 0, name, quantity })
  for (const id of ['cash', 'gym']) monitor(s.store).record(id, now, 'ok', 16)
  await s.send('overview?visible=commute,weather')
  const desktop = await open(1440, 1000),
    phone = await open(390, 844)
  for (const [p, name] of [
    [desktop, 'desktop'],
    [phone, 'phone'],
  ]) {
    await p.locator('.train').waitFor()
    assert.match(await p.locator('.train').innerText(), /07:34/)
    await p.getByText('Gå om 3 min', { exact: true }).waitFor()
    await p.getByText('10 % risk för nederbörd').waitFor()
    await shot(p, name)
    await audit(p)
    await p.getByText('Sex timmar').click()
    assert.equal(await p.locator('.strip div').count(), 6)
  }
  console.log('07:34 departure and six-slot weather cards rendered on desktop and phone.')
  for (const p of [desktop, phone]) {
    await p.getByRole('link', { name: 'Lista', exact: true }).click()
    await p.getByRole('button', { name: 'Mängd och kategori' }).click()
    await p.getByLabel('Mängd', { exact: true }).fill('2 kg')
    await p.getByLabel('Kategori', { exact: true }).fill('Frukt')
    const entry = p.getByRole('textbox', { name: 'Vara', exact: true })
    const name = p === phone ? 'Apelsiner' : 'Päron'
    await p.route('**/api/list/*', (route) => route.abort(), { times: 1 })
    await entry.fill(name)
    await entry.press('Enter')
    await p.getByRole('alert').getByText('Försök igen').waitFor()
    await shot(p, 'retry-' + p.viewportSize().width)
    await p.getByText('Försök igen').click()
    await p.locator('.tick').filter({ hasText: name }).waitFor()
    await p.reload()
    await p.locator('.tick').filter({ hasText: name }).waitFor()
    await audit(p)
    if (p === phone) {
      await p.getByText('Arkivera klara').click()
      await p.locator('.tick').filter({ hasText: 'Havregryn' }).waitFor({ state: 'hidden' })
      await p.getByText('Arkiverade varor').click()
      await p.getByRole('button', { name: 'Återställ', exact: true }).click()
      await p.locator('.tick[aria-pressed=false]').filter({ hasText: 'Havregryn' }).waitFor()
    }
    await p.getByRole('link', { name: 'Inställningar', exact: true }).click()
    await p.getByText('Ordna kort').waitFor()
    await audit(p)
    await p.getByRole('button', { name: 'Redigera Solbacka 40' }).click()
    await p.getByRole('button', { name: 'Byt hållplats' }).click()
    await p.getByLabel('Sök hållplats').fill('Solb')
    await p.getByRole('button',{name:'Solbacka · 1001'}).click()
    await p.getByLabel('Linje', { exact: true }).fill('40')
    await p.getByRole('button', { name: 'Spara ändringar' }).click()
    await p.locator('#resor').getByText('Sparat', { exact: true }).waitFor()
  }
  console.log(
    'Both sizes passed keyboard input, retry, reload, local stop search and automated WCAG checks.',
  )
  await desktop.close()
  await phone.close()
  await s.stop()
  s = await serve(
    dir,
    {
      ...chessEnv,
      HUSKASSAN_INTERNAL_ORIGIN: 'http://127.0.0.1:1',
      HUSGYM_INTERNAL_ORIGIN: 'http://127.0.0.1:2',
    },
    {
      automatic: false,
      now: () => now,
      get: async (url) => (url.endsWith('summary') ? chess : fixture(url)),
    },
  )
  s.store.patch({
    revision: s.store.settings().revision,
    sources: { ...s.store.settings().sources, chess: { enabled: true } },
  })
  s.store.put('private', { revision: 0, name: 'Privat vara' })
  const auth = { username: 'test', password: chessEnv.APP_PASSWORD }
  const owner = await browser.newPage({ httpCredentials: auth })
  await owner.goto(s.url)
  await owner.getByText('Gå till analys').waitFor({ timeout: 9000 })
  assert.equal(
    await owner.getByText('Gå till analys').getAttribute('href'),
    'http://chess.invalid:7777/#/review',
  )
  const tv = await browser.newPage({ httpCredentials: auth, viewport: { width: 1920, height: 1080 } })
  await tv.clock.setFixedTime(new Date(now))
  const responses = []
  tv.on('response', (r) => {
    if (r.url().includes('/api/')) responses.push(r)
  })
  await tv.goto(s.url + '/#/tv')
  await tv.getByText('Gå om 3 min').waitFor({ timeout: 8500 })
  await shot(tv, 'tv')
  await audit(tv)
  assert.equal(await tv.evaluate(() => document.documentElement.scrollHeight), 1080)
  assert.ok(responses.length)
  const forbidden =
    /Privat vara|Björkbacken|fixture-(token|access)|chess|unreviewedGames|duePositions|Solbacka|Havregryn|127\.0\.0\.1/i
  for (const r of responses) {
    assert.equal(new URL(r.url()).pathname, '/api/tv')
    assert.doesNotMatch(await r.text(), forbidden)
  }
  assert.doesNotMatch(await tv.locator('body').innerHTML(), forbidden)
  assert.deepEqual(await tv.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0])
  console.log('Owner summary verified. 1920 × 1080 TV used only /api/tv, no private markup or storage.')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await s.stop()
  clean()
}
