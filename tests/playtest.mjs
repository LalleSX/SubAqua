import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const url = process.env.URL || 'http://127.0.0.1:5173/'
const faults = []
async function viewport(width, height, hasTouch = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch,
    isMobile: hasTouch,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (err) => faults.push(String(err)))
  page.on('response', (resp) => {
    if (resp.status() >= 400) faults.push(resp.url() + ' ' + resp.status())
  })
  page.on('console', (m) => {
    if (m.type() === 'error') faults.push(m.text())
  })
  await page.goto(url)
  await page.waitForSelector('#scope')
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  return page
}
async function hit(page, x, y) {
  const rect = await page.locator('#scope').boundingBox()
  await page.locator('#scope').click({ position: { x: rect.width * x, y: rect.height * y } })
}
async function tune(p) {
  await p.click('#comms')
  await p.locator('#channel').focus()
  let prev = Number.parseInt(await p.textContent('#reception'))
  let arrow = 'ArrowRight'
  while (prev < 96) {
    await p.keyboard.press(arrow)
    const power = Number.parseInt(await p.textContent('#reception'))
    if (power < prev) arrow = 'ArrowLeft'
    assert.notEqual(power, prev)
    prev = power
  }
  await p.click('#decode')
  assert.match(await p.textContent('.logs article:first-child'), /Decoded/)
  await p.click('#close')
}
try {
  const p = await viewport(1440, 900)
  const click = (selector) => p.click(selector)
  const key = (k) => p.keyboard.press(k)
  const read = (id) => p.textContent('#' + id)
  assert.equal(await read('clock'), '00:00:00')
  await click('#book')
  await key('Escape')
  await click('#sound')
  await click('#sound')
  await click('#plus')
  assert.equal(await read('range'), '4 KM')
  await click('#minus')
  await hit(p, 0.303, 0.335)
  assert.equal(await read('modalTitle'), 'Identify C-01')
  await click('#sample')
  await click('[data-type="1"]')
  assert.match(await read('penalty'), /Mismatch/)
  await click('[data-type="0"]')
  await click('#C-02')
  await click('[data-type="1"]')
  await click('#C-03')
  await click('[data-type="2"]')
  assert.match(await read('taskID'), /3\/3/)
  await click('#chart')
  await hit(p, 0.548, 0.253)
  await click('[data-rate="4"]')
  await click('#pause')
  const pausedTime = await read('clock')
  await p.waitForTimeout(600)
  assert.equal(await read('clock'), pausedTime)
  await click('#resume')
  await key('1')
  for (let i = 0; i < 6; i++) await key('w')
  await p.waitForTimeout(1500)
  await p.screenshot({ path: '/tmp/subaqua-running.png' })
  await p.getByText('Mission complete', { exact: true }).waitFor({ timeout: 45000 })
  console.log('Won by contact analysis and clicking Alpha on the map')
  await click('#next')
  await tune(p)
  assert.match(await read('taskRelay'), /200–240/)
  await key('ArrowDown')
  await p.waitForTimeout(400)
  await click('#silent')
  await click('#ping')
  assert.equal(await read('mode'), 'Active')
  await p.screenshot({ path: '/tmp/subaqua-second.png' })
  await click('#pause')
  await click('[data-mission="2"]')
  await click('#ok')
  assert.equal(await read('missionName'), 'Last Light')
  await click('#C-03')
  assert.match(await read('modalTitle'), /Weak signal/)
  await click('#boost')
  await click('#C-03')
  await click('[data-type="0"]')
  await click('#starboard')
  await click('#port')
  for (let i = 0; i < 15; i++) await key('w')
  await click('[data-rate="4"]')
  await p.locator('#modalTitle').getByText('Detected', { exact: true }).waitFor({ timeout: 30000 })
  await click('#next')
  assert.equal(await read('missionName'), 'Last Light')
  assert.equal(await read('clock'), '00:00:00')
  console.log('Tuned channel, changed missions, amplified distant signal, triggered detection and restarted')
  await p.close()
  const mobile = await viewport(390, 844, true)
  await mobile.tap('#C-01')
  await mobile.tap('[data-type="0"]')
  await mobile.tap('#silent')
  assert.equal(await mobile.textContent('#switchStatus'), 'On')
  await mobile.tap('#chart')
  await mobile.tap('#mission')
  await mobile.tap('#auto')
  await mobile.tap('#pause')
  await mobile.tap('#resume')
  await mobile.close()
  assert.deepEqual(faults, [])
  console.log('Mobile touch controls passed. No page, network or console errors.')
} finally {
  if (faults.length) console.log(faults)
  await browser.close()
}
