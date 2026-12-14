import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--disable-dev-shm-usage'],
})
const page = await browser.newPage()
page.on('pageerror', console.log)
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text())
})
await page.goto(process.env.URL || 'http://127.0.0.1:5173/')
await page.waitForSelector('#scope')
await page.evaluate(() => document.fonts.ready)
const snap = async (width, height, name) => {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(330)
  await page.screenshot({ path: '/tmp/subaqua-' + name + '.png', fullPage: true })
}
await snap(1440, 900, 'wide')
await snap(1280, 720, 'narrow')
await snap(390, 844, 'phone')
await snap(320, 640, 'small')
await snap(800, 1024, 'portrait')
await snap(1920, 1080, 'hd')
await snap(1024, 768, 'tablet')
await page.click('#C-01')
await snap(1366, 820, 'contact')
await page.click('#close')
await page.click('#chart')
await snap(1440, 900, 'chart')
await browser.close()
