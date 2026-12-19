// Left navigation must replace the active page, including its DOM, on every transition.
// Real renderer reconciliation is the regression boundary: a newly visible page alone can
// conceal an orphaned previous page when sibling React keys collide.
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'

const VIEWS = {
  loot: '[data-testid="loot-tab-ledger"]',
  epics: '[data-testid="epic-board"]',
  quests: '[data-testid="quests-view"]',
  skills: '[data-testid="skills-view"]',
  aa: '[data-testid="aa-view"]',
  overview: '[data-testid="overview-grid"]',
  overlays: '[data-testid="overlays-view"]'
} as const

type View = keyof typeof VIEWS

async function select(page: Page, view: View): Promise<void> {
  await page.locator(`[data-testid="nav-${view}"]`).click({ timeout: 30_000 })
  await page.locator(VIEWS[view]).waitFor({ state: 'visible', timeout: 60_000 })
  // Wait through a lazy chunk's Suspense transition. Count DOM nodes rather than visible
  // elements: a stale page hidden behind the replacement is still a failed replacement.
  const active = await settle(() => page.evaluate(selectors =>
    Object.fromEntries(Object.entries(selectors).map(([name, selector]) => [name, document.querySelectorAll(selector).length])), VIEWS),
  counts => Object.entries(counts).every(([name, count]) => count === (name === view ? 1 : 0)),
  { timeoutMs: 10_000 })
  check(`navigation to ${view} mounts exactly one destination page`, active[view] === 1, JSON.stringify(active))
  for (const prior of Object.keys(VIEWS) as View[]) {
    if (prior === view) continue
    check(`${prior} DOM is absent after navigation to ${view}`, active[prior] === 0, JSON.stringify(active))
  }
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-copy.log')
  const page = await mainWindow(app)
  const keyWarnings: string[] = []
  const pageErrors: string[] = []
  page.on('console', message => {
    const value = message.text()
    if (/same key|unique.*key|duplicate.*key/i.test(value)) keyWarnings.push(value)
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  try {
    await page.locator('[data-testid="nav-overview"]').waitFor({ timeout: 60_000 })
    // The exact reported failure and its reverse, then both conditional and self-gated
    // pages. Repeat after every chunk has loaded to exercise the synchronous lazy path.
    const route: View[] = ['loot', 'epics', 'loot', 'quests', 'epics', 'skills', 'aa', 'loot', 'overlays', 'overview', 'epics', 'loot', 'epics', 'overview']
    for (const view of route) await select(page, view)
    check('left navigation produces no duplicate or missing React key warnings', keyWarnings.length === 0, keyWarnings.join(' | '))
    check('left navigation produces no renderer exceptions', pageErrors.length === 0, pageErrors.join(' | '))
  } catch (error) {
    check('the navigation replacement regression completed', false, String(error))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'nav-view-replacement')
    await close()
  }
  reportRun()
}
void main()
