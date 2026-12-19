// Cross-window Epic Tracker wiring, using the app's real progress seam and watched exports.
import type { ElectronApplication, Page } from 'playwright-core'
import type { OverlayConfig } from '../../src/shared/types'
import type { QuestProgressState } from '../../src/shared/quests/types'
import { parseQuestOverlay } from '../../src/shared/quests/questOverlay'
import { EPIC_OVERLAY_KEY, EPIC_OVERLAY_SUMMARY_KEY } from '../../src/shared/quests/epicOverlay'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, makeUserData, overlayWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, writeInventoryItems } from './logFixture.mjs'
import { mainClipboard } from './questOverlayWaySteps.mjs'

interface MainBridge {
  toggleOverlay: (kind: string) => Promise<boolean>
  getQuestProgress: () => Promise<QuestProgressState>
  setCharacter: (path: string) => Promise<unknown>
}
interface OverlayBridge {
  getConfig: () => Promise<OverlayConfig>
  setConfig: (patch: Partial<OverlayConfig>) => Promise<OverlayConfig>
}
const ROOT = '[data-testid="epic-overlay"]'
const ROW = '[data-testid="quest-overlay-row"]'
const DONE = '[data-testid="quest-overlay-done"]'
const text = (p: Page, sel: string): Promise<string> => p.locator(sel).textContent().then(t => t ?? '')
const getProgress = (page: Page): Promise<QuestProgressState> => page.evaluate(() =>
  (window as unknown as { eq: MainBridge }).eq.getQuestProgress())
const config = (page: Page): Promise<OverlayConfig> => page.evaluate(() =>
  (window as unknown as { eqOverlay: OverlayBridge }).eqOverlay.getConfig())
const toggle = (page: Page, kind: string): Promise<boolean> => page.evaluate(k =>
  (window as unknown as { eq: MainBridge }).eq.toggleOverlay(k), kind)
const switchTo = (page: Page, path: string): Promise<unknown> => page.evaluate(p =>
  (window as unknown as { eq: MainBridge }).eq.setCharacter(p), path)
const stored = (page: Page, key: string): Promise<string> => page.evaluate(k => localStorage.getItem(k) ?? '', key)

async function open(page: Page, app: ElectronApplication): Promise<{ epic: Page; quests: Page }> {
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  await page.click('[aria-label="Floating DPS overlays"]')
  await page.waitForSelector('[data-testid="overlay-menu-epic"]')
  check('Epic Tracker is its own Overlays menu entry', (await text(page, '[data-testid="overlay-menu-epic"]')).includes('Epic Tracker'))
  await page.click('[data-testid="overlay-menu-epic"]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('[role="menu"]', { state: 'hidden' })
  const epic = await overlayWindow(app, 'epic')
  if (!epic) throw new Error('Epic Tracker window did not open')
  await epic.waitForSelector(ROOT, { timeout: 60_000 })
  await toggle(page, 'quests')
  const quests = await overlayWindow(app, 'quests')
  if (!quests) throw new Error('Quests window did not open')
  await quests.waitForSelector('[data-testid="quest-overlay"]')
  check('Epic Tracker and Quests render simultaneously', !epic.isClosed() && !quests.isClosed())
  return { epic, quests }
}

async function settings(epic: Page, quests: Page): Promise<void> {
  const before = await config(quests)
  await epic.evaluate(() => (window as unknown as { eqOverlay: OverlayBridge }).eqOverlay.setConfig({ bgAlpha: 0.65, textScale: 1.2, questOverlay: { ready: false, focus: false } }))
  const own = await settle(() => config(epic), c => c.bgAlpha === 0.65 && c.questOverlay?.ready === false, { timeoutMs: 10_000 })
  check('Epic Tracker saves its independent opacity, font and filters', own.bgAlpha === 0.65 && own.textScale === 1.2 && own.questOverlay?.ready === false)
  check('Quests settings do not change with Epic Tracker', JSON.stringify(await config(quests)) === JSON.stringify(before))
  await epic.click('[data-testid="quest-overlay-focus"]')
  await epic.waitForSelector(`${ROOT}[data-focus="true"]`)
  await epic.click('[data-testid="quest-overlay-focus"]')
  await epic.click('[data-testid="quest-overlay-sort-zone"]')
  await epic.waitForSelector(`${ROOT}[data-sort="zone"]`)
  await epic.click('[data-testid="quest-overlay-sort-next"]')
}

async function guidance(app: ElectronApplication, epic: Page): Promise<void> {
  const original = await mainClipboard(app)
  try {
    for (const [kind, command] of [['way', '/waypoint '], ['say', '/say ']] as const) {
      const button = epic.locator(`[data-testid="quest-overlay-${kind}"] button`).first()
      await button.waitFor({ timeout: 15_000 })
      await button.click()
      const noteId = kind === 'way' ? 'quest-overlay-note' : 'quest-overlay-say-note'
      const copied = await settle(() => text(epic, `[data-testid="${noteId}"]`), t => t.startsWith('Copied ' + command), { timeoutMs: 10_000 })
      check(`the epic ${kind} control copies the verified command`, copied.startsWith('Copied ' + command) && (await mainClipboard(app)).startsWith(command), copied)
    }
  } finally {
    await mainClipboard(app, original)
  }
  await epic.click('[data-testid="quest-overlay-ready"]')
  await epic.waitForSelector(`${ROOT}[data-ready="true"]`)
  const payload = parseQuestOverlay(await stored(epic, EPIC_OVERLAY_KEY))
  const blocked = new Set(payload.rows.filter(r => r.state !== 'done' && r.lacks.some(l => !l.unknown)).map(r => r.key))
  const visibleKeys = await epic.locator(ROW).evaluateAll(els => els.map(el => el.getAttribute('data-key') ?? ''))
  check('Ready hides objectives with known missing prerequisites', blocked.size > 0 && visibleKeys.every(k => !blocked.has(k)))
  await epic.click('[data-testid="quest-overlay-ready"]')
  await epic.waitForSelector(`${ROOT}[data-ready="false"]`)
}

async function manual(page: Page, epic: Page): Promise<void> {
  await epic.waitForSelector(`${DONE}:not(:disabled):not(:checked)`, { timeout: 60_000 })
  const before = await getProgress(page)
  const beforeSummary = JSON.parse(await stored(epic, EPIC_OVERLAY_SUMMARY_KEY)) as { epics: { code: string; done: number }[] }
  const beforeDone = beforeSummary.epics.find(e => e.code === 'PAL')!.done
  const keysBefore = Object.keys(before.ticks)
  await epic.locator(`${DONE}:not(:disabled):not(:checked)`).first().click()
  const after = await settle(() => getProgress(page), p => Object.entries(p.ticks).some(([k, v]) => v === true && !keysBefore.includes(k)), { timeoutMs: 15_000 })
  check('manual Done crosses back to the main window progress store', Object.entries(after.ticks).some(([k, v]) => v === true && !keysBefore.includes(k)))
  await page.click('[data-testid="nav-epics"]')
  await page.waitForSelector('[data-testid="epic-board"]', { timeout: 60_000 })
  const paladin = page.locator('[data-testid="epic-PAL"] progress')
  const done = await settle(async () => Number(await paladin.getAttribute('value')), value => value > beforeDone, { timeoutMs: 15_000 })
  check('the main Epic Tracker reads the overlay completion', done > beforeDone, `${beforeDone} -> ${done}`)
}

async function sameCharacterRebuild(page: Page, epic: Page, path: string): Promise<void> {
  const before = await getProgress(page)
  await switchTo(page, path)
  await settle(() => stored(epic, EPIC_OVERLAY_KEY), raw => {
    const payload = parseQuestOverlay(raw)
    return payload.loaded && payload.rows.some(r => r.box !== null && !r.box.disabled)
  }, { timeoutMs: 20_000 })
  await manual(page, epic)
  const after = await getProgress(page)
  check('manual completion still synchronizes after rebuilding the same character',
    Object.entries(after.ticks).some(([key, value]) => value === true && before.ticks[key] !== true))
}

function paladinFinished(raw: string): boolean {
  const summary = JSON.parse(raw) as { epics: { code: string; done: number; total: number; finished: boolean }[] }
  const epic = summary.epics.find(e => e.code === 'PAL')
  return epic?.finished === true && epic.done === epic.total
}

async function main(): Promise<void> {
  buildIfStale()
  const userData = makeUserData()
  const log = stageFixture('e2e-copy.log', { others: { Other: 'e2e-copy.log' } })
  let rig: Awaited<ReturnType<typeof launchOnFixture>> | undefined
  let page: Page | undefined
  const errors: string[] = []
  try {
    rig = await launchOnFixture(log, { userData })
    page = await mainWindow(rig.app)
    page.on('pageerror', e => errors.push(e.message))
    await switchTo(page, log.logPath)
    const { epic, quests } = await open(page, rig.app)
    epic.on('pageerror', e => errors.push('epic: ' + e.message))
    quests.on('pageerror', e => errors.push('quests: ' + e.message))
    await settings(epic, quests)
    // Selecting a class is driven through the real checkbox, never a fabricated payload.
    await epic.waitForSelector('[data-testid="epic-overlay-class-PAL"]', { timeout: 60_000 })
    const checkedIds = await epic.locator('[data-testid^="epic-overlay-class-"]:checked').evaluateAll(els => els.map(el => el.getAttribute('data-testid')!))
    for (const id of checkedIds) await epic.getByTestId(id).uncheck()
    await epic.locator('[data-testid="epic-overlay-class-PAL"]').check()
    await settle(() => stored(epic, EPIC_OVERLAY_KEY), s => {
      const payload = parseQuestOverlay(s)
      return payload.loaded && payload.plan === 1 && payload.rows.length > 0 && payload.rows.every(r => r.quests.includes('Paladin Epic Quest'))
    }, { timeoutMs: 20_000 })
    const shownRows = await settle(() => countOf(epic, ROW), count => count > 0, { timeoutMs: 15_000 })
    check('a selected epic publishes objectives without adding general quests to the plan', shownRows > 0 && (await getProgress(page)).plan.length === 0)
    await guidance(rig.app, epic)
    await manual(page, epic)
    await sameCharacterRebuild(page, epic, log.logPath)
    const primitiveTicks = (await getProgress(page)).ticks
    await switchTo(page, log.others.Other)
    const fresh = await settle(() => getProgress(page), p => Object.keys(p.ticks).length === 0, { timeoutMs: 20_000 })
    check('switching characters does not inherit manual epic checks', Object.keys(fresh.ticks).length === 0)
    await switchTo(page, log.logPath)
    const restored = await settle(() => getProgress(page), p => JSON.stringify(p.ticks) === JSON.stringify(primitiveTicks), { timeoutMs: 20_000 })
    check('switching back preserves the original character checks', JSON.stringify(restored.ticks) === JSON.stringify(primitiveTicks))
    writeInventoryItems(log.installDir, ['Fiery Defender'])
    const completed = await settle(() => stored(epic, EPIC_OVERLAY_SUMMARY_KEY), s => {
      const summary = JSON.parse(s || '{"epics":[]}') as { epics: { code: string; finished: boolean }[] }
      return summary.epics.some(e => e.code === 'PAL' && e.finished)
    }, { timeoutMs: 30_000 })
    check('a watched inventory reward completes the epic automatically', paladinFinished(completed))
    check('inventory detection never adds manual checks', JSON.stringify((await getProgress(page)).ticks) === JSON.stringify(primitiveTicks))
    await toggle(page, 'quests')
    await settle(() => Promise.resolve(quests.isClosed()), b => b, { timeoutMs: 10_000 })
    check('closing Quests leaves Epic Tracker running', quests.isClosed() && !epic.isClosed())
    await rig.close()
    rig = await launchOnFixture(log, { userData })
    page = await mainWindow(rig.app)
    const restarted = await overlayWindow(rig.app, 'epic')
    if (!restarted) throw new Error('Epic Tracker visibility did not survive restart')
    await restarted.waitForSelector(ROOT, { timeout: 60_000 })
    const saved = await config(restarted)
    check('Epic Tracker visibility and independent settings survive application restart', saved.bgAlpha === 0.65 && saved.textScale === 1.2 && saved.questOverlay?.ready === false)
    await toggle(page, 'epic')
    await settle(() => Promise.resolve(restarted.isClosed()), b => b, { timeoutMs: 10_000 })
    check('Epic Tracker closes successfully', restarted.isClosed())
    check('no renderer page errors', errors.length === 0, errors.join(' | '))
  } catch (err) {
    check('the dedicated Epic Tracker spec completed', false, String(err))
  } finally {
    if (page && failures.length) await dumpArtifacts(page, 'epic-overlay')
    await rig?.close()
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}
void main()
