// Epic rows use the corrected tracker, never the general quest plan.
import type { Epic, EpicRow } from './epicTracker'
import { questDoneBox } from './questNodeLog'
import { questNodeMarks } from './questMarks'
import { questStepLacks } from './questReady'
import { buildQuestOverlayPayload, type QuestOverlayPayload, type QuestOverlayRow } from './questOverlay'
import { ticksFull } from './questProgressStore'
import type { QuestGraphNode } from './questGraphTypes'
import type { QuestProgressState } from './types'

export const EPIC_OVERLAY_KEY = 'eq.epicOverlay.rows'
export const EPIC_OVERLAY_TICK_KEY = 'eq.epicOverlay.tick'
export const EPIC_OVERLAY_SELECTION_KEY = 'eq.epicOverlay.selection'
export const EPIC_OVERLAY_SUMMARY_KEY = 'eq.epicOverlay.summary'

export function epicOverlaySelection(raw: string | null, fallback: readonly string[]): string[] {
  try {
    const parsed: unknown = raw === null ? null : JSON.parse(raw)
    return Array.isArray(parsed) ? [...new Set(parsed.filter((x): x is string => typeof x === 'string'))] : [...fallback]
  } catch { return [...fallback] }
}

interface OverlayContext {
  progress: QuestProgressState
  loading: boolean
  graph: { byKey: Map<string, QuestGraphNode> }
  standings: Readonly<Record<string, string>>
}
function rowWay(r: EpicRow): Pick<QuestOverlayRow, 'way'> {
  const loc = r.loc.split(',').map(Number)
  const who = r.node.npc ?? r.node.from ?? r.node.item
  if (!r.loc || !who || loc.length < 2 || !loc.every(Number.isFinite)) return {}
  return { way: { who, y: loc[0], x: loc[1], ...(loc[2] === undefined ? {} : { z: loc[2] }),
    from: r.locationSource === 'quest step' ? 'step' : 'npc' } }
}
function rowDetails(r: EpicRow): Partial<QuestOverlayRow> {
  const n = r.node
  const [single] = r.supplies
  const count = r.supplies.length === 1 ? `${single.have} / ${single.need}` : ''
  const inHand = r.supplies.length > 1 ? `${r.supplies.filter(i => i.have >= i.need).length} of ${r.supplies.length} in hand` : ''
  return {
    ...(r.zone ? { zone: r.zone } : {}),
    ...(n.npc ? { npc: n.npc + (r.loc ? ` (${r.loc})` : '') } : {}),
    ...(count ? { count } : {}),
    ...(inHand ? { inHand } : {}),
    focus: { inVerb: 'Quest items', inputs: r.supplies.map(i => ({ label: `${i.label}: ${i.have} / ${i.need}`, done: i.have >= i.need })) },
    ...(r.supplies.some(i => i.have < i.need) ? { short: true as const } : {}),
    ...(n.fetch ? { fetch: n.fetch } : {}), ...rowWay(r),
    ...(r.commands.length ? { says: r.commands.map(c => c.replace(/^\/say\s+/, '')), sayTo: n.npc } : {})
  }
}
function overlayRow(epic: Epic, r: EpicRow, ctx: OverlayContext): QuestOverlayRow {
  const n = r.node
  return {
    ...rowDetails(r), key: `${epic.code}:${n.key}`, verb: r.action, quests: [epic.page],
    state: r.done ? 'done' : epic.ready.some(x => x.node.key === n.key) ? 'ready' : 'todo',
    marks: { ...questNodeMarks(n, ctx.graph, ctx.standings), ...(r.warn ? { danger: r.warn } : {}), ...(r.note ? { note: r.note } : {}) },
    lacks: questStepLacks(n, ctx.graph, ctx.standings),
    box: questDoneBox(n, ctx.progress.ticks, { full: ticksFull(ctx.progress), loading: ctx.loading }),
    for: epic.name + ' Epic'
  }
}

export function buildEpicOverlay(epics: readonly Epic[], selected: readonly string[], progress: QuestProgressState, options: { loading: boolean; recent?: readonly string[]; standings?: Readonly<Record<string, string>> }): QuestOverlayPayload {
  const { loading, recent = [], standings = {} } = options
  const chosen = epics.filter(e => selected.includes(e.code))
  const rows = chosen.flatMap(e => {
    const epicRows = e.sections.flatMap(s => s.rows)
    const graph = { byKey: new Map(epicRows.map(r => [r.node.key, r.node])) }
    return epicRows
    .filter(r => (!e.finished && !r.optional && !r.done) || recent.includes(`${e.code}:${r.node.key}`))
    .map(r => overlayRow(e, r, { progress, loading, graph, standings }))
  })
  return buildQuestOverlayPayload({ loaded: !loading, plan: chosen.length, rows })
}
