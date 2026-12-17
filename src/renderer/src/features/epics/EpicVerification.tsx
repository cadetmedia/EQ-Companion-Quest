import { useMemo, useState, type JSX } from 'react'
import type { Epic } from '../../../../shared/quests/epicTracker'
import { epicDataIssues, epicSourceSummary } from '../../../../shared/quests/epicVerification'
import type { BoardProps } from './EpicBoard'

export function EpicVerification({ board, list, select }: { board: BoardProps; list: Epic[]; select: (e: Epic) => void }): JSX.Element {
  const [complete, setComplete] = useState(false)
  const issues = useMemo(() => epicDataIssues(list, complete), [list, complete])
  return <section className="ep-section" data-testid="epic-verification">
    <h3>Quest data review</h3>
    <p>Review the bundled Legends quest data and identify missing details. A listed revision or absence of warnings does not prove that a quest is current or correct in game.</p>
    <label><input type="checkbox" checked={complete} onChange={e => setComplete(e.target.checked)} /> Include completed steps</label>
    <details><summary>Source revisions</summary>
      {list.map(epic => <div key={epic.code} className="ep-line"><button onClick={() => board.guide(epic.page)}>{epic.name}</button><span>{epicSourceSummary(epic)}</span></div>)}
    </details>
    <p>{issues.length} objectives with data review notes</p>
    {issues.map(({ epic, row, issues: notes }) => <div key={epic.code + ':' + row.node.key} className="ep-action">
      <div className="ep-line"><button onClick={() => select(epic)}>{epic.name}</button><strong>{row.action}</strong></div>
      <div>{notes.join(' · ')}</div>
      <button onClick={() => board.guide(epic.page)}>Compare with quest guide</button>
    </div>)}
  </section>
}
