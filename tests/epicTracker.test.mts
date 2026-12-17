import { epicNpcGuide } from '../src/shared/quests/epicNpcGuide'
import { epicDataIssues, epicSourceSummary } from '../src/shared/quests/epicVerification'
import { epicZoneObjectives } from '../src/shared/quests/epicZoneObjectives'
import { epicSharedItems } from '../src/shared/quests/epicSharedItems'
import { epicPrerequisites, epicPrerequisiteIndex } from '../src/shared/quests/epicPrerequisites'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { QuestData } from '../src/shared/types'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import { addBeastlord, EPICS } from '../src/shared/quests/epicRoutes'
import { combinedEpicRoute } from '../src/shared/quests/combinedEpicRoute'
import { epicList, epicStages, epicTargets } from '../src/shared/quests/epicBoard'
import { epicReader, type Epic } from '../src/shared/quests/epicTracker'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { nodeTickKeys, setTicks, startQuestOver } from '../src/shared/quests/questProgressStore'
import { questDoneBox } from '../src/shared/quests/questNodeLog'
import { EMPTY_QUEST_EVIDENCE as empty, EMPTY_QUEST_PROGRESS as initial } from '../src/shared/quests/types'

const json = (name: string): unknown => JSON.parse(readFileSync('src/renderer/src/data/eqlegends/' + name + '.json', 'utf8'))
const { quests } = json('quests') as QuestData
const pack = addBeastlord({ quests, ...loadQuestPack({ quests, details: json('questDetails'), items: json('questItems'), npcs: json('questNpcs') }) })
const data = { ...pack, byPage: new Map(pack.quests.map(q => [q.page, q])) }
const read = epicReader()
const withItems = (code: string, ...items: string[]): Epic => {
  const held: Record<string, number> = {}
  for (const item of items) {
    const k = questCountKey(item)
    held[k] = (held[k] ?? 0) + 1
  }
  return read(data, initial, { ...empty, held }).find(e => e.code === code)!
}
const rows = (e: Epic) => e.sections.flatMap(s => s.rows)

test('all 16 Legends epics offer guidance, named encounters and independent progress keys', () => {
  const all = read(data, initial, empty)
  assert.equal(all.length, 16)
  assert.equal(new Set(all.map(e => e.page)).size, 16)
  for (const e of all) {
    assert.ok(e.next?.action, e.name)
    assert.ok(e.sections.length > 1, e.name)
    assert.ok(rows(e).some(r => r.drops.length > 0), e.name)
    for (const r of rows(e)) {
      assert.ok(nodeTickKeys(r.node).some(k => k.startsWith(e.page + '|')), e.name + ' ' + r.action)
      if (r.node.kind === 'kill' || r.node.kind === 'hand') assert.ok(r.zone, e.name + ' ' + r.action)
    }
  }
})

for (const [, name] of EPICS) test(name + ' can advance step by step to the reward and start over', () => {
  const page = name + ' Epic Quest'
  const one = { ...data, byPage: new Map([[page, data.byPage.get(page)!]]) }
  const get = epicReader()
  let progress = initial
  const seen = new Set<string>()
  for (;;) {
    const [e] = get(one, progress, empty)
    if (e.finished) {
      assert.equal(e.done, e.total)
      assert.equal(e.next, undefined)
      assert.ok(e.sections.every(s => s.done === s.total))
      break
    }
    const r = e.next!
    assert.ok(r && !r.optional, page)
    assert.ok(!seen.has(r.node.key), 'Stuck at ' + r.action)
    seen.add(r.node.key)
    const box = questDoneBox(r.node, progress.ticks, { full: false, loading: false })!
    assert.equal(box.next, true)
    progress = setTicks(progress, box.keys, box.next)
  }
  assert.equal(get(one, startQuestOver(progress, page, 5000), empty)[0].done, 0)
})

test('Monk robe changes the next section, two identical pipe names still need two copies', () => {
  const monk = withItems('MNK', 'Robe of the Lost Circle', 'A Metal Pipe')
  assert.equal(monk.next!.zone, 'Chardok')
  assert.deepEqual(monk.next!.supplies.map(i => [i.have,i.need]), [[1,2]])
  const book = withItems('MNK', 'Robe of the Whistling Fists')
  assert.equal(book.next!.zone, 'Skyfire Mountains')
  assert.ok(book.next!.drops.some(d => d.mob === 'Guardian of Felia'))
  assert.equal(book.finished, false)
  assert.ok(withItems('MNK','Celestial Fists +10').finished)
})

test('both Ranger rewards, either complete Warrior form, and no cross-epic completion', () => {
  assert.equal(withItems('RNG','Swiftwind').finished, false)
  assert.equal(withItems('RNG','Earthcaller').finished, false)
  assert.ok(withItems('RNG','Swiftwind','Earthcaller').finished)
  assert.equal(withItems('WAR', 'Blade of Tactics').finished, false)
  assert.ok(withItems('WAR', 'Blade of Tactics','Blade of Strategy').finished)
  assert.ok(withItems('WAR', 'Jagged Blade of War').finished)
  assert.equal(withItems('MNK','Jagged Blade of War').done, 0)
})

test('Beastlord route is idempotent and counts one box of four pieces, with two gem sources', () => {
  assert.equal(addBeastlord(data), data)
  const bst = withItems('BST','Gem of the Void')
  const gems = rows(bst).find(r => r.node.item === 'Gem of the Void')!
  assert.deepEqual(gems.supplies.map(i => [i.have,i.need]), [[1,2]])
  assert.ok(gems.drops.some(d => d.mob === 'Spectral Commander'))
  assert.deepEqual(rows(bst).find(r => r.node.step?.id === 'bst-claws')!.supplies.map(s => s.need), [2,1,1])
  assert.equal(withItems('BST','Ancient War Commendation').next?.node.npc, 'Elder Animist Dumu')
})

test('post-revamp Wizard route and the Shadow Knight recovery exchange', () => {
  const wiz = rows(withItems('WIZ'))
  assert.ok(wiz.some(r => r.node.npc === 'a broken golem'))
  assert.ok(!wiz.some(r => r.supplies.some(i => i.name === "Cazic's Skin")))
  const sk = withItems('SHD')
  assert.equal(sk.next?.node.item, 'Ghoulbane')
  assert.ok(rows(sk).some(r => r.node.npc === 'Marl Kastane' && r.supplies.some(i => i.name === "Lhranc's Token")))
})

test('recorded hand-in advances even after consumption, undo applies only to this character', () => {
  const ev = { ...empty, handIns: [{ npc: 'Elder Animist Dumu', ts: 100, item: 'Ancient War Commendation', count: 1 }] }
  const first = read(data, initial, ev).find(e => e.code === 'BST')!
  assert.equal(first.next?.part, 'The six spirits')
  const keys = nodeTickKeys(first.next!.node)
  const next = setTicks(initial, keys, true)
  assert.notEqual(read(data, next, ev).find(e => e.code === 'BST')!.next?.node.key, first.next?.node.key)
  assert.equal(read(data, setTicks(next, keys, null), ev).find(e => e.code === 'BST')!.next?.node.key, first.next?.node.key)
  assert.equal(read(data, initial, empty).find(e => e.code === 'BST')!.done, 0)
})

test('epic filters keep starred classes first and count completions across the entire roster', () => {
  const all = read(data, initial, empty)
  const monk = all.find(e => e.code === 'MNK')!
  const ranger = all.find(e => e.code === 'RNG')!
  const opts = { mine: [monk.code], pins: [ranger.page], search: '' }
  const { list } = epicList(all, { ...opts, filter: 'All' })
  assert.deepEqual(list.slice(0, 2).map(e => e.code), ['RNG', 'MNK'])
  const found = epicList([monk, { ...ranger, finished: true }], { ...opts, filter: 'My classes', search: '  FISTS ' })
  assert.deepEqual(found.list, [monk])
  assert.equal(found.completed, 1)
})

test('epic targets exclude held drops and finished routes while chapter positions survive hiding', () => {
  const monk = withItems('MNK')
  const matches = epicTargets([monk], '  skyfire ', false)
  assert.ok(matches.some(t => t.d.item === 'Immortals'))
  assert.ok(!epicTargets([withItems('MNK', 'Immortals')], '', true).some(t => t.d.item === 'Immortals'))
  assert.equal(epicTargets([{ ...monk, finished: true }], '', true).length, 0)
  const advanced = withItems('MNK', 'Robe of the Lost Circle')
  const hidden = epicStages(advanced, true)
  assert.equal(hidden.current, epicStages(advanced, false).current)
  assert.equal(hidden.sections.length, advanced.sections.length)
  assert.ok(hidden.sections.every(section => section.rows.every(row => !row.done)))
})

test('combined route uses live epic graphs for three classes and accounts for every unfinished required row', () => {
  const all = read(data, initial, empty)
  const selected = ['PAL', 'MNK', 'ENC']
  const plan = combinedEpicRoute(all, selected, { graph: new Map(), ports: [], origin: 'Skyfire Mountains', reach: { classes: ['PAL','MNK','ENC'], level: 50 } })
  const outstanding = all.filter(e => selected.includes(e.code) && !e.finished).flatMap(e =>
    rows(e).filter(r => !r.done && !r.optional).map(r => e.code + ':' + r.node.key))
  const objectives = [...plan.stops.flatMap(s => s.objectives), ...plan.blocked, ...plan.unplaced]
  assert.deepEqual(objectives.map(o => o.epic.code + ':' + o.row.node.key).sort(), outstanding.sort())
})

test('combined route recognizes the real Monk Skyfire farming step and completed epic', () => {
  const monk = withItems('MNK', 'Robe of the Whistling Fists')
  const p = combinedEpicRoute([monk], ['MNK'], { graph: new Map(), ports: [], origin: 'Skyfire Mountains', reach: { classes: ['PAL','MNK','ENC'], level: 50 } })
  assert.ok(p.stops.some(s => s.objectives.some(o => o.row === monk.next)), 'Immortals should be a reachable current objective')
  const finished = withItems('MNK', 'Celestial Fists +10')
  assert.deepEqual(combinedEpicRoute([finished], ['MNK'], { graph: new Map(), ports: [], origin: 'Skyfire Mountains', reach: { classes: ['PAL','MNK','ENC'], level: 50 } }), { stops: [], blocked: [], unplaced: [] })
})

test('prerequisite explanation recognizes held intermediate reward and manual override', () => {
  const monk = withItems('MNK', 'Robe of the Whistling Fists')
  const all = rows(monk)
  const index = epicPrerequisiteIndex(all)
  const held = all.find(r => r.done && r.node.why === 'held')
  assert.ok(held)
  assert.match(epicPrerequisites(held, index).evidence, /Held/)
  assert.match(epicPrerequisites(held, index, false).evidence, /not done/)
  assert.equal(epicPrerequisites(held, index).blocked, false)
})

test('prerequisite explanation reports missing quantities and stored inputs', () => {
  const monk = withItems('MNK')
  const hand = rows(monk).find(r => r.node.kind === 'hand' && r.supplies.length > 0)
  assert.ok(hand)
  const row = { ...hand, done: false, node: { ...hand.node, fetch: 'bank' as const }, supplies: [{ name: 'A Metal Pipe', label: 'A Metal Pipe', have: 1, need: 2 }] }
  const result = epicPrerequisites(row, epicPrerequisiteIndex(rows(monk)))
  assert.ok(result.blocked)
  assert.ok(result.requirements.some(r => r.state === 'missing' && r.detail === '1 / 2 owned'))
  assert.ok(result.requirements.some(r => r.state === 'retrieve' && /bank/.test(r.label)))
})

test('prerequisite explanation distinguishes incomplete spawn from unknown graph edge', () => {
  const monk = withItems('MNK')
  const base = rows(monk)[0]
  const trigger = { ...base, done: false, node: { ...base.node, key: 'trigger', state: 'todo' as const } }
  const target = { ...base, done: false, node: { ...base.node, key: 'target', kids: [], spawnedBy: ['trigger', 'unknown'] } }
  const result = epicPrerequisites(target, epicPrerequisiteIndex([target, trigger]))
  assert.ok(result.blocked)
  assert.ok(result.requirements.some(r => r.key === 'trigger' && r.state === 'missing'))
  assert.ok(result.requirements.some(r => r.key === 'unknown' && r.state === 'unknown'))
})

test('zone objectives include non-drop actions and keep each class independent', () => {
  const selected = read(data, initial, empty).filter(e => ['PAL', 'MNK', 'ENC'].includes(e.code))
  const groups = epicZoneObjectives(selected)
  const objectives = groups.flatMap(g => g.objectives)
  assert.equal(objectives.length, selected.flatMap(e => rows(e).filter(r => !r.done && !r.optional)).length)
  assert.ok(objectives.some(o => o.row.node.kind === 'hand'))
  assert.ok(objectives.every(o => !o.row.done && !o.row.optional))
  assert.ok(groups.every(g => g.zone.length > 0))
  assert.ok(epicZoneObjectives(selected, { query: 'Skyfire' }).some(g => g.zone === 'Skyfire Mountains'))
})

test('zone objectives omit completed epic steps by default and can reveal them', () => {
  const monk = withItems('MNK', 'Celestial Fists +10')
  assert.deepEqual(epicZoneObjectives([monk]), [])
  assert.ok(epicZoneObjectives([monk], { includeComplete: true }).flatMap(g => g.objectives).every(o => o.status === 'Complete'))
})

test('shared item ledger counts duplicate pipe requirements once and shares inventory across classes', () => {
  const monk = withItems('MNK')
  const hand = rows(monk).find(r => r.node.kind === 'hand')
  assert.ok(hand)
  const supplies = [{ name: 'A Metal Pipe', label: 'A Metal Pipe', have: 1, need: 2 }]
  const first = { ...hand, done: false, optional: false, supplies: [...supplies, ...supplies] }
  const second = { ...first, node: { ...first.node, key: 'other-class-input' }, supplies: [{ ...supplies[0], need: 1 }] }
  const make = (code: typeof monk.code, name: string, r: typeof first) => ({ ...monk, code, name, finished: false, sections: [{ title: 'Test', rows: [r], total: 1, done: 0 }] })
  const a = make('MNK', 'Monk', first)
  const b = make('PAL', 'Paladin', second)
  const ledger = epicSharedItems([a,b])
  assert.equal(ledger.length, 1)
  assert.equal(ledger[0].required, 3)
  assert.equal(ledger[0].owned, 1)
  assert.equal(ledger[0].missing, 2)
  assert.equal(ledger[0].uses.length, 2)
  assert.equal(epicSharedItems([{ ...a, finished: true }, b])[0].required, 1)
})

test('shared item ledger excludes completed, optional and producer rows', () => {
  const monk = withItems('MNK')
  const base = rows(monk).find(r => r.node.kind === 'hand')
  assert.ok(base)
  const supply = [{ name: 'Test item', label: 'Test item', have: 0, need: 1 }]
  const pending = { ...base, done: false, optional: false, supplies: supply }
  const variants = [pending, { ...pending, node: { ...pending.node, key: 'done' }, done: true }, { ...pending, node: { ...pending.node, key: 'optional' }, optional: true }, { ...pending, node: { ...pending.node, key: 'producer', kind: 'item' as const } }]
  const ledger = epicSharedItems([{ ...monk, finished: false, sections: [{ title: 'Test', rows: variants, total: 4, done: 1 }] }])
  assert.equal(ledger[0].required, 1)
})

test('NPC guidance preserves exact dialogue and does not invent coordinates', () => {
  const row = rows(withItems('MNK')).find(r => r.commands.length > 0)
  assert.ok(row)
  const guide = epicNpcGuide(row)
  assert.deepEqual(guide.commands.map(c => c.command), row.commands.map(c => '/say ' + c))
  const missing = epicNpcGuide({ ...row, loc: '', locationSource: undefined })
  assert.equal(missing.location, '')
  assert.match(missing.locationTip, /not listed/)
})

test('NPC coordinates retain provenance across real epic rows', () => {
  const all = read(data, initial, empty)
  const located = all.flatMap(rows).filter(r => r.loc)
  assert.ok(located.length > 0)
  assert.ok(located.every(r => r.locationSource === 'quest step' || r.locationSource === 'NPC catalog'))
  for (const e of all) assert.equal(e.source?.pageRev, data.details[e.page].pageRev)
})

test('data review flags gaps and single-source drops without changing progress', () => {
  const monk = withItems('MNK')
  const row = rows(monk)[0]
  const uncertain = { ...row, done: false, optional: false, zone: '', loc: '', drops: [{ mob: 'Test NPC', zone: '', item: 'Test item', uncertain: true }] }
  const epic = { ...monk, sections: [{ title: 'Test', rows: [uncertain], total: 1, done: 0 }] }
  const result = epicDataIssues([epic])
  assert.equal(result.length, 1)
  assert.ok(result[0].issues.includes('Zone not listed'))
  assert.ok(result[0].issues.includes('Single-source drop report'))
  assert.equal(uncertain.done, false)
  const completed = { ...epic, sections: [{ ...epic.sections[0], rows: [{ ...uncertain, done: true }] }] }
  assert.deepEqual(epicDataIssues([completed]), [])
  assert.equal(epicDataIssues([completed], true).length, 1)
})

test('source summary distinguishes recorded revisions from missing metadata', () => {
  const epic = withItems('MNK')
  assert.match(epicSourceSummary({ ...epic, source: { pageRev: 123, reviewRev: 122 } }), /123.*122/)
  assert.match(epicSourceSummary({ ...epic, source: undefined }), /not recorded/)
})
