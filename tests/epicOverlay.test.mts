import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { QuestData } from '../src/shared/types'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { addBeastlord } from '../src/shared/quests/epicRoutes'
import { epicReader } from '../src/shared/quests/epicTracker'
import { buildEpicOverlay, epicOverlaySelection, EPIC_OVERLAY_KEY, EPIC_OVERLAY_TICK_KEY } from '../src/shared/quests/epicOverlay'
import { QUEST_OVERLAY_KEY, QUEST_OVERLAY_TICK_KEY, questOverlayTickRequest, parseQuestOverlayTick, questOverlayTickWrite, parseQuestOverlay } from '../src/shared/quests/questOverlay'
import { setTicks } from '../src/shared/quests/questProgressStore'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questOverlayView } from '../src/shared/quests/questOverlayView'
import { EMPTY_QUEST_EVIDENCE as empty, EMPTY_QUEST_PROGRESS as initial } from '../src/shared/quests/types'
const json = (name: string): unknown => JSON.parse(readFileSync('src/renderer/src/data/eqlegends/' + name + '.json', 'utf8'))
const { quests } = json('quests') as QuestData
const pack = addBeastlord({ quests, ...loadQuestPack({ quests, details: json('questDetails'), items: json('questItems'), npcs: json('questNpcs') }) })
const data = { ...pack, byPage: new Map(pack.quests.map(q => [q.page, q])) }
const read = epicReader()

test('epic payload is independent of general quest plan, with explicit multi-class selection', () => {
  assert.notEqual(EPIC_OVERLAY_KEY, QUEST_OVERLAY_KEY)
  assert.notEqual(EPIC_OVERLAY_TICK_KEY, QUEST_OVERLAY_TICK_KEY)
  const epics = read(data, initial, empty)
  const p = buildEpicOverlay(epics, ['WIZ', 'SHD'], initial, { loading: false })
  assert.equal(p.plan, 2)
  assert.ok(p.rows.length > 0)
  assert.ok(p.rows.every(r => ['Wizard Epic Quest','Shadow Knight Epic Quest'].includes(r.quests[0])))
  assert.ok(!p.rows.some(r => r.verb.includes('Cazic’s Skin')))
  assert.deepEqual(parseQuestOverlay(JSON.stringify(p)).rows, p.rows)
  assert.equal(buildEpicOverlay(epics, [], initial, { loading: false }).rows.length, 0)
})

test('manual ticks use stable seam keys and rebuilt tracker progress; fresh character has no ticks', () => {
  const epics = read(data, initial, empty)
  const p = buildEpicOverlay(epics, ['MNK'], initial, { loading: false })
  const row = p.rows.find(r => r.box && !r.box.disabled)!
  const req = parseQuestOverlayTick(questOverlayTickRequest(row, 1))!
  const tick = questOverlayTickWrite(req, p.rows)!
  assert.ok(tick.keys.every(k => k.startsWith('Monk Epic Quest|')))
  const changed = setTicks(initial, tick.keys, tick.next)
  const after = read(data, changed, empty)
  assert.ok(after.find(e => e.code === 'MNK')!.done > epics.find(e => e.code === 'MNK')!.done)
  assert.ok(!buildEpicOverlay(after, ['MNK'], changed, { loading: false }).rows.some(r => r.key === row.key))
  assert.ok(buildEpicOverlay(read(data, initial, empty), ['MNK'], initial, { loading: false }).rows.some(r => r.key === row.key))
  assert.deepEqual(initial.ticks, {})
  assert.equal(questOverlayTickWrite(req, buildEpicOverlay(after, ['MNK'], changed, { loading: false }).rows), null)
})

test('inventory counts and final rewards follow epicReader without persisting inferred ticks', () => {
  const evidence = { ...empty, held: { [questCountKey('Robe of the Lost Circle')]: 1, [questCountKey('A Metal Pipe')]: 1 } }
  const epics = read(data, initial, evidence)
  const monk = epics.find(e => e.code === 'MNK')!
  const p = buildEpicOverlay(epics, ['MNK'], initial, { loading: false })
  assert.ok(p.rows.some(r => r.count?.includes('1 / 2')))
  const multi = p.rows.find(r => r.inHand)!
  assert.ok(multi.focus!.inputs.length > 1)
  assert.ok(multi.focus!.inputs.every(i => i.label.includes(' / ')))
  assert.equal(multi.count, undefined, 'multiple named supplies use the shared focus card, preserving room for objective controls')
  assert.equal(monk.next!.zone, 'Chardok')
  const complete = read(data, initial, { ...empty, held: { [questCountKey('Celestial Fists +10')]: 1 } })
  const done = complete.find(e => e.code === 'MNK')!
  assert.equal(done.done, done.total)
  assert.equal(buildEpicOverlay(complete, ['MNK'], initial, { loading: false }).rows.length, 0)
  assert.deepEqual(initial.ticks, {})
})

test('Ready, Focus, zones, waypoint and dialogue use existing overlay models', () => {
  const p = buildEpicOverlay(read(data, initial, empty), ['SHD','SHM','MNK'], initial, { loading: false })
  const ready = questOverlayView(p.rows, { sort: 'next', ready: true, focus: false })
  assert.ok(ready.groups.flatMap(g => g.rows).every(r => r.lacks.every(l => l.unknown)))
  assert.ok(questOverlayView(p.rows, { sort: 'next', ready: false, focus: true }).shown <= p.rows.length)
  assert.ok(p.rows.some(r => r.way && Number.isFinite(r.way.x)))
  assert.ok(p.rows.some(r => r.says?.length))
  const zones = questOverlayView(p.rows, { sort: 'zone', ready: false, focus: false, here: 'Chardok', onlyHere: true })
  assert.ok(zones.groups.flatMap(g => g.rows).every(r => r.zone === 'Chardok'))
})

test('loading, missing data and invalid saved selections are graceful', () => {
  assert.equal(buildEpicOverlay(read(data, initial, empty), ['MNK'], initial, { loading: true }).rows.length, 0)
  assert.deepEqual(epicOverlaySelection('{', ['MNK']), ['MNK'])
  assert.deepEqual(epicOverlaySelection('["MNK","MNK",1]', []), ['MNK'])
  assert.deepEqual(epicReader()({ ...data, byPage: new Map() }, initial, empty), [])
})
