import type { Epic, EpicRow } from './epicTracker'

export interface EpicDataIssue {
  epic: Epic
  row: EpicRow
  issues: string[]
}

function missingDetails(row: EpicRow): string[] {
  const issues: string[] = []
  if (!row.zone.trim()) issues.push('Zone not listed')
  if (row.node.kind === 'talk' && !row.commands.length) issues.push('No exact dialogue listed; may only require a hail')
  if ((row.node.npc || row.node.from) && !row.loc.trim()) issues.push('Exact coordinates not listed')
  return issues
}

function sourceIssues(row: EpicRow): string[] {
  const issues: string[] = []
  if (row.drops.some(d => d.uncertain)) issues.push('Single-source drop report')
  if (row.node.more) issues.push('Additional prerequisites not expanded')
  if (row.loc && !row.locationSource) issues.push('Coordinate provenance unspecified')
  return issues
}

export function epicDataIssues(epics: readonly Epic[], includeComplete = false): EpicDataIssue[] {
  return epics.flatMap(epic => epic.sections.flatMap(section => section.rows.flatMap(row => {
    if (row.optional || (row.done && !includeComplete)) return []
    const issues = [...missingDetails(row), ...sourceIssues(row)]
    return issues.length ? [{ epic, row, issues }] : []
  })))
}

export function epicSourceSummary(epic: Epic): string {
  const source = epic.source
  if (!source?.pageRev) return 'Source revision not recorded in bundled data'
  const revision = 'Bundled page revision ' + String(source.pageRev)
  return source.reviewRev ? revision + ' · review revision ' + String(source.reviewRev) : revision
}
