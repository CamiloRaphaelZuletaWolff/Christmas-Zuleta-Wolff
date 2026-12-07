// QA visual en teléfonos con WebKit (motor de Safari).
// Uso: node scripts/shoot-phones.mjs <carpeta-salida> [url]
import { webkit, devices } from 'playwright'

const out = process.argv[2] || 'shots'
const url = process.argv[3] || 'http://localhost:5173/'

const PHONES = [
  ['iphone-se', devices['iPhone SE']],
  ['iphone-13', devices['iPhone 13']],
  ['iphone-15-max', devices['iPhone 15 Pro Max']],
  ['android-360', { ...devices['Galaxy S9+'], defaultBrowserType: undefined }],
]

const browser = await webkit.launch()
try {
  for (const [name, dev] of PHONES) {
    const { defaultBrowserType: _ignored, ...opts } = dev
    const ctx = await browser.newContext(opts)
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(url)
    await page.waitForSelector('.hero__canvas.is-ready', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(1500)
    const ready = !!(await page.$('.hero__canvas.is-ready'))
    await page.screenshot({ path: `${out}/${name}.png` })
    await page.evaluate(() => window.scrollTo({ top: innerHeight * 0.45, behavior: 'instant' }))
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${out}/${name}-scroll.png` })
    console.log(name, opts.viewport, 'ready3D=', ready, 'errors=', JSON.stringify(errors))
    await ctx.close()
  }
} finally {
  await browser.close()
}
