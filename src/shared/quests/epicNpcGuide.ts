import type { EpicRow } from './epicTracker'
import { questSayCopiesOf } from './questSay'

export function epicNpcGuide(row: EpicRow) {
  const npc = row.node.npc ?? row.node.from ?? ''
  const commands = questSayCopiesOf(row.commands, npc)
  const location = row.loc.trim()
  return {
    npc, commands, zone: row.zone, location,
    locationSource: row.locationSource,
    locationCommand: location ? '/loc' : '',
    locationTip: location ? 'Compare your current /loc with the listed Y, X, Z coordinates.' : 'Exact coordinates not listed in the quest data.'
  }
}
