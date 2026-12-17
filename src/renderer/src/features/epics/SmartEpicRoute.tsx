import { EpicNpcGuide } from './EpicNpcGuide'
import { EpicPrerequisiteDetails } from './EpicPrerequisiteDetails'
import { useEffect, useMemo, useState, type JSX } from 'react'
import type { BoardProps } from './EpicBoard'
import type { Epic } from '../../../../shared/quests/epicTracker'
import { combinedEpicRoute, type EpicItinerary, type EpicStop } from '../../../../shared/quests/combinedEpicRoute'
import { resolveZone, type ZonePort } from '../../../../shared/zoneTravel'
import { seamWord } from '../../../../shared/travelRoute'
import { useZoneGraph } from '../maps/useZoneTravel'
import { watchZonePorts } from '../maps/zonePortsPull'
import { useRouteReach } from '../maps/TravelRoutes'

const emptyGraph = new Map()

export function SmartEpicRoute({ board, select }: { board: BoardProps; select: (epic: Epic) => void }): JSX.Element {
  const [choice, setChoice] = useState<string[] | null>(null)
  const selected = choice ?? board.mine
  const [origin, setOrigin] = useState('')
  const [allowGroup, setAllowGroup] = useState(false)
  const [ports, setPorts] = useState<ZonePort[] | null>(null)
  const graph = useZoneGraph()
  const reach = useRouteReach()
  useEffect(() => watchZonePorts(setPorts), [])
  const plan = useMemo(() => combinedEpicRoute(board.epics, selected, { graph: graph ?? emptyGraph, ports: ports ?? [], origin, reach, allowGroup }),
    [board.epics, selected, graph, ports, origin, reach, allowGroup])
  const validOrigin = resolveZone(origin)
  return <section className="ep-section" data-testid="epic-smart-route">
    <h3>Combined epic route</h3>
    <p>Choose your epics and starting zone. Visits group currently actionable objectives; the route updates as progress changes. Travel cost uses zone crossings and estimated port overhead, not minutes.</p>
    <div className="ep-line ep-controls">
      <button onClick={() => setChoice(null)}>My classes</button>
      <button onClick={() => setChoice(board.epics.map(e => e.code))}>All classes</button>
      <button onClick={() => setChoice([])}>Clear</button>
    </div>
    <div className="ep-line ep-controls">
      {board.epics.map(e => <label key={e.code}><input type="checkbox" checked={selected.includes(e.code)}
        onChange={ev => setChoice(ev.target.checked ? [...selected, e.code] : selected.filter(c => c !== e.code))} /> {e.name}</label>)}
    </div>
    <div className="ep-line ep-controls">
      <label>Starting zone <input value={origin} placeholder="Zone name" onChange={ev => setOrigin(ev.target.value)} /></label>
      <label><input type="checkbox" checked={allowGroup} onChange={ev => setAllowGroup(ev.target.checked)} /> Include group ports from other players</label>
    </div>
    {origin.trim() && !validOrigin && <p role="alert">Starting zone not recognized.</p>}
    {!graph && <p>Zone connections unavailable or loading. Unverified walking routes will not be suggested.</p>}
    {ports === null && <p role="status">Reading available ports…</p>}
    {board.loading || !board.served ? <p role="status">Waiting for character progress…</p> : !selected.length ? <p>Select at least one class.</p> : !validOrigin ? <p>Enter your starting zone to calculate the route.</p> : <>
      <RouteResults plan={plan} board={board} select={select} />
    </>}
  </section>
}

function RouteStop({ stop, index, board, select }: { stop: EpicStop; index: number; board: BoardProps; select: (epic: Epic) => void }): JSX.Element {
  return <section className="ep-section">
        <h4>{index + 1}. <button onClick={() => board.zone(resolveZone(stop.zone)?.name ?? stop.zone)}>{resolveZone(stop.zone)?.name ?? stop.zone}</button></h4>
        <div className="ep-note">{stop.leg.port ? 'Port to ' + stop.leg.port.zoneName + ' (' + stop.leg.port.spell + ')' : stop.leg.path.length ? 'Travel' : 'Already here'}
          {stop.leg.path.map((step, i) => <span key={i}> → {seamWord(step.kind)} <button onClick={() => board.zone(step.name)}>{step.name}</button></span>)}</div>
        {stop.objectives.map(({epic,row}) => <div className="ep-action" key={epic.code + row.node.key}>
          <button onClick={() => select(epic)}>{epic.name}</button> · {row.action}
          {row.loc && <span> · /loc {row.loc}</span>}
          {row.warn && <div className="ep-warning">{row.warn}</div>}
          {row.note && <div className="ep-note">{row.note}</div>}
          <EpicPrerequisiteDetails row={row} board={board} />
          <EpicNpcGuide row={row} board={board} />
        </div>)}
      </section>
}

function RouteResults({ plan, board, select }: { plan: EpicItinerary; board: BoardProps; select: (epic: Epic) => void }): JSX.Element {
  return <>
      <p>{plan.stops.length} reachable stops · {plan.unplaced.length} objectives without a verified route · {plan.blocked.length} not ready</p>
      {plan.stops.map((stop, index) => <RouteStop key={stop.zone} stop={stop} index={index} board={board} select={select} />)}
      {plan.unplaced.length > 0 && <details><summary>Objectives without a verified route ({plan.unplaced.length})</summary>
        {plan.unplaced.map(({epic,row}) => <p key={epic.code + row.node.key}><button onClick={() => select(epic)}>{epic.name}</button> · {row.action} · {row.zone || 'Unknown zone'}</p>)}
      </details>}
      {plan.blocked.length > 0 && <details><summary>Not ready ({plan.blocked.length})</summary>
        {plan.blocked.map(({epic,row}) => <div key={epic.code + row.node.key}><button onClick={() => select(epic)}>{epic.name}</button> · {row.action}<EpicPrerequisiteDetails row={row} board={board} /></div>)}
      </details>}
      {!plan.stops.length && !plan.unplaced.length && !plan.blocked.length && <p>No remaining required objectives for these epics.</p>}
  </>
}
