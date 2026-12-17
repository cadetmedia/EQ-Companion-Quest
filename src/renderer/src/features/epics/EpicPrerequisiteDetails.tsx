import type { JSX } from 'react'
import type { EpicRow } from '../../../../shared/quests/epicTracker'
import { epicPrerequisitesForRow } from '../../../../shared/quests/epicPrerequisites'
import { nodeTickOf } from '../../../../shared/quests/questProgressStore'
import type { BoardProps } from './EpicBoard'

const words = { met: 'Satisfied', missing: 'Missing', retrieve: 'Retrieve', unknown: 'Verify' }

export function EpicPrerequisiteDetails({ row, board }: { row: EpicRow; board: BoardProps }): JSX.Element {
  const result = epicPrerequisitesForRow(row, board.epics, nodeTickOf(row.node, board.progress.ticks))
  return <details className="ep-note" data-testid="epic-prerequisites">
    <summary>{row.done ? 'Why complete?' : result.blocked ? 'Prerequisites · action needed' : 'Prerequisites and evidence'}</summary>
    <p>{result.evidence}</p>
    {result.requirements.map(r => <div key={r.key} className="ep-line">
      <b>{words[r.state]}:</b> {r.label} <span>{r.detail}</span>
    </div>)}
    {!row.done && !result.requirements.length && <p>No additional structured prerequisite is listed. Follow the quest instructions.</p>}
  </details>
}
