import { mkdirSync, writeFileSync } from 'node:fs'
import { buildIfStale } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'
import type { Locator } from 'playwright-core'
async function main() {
  mkdirSync('quest-screenshots', { recursive: true })
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-copy.log')
  try {
    const page = await mainWindow(app)
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60000 })
    const win = await app.browserWindow(page)
    await win.evaluate(w => { w.unmaximize(); w.webContents.setZoomFactor(1); w.show(); w.focus() })
    if (!await resizeMainWindow(app, page, { width: 1600, height: 1000 })) throw Error('Window resize failed')
    const board = page.getByTestId('epic-board')
    await page.getByTestId('nav-epics').click({ timeout: 30000 })
    await board.getByTestId('epic-MNK').waitFor({ timeout: 60000 })
    await page.waitForFunction(() => !document.body.innerText.includes('Waiting for character progress'), { timeout: 60000 })
    const shot = async (name: string) => {
      await page.waitForTimeout(1000)
      const bytes = await win.evaluate(async w => { const image = await w.webContents.capturePage(undefined, { stayHidden: false, stayAwake: true }); return Array.from(image.toPNG()) })
      if (!bytes.length) throw Error('Empty capture: ' + name)
      writeFileSync('quest-screenshots/' + name + '.png', Buffer.from(bytes))
    }
    const button = (name: string) => board.getByRole('button', { name, exact: true })
    const expand = async (loc: Locator) => {
      await loc.waitFor({ timeout: 30000 })
      if (await loc.getAttribute('open') === null) await loc.locator(':scope > summary').click()
      await loc.scrollIntoViewIfNeeded()
    }
    await shot('01-dashboard')
    await button('Smart Route').click()
    const route = board.getByTestId('epic-smart-route')
    await route.getByRole('button', { name: 'Clear', exact: true }).click()
    for (const name of ['Monk','Paladin','Enchanter']) await route.getByRole('checkbox', { name, exact: true }).check()
    await route.getByPlaceholder('Zone name').fill('Cabilis')
    await route.getByText(/reachable stops/).waitFor({ timeout: 60000 })
    await shot('02-smart-route')
    await button('Smart Route').click()
    await board.getByTestId('epic-MNK').locator('.ep-entry').click()
    await expand(board.getByTestId('epic-prerequisites').first())
    await shot('03-prerequisites')
    await button('‹ All epics').click()
    await button('Objectives by zone').click()
    const zones = board.getByTestId('epic-zone-objectives')
    await expand(zones.locator('details.ep-section').first())
    await shot('04-zone-objectives')
    await button('Shared items').click()
    await board.getByTestId('epic-shared-items').locator('tbody tr').first().waitFor()
    await shot('05-shared-items')
    await button('Shared items').click()
    await board.getByTestId('epic-BST').locator('.ep-entry').click()
    await button('Expand all').click()
    const npc = board.getByTestId('epic-npc-guide').first()
    await expand(npc)
    await shot('06-npc-guide')
    await button('‹ All epics').click()
    await button('Data review').click()
    await board.getByTestId('epic-verification').waitFor()
    await shot('07-data-review')
  } finally { await close() }
}
void main().catch(e => { console.error(e); process.exitCode = 1 })
