import { test } from 'node:test'
import assert from 'node:assert/strict'
import { combinedEpicRoute } from '../src/shared/quests/combinedEpicRoute'
import { zonePath, type ZoneGraph, type ZonePort } from '../src/shared/zoneTravel'
import type { Epic, EpicRow } from '../src/shared/quests/epicTracker'
import type { QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import type { RouteReach } from '../src/shared/travelRoute'

const chain: ZoneGraph = new Map([
  ['befallen', [{ kind: 'walk', zone: 'commons', name: 'West Commonlands', label: 'to_West_Commonlands' }]],
  ['commons', [{ kind: 'walk', zone: 'ecommons', name: 'East Commonlands', label: 'to_East_Commonlands' }]],
  ['ecommons', [{ kind: 'walk', zone: 'freportw', name: 'West Freeport', label: 'to_West_Freeport' }]]
])
const reach: RouteReach = { classes: ['PAL', 'MNK', 'ENC'], level: 50 }
const wizard: ZonePort = { zone: 'freportw', zoneName: 'West Freeport', via: 'wizard', spell: 'Test portal', level: 30, group: true }

function row(key: string, zone: string, extra: Partial<QuestGraphNode> = {}): EpicRow {
  const node: QuestGraphNode = {
    key, kind: 'item', state: 'todo', depth: 0, col: 0, need: 1, have: 0, qs: [], own: [],
    kids: [], kidCounts: [], parents: [], missing: 0, expandable: false, open: false,
    lines: ['', key, ''], verb: key, ...extra
  }
  return { node, order: 0, part: 'Test', done: false, optional: false, action: key, zone, loc: '', note: '', warn: '', commands: [], supplies: [], drops: [] }
}
function epic(code: Epic['code'], rows: EpicRow[], ready: EpicRow[] = []): Epic {
  const done = rows.filter(r => r.done).length
  return { code, name: code, page: code + ' Epic Quest', reward: code, sections: [{ title: 'Test', rows, done, total: rows.length }],
    next: rows.find(r => !r.done), done, total: rows.length, ready, finished: done === rows.length, note: '' }
}
function keys(plan: ReturnType<typeof combinedEpicRoute>): string[] {
  return plan.stops.flatMap(s => s.objectives.map(o => o.row.node.key))
}

test('combines selected classes at one stop and prioritizes the starting zone', () => {
  const a = epic('PAL', [row('local', 'Befallen'), row('pal', 'East Commonlands')])
  const b = epic('MNK', [row('mnk', 'ecommons')])
  const c = epic('ENC', [row('enc', 'West Freeport')])
  const d = epic('WIZ', [row('other', 'West Freeport')])
  const p = combinedEpicRoute([a,b,c,d], ['PAL','MNK','ENC'], { graph: chain, ports: [], origin: 'Befallen', reach: reach })
  assert.deepEqual(p.stops.map(s => s.zone), ['befallen','ecommons','freportw'])
  assert.deepEqual(keys(p), ['local','pal','mnk','enc'])
  assert.equal(p.stops[0].leg.cost, 0)
  assert.deepEqual(p.stops[1].leg.path.map(s => s.zone), ['commons','ecommons'])
})

test('completed and optional steps are excluded; unmet dependencies and spawn triggers are blocked', () => {
  const done = { ...row('done', 'Befallen'), done: true }
  const opt = { ...row('optional', 'Befallen'), optional: true }
  const farm = row('farm', 'West Commonlands')
  const hand = row('hand', 'East Commonlands', { kind: 'hand', kids: ['farm'], kidCounts: [1] })
  const spawn = row('spawn', 'East Commonlands', { kind: 'kill', spawnedBy: ['farm'] })
  const e = epic('MNK', [done,opt,farm,hand,spawn])
  const p = combinedEpicRoute([e], ['MNK'], { graph: chain, ports: [], origin: 'Befallen', reach: reach })
  assert.deepEqual(keys(p), ['farm'])
  assert.deepEqual(p.blocked.map(o => o.row.node.key), ['hand','spawn'])
  const advanced = { ...farm, done: true }
  const nextHand = { ...hand, node: { ...hand.node, state: 'ready' as const } }
  const after = epic('MNK', [done,opt,advanced,nextHand,spawn], [nextHand])
  assert.deepEqual(keys(combinedEpicRoute([after], ['MNK'], { graph: chain, ports: [], origin: 'Befallen', reach: reach })), ['hand','spawn'])
})

test('existing graph readiness allows a ready hand-in despite an optional alternative', () => {
  const optional = { ...row('alternative', 'Befallen'), optional: true }
  const hand = row('exchange', 'West Commonlands', { kind: 'hand', kids: ['alternative'], kidCounts: [0], state: 'ready' })
  const e = epic('PAL', [optional,hand], [hand])
  assert.deepEqual(keys(combinedEpicRoute([e], ['PAL'], { graph: chain, ports: [], origin: 'Befallen', reach: reach })), ['exchange'])
})

test('one-way portals cannot be reversed', () => {
  const graph: ZoneGraph = new Map([['oasis', [{ kind: 'portal', zone: 'hateplane', name: 'The Plane of Hate', label: 'to_The_Plane_of_Hate_(click)' }]]])
  assert.deepEqual(zonePath(graph, 'oasis', 'hateplane', { eraOnly: false })?.map(s => s.zone), ['hateplane'])
  assert.equal(zonePath(graph, 'hateplane', 'oasis', { eraOnly: false }), null)
})

test('unreachable or unknown zones remain unplaced, not fabricated', () => {
  const e = epic('ENC', [row('known', 'Befallen'), row('remote', 'West Freeport'), row('unknown', 'not a zone')])
  const p = combinedEpicRoute([e], ['ENC'], { graph: new Map(), ports: [], origin: 'Befallen', reach: reach })
  assert.deepEqual(keys(p), ['known'])
  assert.deepEqual(p.unplaced.map(o => o.row.node.key).sort(), ['remote','unknown'])
  const invalid = combinedEpicRoute([e], ['ENC'], { graph: chain, ports: [wizard], origin: 'not a zone', reach: { classes: ['WIZ'], level: 50 } })
  assert.equal(invalid.stops.length, 0)
})

test('ports honor class, caster level and group-port opt-in', () => {
  const e = epic('ENC', [row('remote', 'West Freeport')])
  const run = (who: RouteReach, allowGroup = false) => combinedEpicRoute([e], ['ENC'], { graph: new Map(), ports: [wizard], origin: 'Befallen', reach: who, allowGroup: allowGroup })
  assert.equal(run(reach).stops.length, 0)
  assert.equal(run({ classes: ['WIZ'], level: 20 }).stops.length, 0)
  assert.equal(run({ classes: ['WIZ'], level: 50 }).stops[0].leg.port?.spell, wizard.spell)
  assert.equal(run(reach, true).stops[0].leg.port?.spell, wizard.spell)
})

test('item ports require ownership, class and level, and do not assume repeated consumables', () => {
  const e = epic('MNK', [row('remote', 'West Freeport')])
  const item: ZonePort = { ...wizard, via: 'item', item: 'Test clicky', classes: ['RNG'], reqLevel: 45, group: false }
  const run = (who: RouteReach, p = item) => combinedEpicRoute([e], ['MNK'], { graph: new Map(), ports: [p], origin: 'Befallen', reach: who })
  assert.equal(run({ ...reach, owned: () => true }).stops.length, 0)
  assert.equal(run({ classes: ['RNG'], level: 40, owned: () => true }).stops.length, 0)
  assert.equal(run({ classes: ['RNG'], level: 50, owned: () => false }).stops.length, 0)
  assert.equal(run({ classes: ['RNG'], level: 50, owned: () => true }).stops[0].leg.port?.item, item.item)
  assert.equal(run({ classes: ['RNG'], level: 50, owned: () => true }, { ...item, consumable: true }).stops.length, 0)
})

test('finished epics and empty class selections contribute no route', () => {
  const e = epic('PAL', [{ ...row('done', 'Befallen'), done: true }])
  assert.deepEqual(combinedEpicRoute([e], ['PAL'], { graph: chain, ports: [], origin: 'Befallen', reach: reach }), { stops: [], unplaced: [], blocked: [] })
  assert.deepEqual(combinedEpicRoute([epic('MNK',[row('x','Befallen')])], [], { graph: chain, ports: [], origin: 'Befallen', reach: reach }), { stops: [], unplaced: [], blocked: [] })
})
