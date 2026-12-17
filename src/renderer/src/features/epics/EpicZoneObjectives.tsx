import { EpicNpcGuide } from './EpicNpcGuide'
import { useMemo, useState, type JSX } from 'react'
import type { Epic } from '../../../../shared/quests/epicTracker'
import { epicZoneObjectives } from '../../../../shared/quests/epicZoneObjectives'
import { EpicPrerequisiteDetails } from './EpicPrerequisiteDetails'
import type { BoardProps } from './EpicBoard'

export function EpicZoneObjectives({ board, list, select }: { board: BoardProps; list: Epic[]; select: (e: Epic) => void }): JSX.Element {
  const [query, setQuery] = useState('')
  const [optional, setOptional] = useState(false)
  const [complete, setComplete] = useState(false)
  const groups = useMemo(() => epicZoneObjectives(list, { query, includeOptional: optional, includeComplete: complete }), [list, query, optional, complete])
  return <section className="ep-section" data-testid="epic-zone-objectives">
    <h3>Objectives by zone</h3>
    <p>All quest actions, not just drops. A location is not a recommendation to travel until its prerequisites are satisfied.</p>
    <div className="ep-line ep-controls">
      <input type="search" aria-label="Search zone objectives" placeholder="Zone, class, action or NPC" value={query} onChange={e => setQuery(e.target.value)} />
      <label><input type="checkbox" checked={optional} onChange={e => setOptional(e.target.checked)} /> Include optional</label>
      <label><input type="checkbox" checked={complete} onChange={e => setComplete(e.target.checked)} /> Include complete</label>
    </div>
    {!groups.length && <p>No matching objectives.</p>}
    {groups.map(g => <details key={g.zone} className="ep-section">
      <summary>{g.zone} · {g.objectives.length} objectives</summary>
      <button onClick={() => board.zone(g.zone)}>Open zone</button>
      {g.objectives.map(({ epic, row, status }) => <div key={epic.code + ':' + row.node.key} className="ep-action">
        <div className="ep-line"><button onClick={() => select(epic)}>{epic.name}</button><strong>{row.action}</strong><span>{status}</span></div>
        {row.loc && <div>/loc {row.loc}</div>}
        <EpicPrerequisiteDetails row={row} board={board} />
          <EpicNpcGuide row={row} board={board} />
      </div>)}
    </details>)}
  </section>
}
