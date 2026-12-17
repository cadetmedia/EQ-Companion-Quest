// Read-only prerequisite analysis. The graph owns completion; never persist inferred ticks here.
import type { Epic, EpicRow } from './epicTracker'
import type { QuestGraphNode } from './questGraphTypes'
import { questRequiredKids } from './questState'
import { questNodeLog } from './questNodeLog'
import { questAwayWords, questFetchWords } from './questAway'

export interface EpicRequirement {
  key: string
  label: string
  state: 'met' | 'missing' | 'retrieve' | 'unknown'
  detail: string
}
export interface EpicPrerequisites {
  evidence: string
  requirements: EpicRequirement[]
  blocked: boolean
}

function nodeRequirement(n: QuestGraphNode, spawn: boolean): EpicRequirement {
  const label = (spawn ? 'Spawn: ' : '') + n.verb
  const met = ['done', 'held', 'met'].includes(n.state)
  if (n.away && !spawn) return { key: n.key, label, state: 'retrieve', detail: questAwayWords(n.away) }
  return { key: n.key, label, state: met ? 'met' : 'missing', detail: questNodeLog(n, undefined).text }
}

function graphRequirements(n: QuestGraphNode, byKey: ReadonlyMap<string, QuestGraphNode>): EpicRequirement[] {
  const children = n.kids.flatMap(k => {
    const child = byKey.get(k)
    return child ? [child] : []
  })
  const required = questRequiredKids(n, children)
  const out = required.map(k => nodeRequirement(k, false))
  const known = new Set(out.map(k => k.key))
  for (const key of n.spawnedBy ?? []) {
    const child = byKey.get(key)
    if (known.has(key)) continue
    out.push(child ? nodeRequirement(child, true) : { key, label: 'Spawn prerequisite', state: 'unknown', detail: 'Check the full quest guide.' })
    known.add(key)
  }
  for (const key of n.kids) {
    if (!byKey.has(key) && !known.has(key)) {
      out.push({ key, label: 'Unresolved prerequisite', state: 'unknown', detail: 'Check the full quest guide.' })
      known.add(key)
    }
  }
  return out
}

function extraRequirements(row: EpicRow): EpicRequirement[] {
  const n = row.node
  const out: EpicRequirement[] = []
  if (n.kind === 'hand' || n.kind === 'combine') {
    for (const [i, s] of row.supplies.entries()) {
      out.push({ key: 'supply:' + String(i), label: s.label, state: s.have >= s.need ? 'met' : 'missing', detail: `${s.have} / ${s.need} owned` })
    }
  }
  if (n.fetch) out.push({ key: 'storage', label: questFetchWords(n.fetch), state: 'retrieve', detail: 'Owned does not mean carried.' })
  if (n.more) out.push({ key: 'more', label: 'Additional prerequisites not expanded', state: 'unknown', detail: 'Check the full quest guide.' })
  return out
}

/** The same required edges as readyPass, with explicit spawn, storage and quantity blockers. */
export function epicPrerequisites(row: EpicRow, byKey: ReadonlyMap<string, QuestGraphNode>, tick?: boolean): EpicPrerequisites {
  const n = row.node
  const evidence = questNodeLog(n, tick).text
  if (row.done) return { evidence, requirements: [], blocked: false }
  const requirements = [...graphRequirements(n, byKey), ...extraRequirements(row)]
  return { evidence, requirements, blocked: requirements.some(r => r.state !== 'met') }
}

export function epicPrerequisiteIndex(rows: readonly EpicRow[]): ReadonlyMap<string, QuestGraphNode> {
  return new Map(rows.map(r => [r.node.key, r.node]))
}

/** Find the owning route in the shared view layer, never merge across classes. */
export function epicPrerequisitesForRow(row: EpicRow, epics: readonly Epic[], tick?: boolean): EpicPrerequisites {
  const epic = epics.find(e => e.sections.some(s => s.rows.includes(row)))
  const rows = epic?.sections.flatMap(s => s.rows) ?? []
  return epicPrerequisites(row, epicPrerequisiteIndex(rows), tick)
}
