import type { Epic, EpicRow } from './epicTracker'
import { resolveZone, zoneInEra, zonePath, nearestPorts, type ZoneGraph, type ZonePort, type RouteStep } from '../zoneTravel'
import { questOtherWayKeys } from './questState'
import { itemPortReasons, type RouteReach } from '../travelRoute'

export interface EpicObjective { epic: Epic; row: EpicRow }
export interface EpicLeg { path: RouteStep[]; port?: ZonePort; cost: number }
export interface EpicStop { zone: string; objectives: EpicObjective[]; leg: EpicLeg }
export interface EpicItinerary { stops: EpicStop[]; unplaced: EpicObjective[]; blocked: EpicObjective[] }

function canPort(p: ZonePort, reach: RouteReach, allowGroup: boolean): boolean {
  if (p.via === 'item') return !p.consumable && reach.owned?.(p.item ?? p.spell) === true &&
    reach.classes.length > 0 && reach.level != null && itemPortReasons(p, reach).length === 0
  const self = reach.classes.includes(p.via === 'wizard' ? 'WIZ' : 'DRU') &&
    reach.level != null && p.level != null && reach.level >= p.level
  return self || (allowGroup && p.group)
}

/** Plan only the currently actionable frontier. Never simulate drops or hand-ins. */
export function combinedEpicRoute(epics: readonly Epic[], selected: readonly string[], graph: ZoneGraph,
  ports: readonly ZonePort[], origin: string, reach: RouteReach, allowGroup = false): EpicItinerary {
  const blocked: EpicObjective[] = []
  const unplaced: EpicObjective[] = []
  const groups = new Map<string, EpicObjective[]>()
  for (const epic of epics) {
    if (!selected.includes(epic.code) || epic.finished) continue
    const rows = epic.sections.flatMap(s => s.rows)
    const byKey = new Map(rows.map(r => [r.node.key, r]))
    for (const row of rows) {
      if (row.done || row.optional) continue
      const objective = { epic, row }
      // Use the graph's readiness and explicit inputs, not the guide's textual order.
      const n = row.node
      const alternate = questOtherWayKeys(n, k => byKey.get(k)?.node)
      const prerequisites = n.kids.every(k => alternate.has(k) || byKey.get(k)?.done === true)
      const spawners = (n.spawnedBy ?? []).every(k => byKey.get(k)?.done === true)
      const leaf = n.kids.length === 0 && ['item', 'kill', 'talk', 'other'].includes(n.kind)
      if ((!epic.ready.includes(row) && !leaf) || n.fetch || n.more || !prerequisites || !spawners ||
        n.kind === 'gate' || n.kind === 'coin') {
        blocked.push(objective)
        continue
      }
      const zone = resolveZone(row.zone)
      if (!zone || !zoneInEra(zone)) { unplaced.push(objective); continue }
      const group = groups.get(zone.short) ?? []
      group.push(objective)
      groups.set(zone.short, group)
    }
  }
  const available = ports.filter(p => canPort(p, reach, allowGroup))
  const options = { maxHops: 200 }
  const portRoutes = new Map([...groups.keys()].map(zone => [zone, nearestPorts(graph, available, zone, options)]))
  const cache = new Map<string, EpicLeg | null>()
  function leg(from: string, to: string): EpicLeg | null {
    const key = from + '|' + to
    if (cache.has(key)) return cache.get(key) ?? null
    const path = from ? zonePath(graph, from, to, options) : null
    let best: EpicLeg | null = path ? { path, cost: path.length } : null
    for (const route of portRoutes.get(to) ?? []) {
      const self = canPort(route.port, reach, false)
      const cost = route.path.length + (self ? 1 : 3)
      if (!best || cost < best.cost) best = { ...route, cost }
    }
    cache.set(key, best)
    return best
  }
  let from = resolveZone(origin)?.short ?? ''
  const stops: EpicStop[] = []
  // Nearest-neighbour heuristic, with more objectives winning equal-cost ties.
  while (groups.size) {
    const candidates = [...groups].flatMap(([zone, objectives]) => {
      const route = leg(from, zone)
      return route ? [{ zone, objectives, leg: route }] : []
    }).sort((a,b) => a.leg.cost - b.leg.cost || b.objectives.length - a.objectives.length || a.zone.localeCompare(b.zone))
    const next = candidates[0]
    if (!next) break
    stops.push(next)
    groups.delete(next.zone)
    from = next.zone
  }
  for (const objectives of groups.values()) unplaced.push(...objectives)
  return { stops, unplaced, blocked }
}
