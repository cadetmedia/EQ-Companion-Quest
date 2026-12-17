import type { Epic, EpicRow } from './epicTracker'
import { epicPrerequisites, epicPrerequisiteIndex } from './epicPrerequisites'
import { resolveZone } from '../zoneTravel'

export interface ZoneObjective {
  epic: Epic
  row: EpicRow
  status: 'Actionable' | 'Blocked' | 'Retrieve' | 'Verify' | 'Complete'
}
export interface ZoneObjectiveGroup { zone: string; objectives: ZoneObjective[] }

function objectiveStatus(epic: Epic, row: EpicRow, index: ReturnType<typeof epicPrerequisiteIndex>): ZoneObjective['status'] {
  if (row.done) return 'Complete'
  if (row.node.fetch) return 'Retrieve'
  const p = epicPrerequisites(row, index)
  if (p.requirements.some(r => r.state === 'retrieve')) return 'Retrieve'
  if (p.requirements.some(r => r.state === 'unknown')) return 'Verify'
  if (p.blocked) return 'Blocked'
  if (epic.ready.includes(row)) return 'Actionable'
  return row.node.kids.length === 0 && ['item', 'kill', 'talk', 'other'].includes(row.node.kind) ? 'Actionable' : 'Verify'
}

export interface ZoneObjectiveOptions { query?: string; includeOptional?: boolean; includeComplete?: boolean }

function includeObjective(row: EpicRow, options: ZoneObjectiveOptions): boolean {
  return (options.includeComplete === true || !row.done) && (options.includeOptional === true || !row.optional)
}

export function epicZoneObjectives(epics: readonly Epic[], options: ZoneObjectiveOptions = {}): ZoneObjectiveGroup[] {
  const groups = new Map<string, ZoneObjectiveGroup>()
  const needle = (options.query ?? '').trim().toLowerCase()
  for (const epic of epics) {
    const rows = epic.sections.flatMap(s => s.rows)
    const index = epicPrerequisiteIndex(rows)
    for (const row of rows) {
      if (!includeObjective(row, options)) continue
      const zone = resolveZone(row.zone)?.name ?? (row.zone.trim() || 'Unknown zone')
      if (![zone, epic.name, row.action, ...row.drops.map(d => d.mob)].join(' ').toLowerCase().includes(needle)) continue
      const group = groups.get(zone) ?? { zone, objectives: [] }
      group.objectives.push({ epic, row, status: objectiveStatus(epic, row, index) })
      groups.set(zone, group)
    }
  }
  return [...groups.values()].sort((a, b) => a.zone.localeCompare(b.zone))
}
