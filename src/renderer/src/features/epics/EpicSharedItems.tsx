import { useMemo, useState, type JSX } from 'react'
import type { Epic } from '../../../../shared/quests/epicTracker'
import { epicSharedItems } from '../../../../shared/quests/epicSharedItems'
import type { BoardProps } from './EpicBoard'

export function EpicSharedItems({ board, list }: { board: BoardProps; list: Epic[] }): JSX.Element {
  const [query, setQuery] = useState('')
  const items = useMemo(() => epicSharedItems(list, query), [list, query])
  return <section className="ep-section" data-testid="epic-shared-items">
    <h3>Shared item requirements</h3>
    <p>Outstanding hand-in and recipe inputs across the selected epics. Owned counts are shared across classes and include stored items. Shortfall is gross demand, not a farming instruction: earlier quest rewards may supply later inputs, and some exchanges return items.</p>
    <input type="search" aria-label="Search shared items" placeholder="Item name" value={query} onChange={e => setQuery(e.target.value)} />
    {!items.length && <p>No matching outstanding inputs.</p>}
    <div className="ep-table"><table>
      <thead><tr><th>Item</th><th>Owned</th><th>Required</th><th>Gross shortfall</th><th>Used by</th></tr></thead>
      <tbody>{items.map(i => <tr key={i.key}>
        <td><button onClick={() => board.item(i.name)}>{i.name}</button></td>
        <td title={board.held(i.name, i.owned)}>{i.owned}</td><td>{i.required}</td>
        <td>{i.missing}</td>
        <td><details><summary>{i.uses.length} actions</summary>{i.uses.map((u,j) => <div key={j}>{u.epic} · {u.action} ×{u.quantity}</div>)}</details></td>
      </tr>)}</tbody>
    </table></div>
  </section>
}
