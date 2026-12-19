// Controlled upgrade of the installed, unmodified 1.0.1 application. Only the in-memory
// provider URL is redirected to this candidate's exact production manifest and installer.
import assert from 'node:assert/strict'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { basename, join, resolve } from 'node:path'
import { _electron, type Page } from 'playwright-core'

async function waitForDownload(page: Page, expected: string): Promise<void> {
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline) {
    const status = await page.evaluate(() =>
      (window as unknown as { eq: { getUpdateStatus: () => Promise<{ state: string; version?: string }> } }).eq.getUpdateStatus())
    if (status.state === 'error') throw new Error(JSON.stringify(status))
    if (status.state === 'ready' && status.version === expected) return
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error(`Installed updater did not finish downloading ${expected} within 180 seconds`)
}

if (process.platform !== 'win32') throw new Error('The installed updater check requires Windows')
const [installedExe, candidateDir] = process.argv.slice(2)
if (!installedExe || !candidateDir) throw new Error('Usage: check-update.mts <installed exe> <candidate dir>')
const dir = resolve(candidateDir)
const manifest = readFileSync(join(dir, 'quest.yml'), 'utf8')
const version = /^version: (.+)$/m.exec(manifest)?.[1].trim()
const installer = /^path: (.+)$/m.exec(manifest)?.[1].trim()
assert.ok(version && installer && installer === basename(installer))
assert.notEqual(version, '1.0.1')
const allowed = new Set(['quest.yml', installer, `${installer}.blockmap`])
const requests: string[] = []
const server = createServer((req, res) => {
  const name = new URL(req.url ?? '/', 'http://localhost').pathname.slice(1)
  requests.push(name)
  console.log(`[update-feed] ${req.method ?? 'unknown'} ${name} range=${req.headers.range ?? 'none'}`)
  if (!allowed.has(name)) { res.writeHead(404).end(); return }
  const file = join(dir, name)
  res.writeHead(200, { 'Content-Length': statSync(file).size, 'Content-Type': 'application/octet-stream' })
  createReadStream(file).pipe(res)
})
await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
const address = server.address()
assert.ok(address && typeof address === 'object')
const feed = `http://127.0.0.1:${String(address.port)}/`
const app = await _electron.launch({ executablePath: installedExe, timeout: 60_000 })
try {
  const diagnostics = await app.evaluateHandle(({ app: application }, url) => {
    if (application.getVersion() !== '1.0.1') throw new Error('Expected the public 1.0.1 application')
    // Node's built-in loader is available in ordinary main-context evaluation; debugger-only
    // require is not (Playwright enables that command-line API only for its own bootstrap).
    const req = process.getBuiltinModule('node:module').createRequire(`${application.getAppPath()}/package.json`)
    const config = (req('node:fs') as typeof import('node:fs')).readFileSync(`${process.resourcesPath}/app-update.yml`, 'utf8')
    if (!config.includes('url: https://github.com/cadetmedia/EQ-Companion-Quest/releases/download/quest-stable/') || !config.includes('channel: quest')) throw new Error('Installed 1.0.1 has the wrong update feed')
    const updater = (req('electron-updater') as typeof import('electron-updater')).autoUpdater
    updater.setFeedURL({ provider: 'generic', url, channel: 'quest' })
    const probe = { downloadedFile: '', version: '' }
    updater.on('update-downloaded', event => {
      probe.downloadedFile = event.downloadedFile
      probe.version = event.version
    })
    return probe
  }, feed)
  const page = await app.firstWindow()
  await page.waitForFunction(() => typeof (window as unknown as { eq?: { checkForUpdates?: unknown } }).eq?.checkForUpdates === 'function')
  await page.evaluate(() => (window as unknown as { eq: { checkForUpdates: () => Promise<unknown> } }).eq.checkForUpdates())
  await waitForDownload(page, version)
  const downloaded = await diagnostics.jsonValue()
  console.log(`[update-feed] ready=${JSON.stringify(downloaded)} requests=${JSON.stringify(requests)}`)
  assert.equal(downloaded.version, version, 'the downloaded event names the candidate')
  assert.ok(downloaded.downloadedFile, 'the installed updater reports its staged installer path')
  const digest = (file: string): string => createHash('sha512').update(readFileSync(file)).digest('base64')
  assert.equal(digest(downloaded.downloadedFile), digest(join(dir, installer)), 'the staged installer is byte-identical to the production candidate')
  assert.ok(requests.includes('quest.yml'), '1.0.1 requested the Quest manifest')
  assert.ok(requests.includes(installer), `1.0.1 downloaded the candidate installer; requests=${JSON.stringify(requests)}`)
  console.log(`Installed 1.0.1 detected and downloaded ${version} from the controlled Quest feed`)
  const exited = app.waitForEvent('close', { timeout: 90_000 })
  await page.evaluate(() => (window as unknown as { eq: { installUpdate: () => Promise<void> } }).eq.installUpdate()).catch((error: unknown) => {
    if (!/closed|destroyed/i.test(String(error))) throw error
  })
  await exited
  console.log('The installed application applied its downloaded update through update:install')
} finally {
  await app.close().catch(() => undefined)
  await new Promise<void>((r, reject) => server.close(e => e ? reject(e) : r()))
}
