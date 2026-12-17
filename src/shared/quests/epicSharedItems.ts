import type { Epic, EpicRow } from './epicTracker'
import { questCountKey } from './questEvidence'

export interface SharedItemUse { epic: string; action: string; quantity: number }
export interface SharedEpicItem {
  key: string
  name: string
  owned: number
  required: number
  missing: number
  uses: SharedItemUse[]
}

// Count pending explicit hand-in/recipe inputs, not their farming rows. A later
// producer can satisfy an input, so this is a gross outstanding demand, not a loot order.
function inputs(row: EpicRow): EpicRow['supplies'] {
  if (row.done || row.optional) return []
  if (row.node.kind !== 'hand' && row.node.kind !== 'combine') return []
  return row.supplies
}

function addRow(items: Map<string, SharedEpicItem>, epic: Epic, row: EpicRow): void {
  const perAction = new Map<string, { name: string; owned: number; quantity: number }>()
  for (const s of inputs(row)) {
    const key = questCountKey(s.name)
    if (!key || s.need <= 0) continue
    const previous = perAction.get(key)
    // Each supply can carry the whole same-item requirement; do not add identical pipes twice.
    perAction.set(key, { name: s.label, owned: Math.max(previous?.owned ?? 0, s.have), quantity: Math.max(previous?.quantity ?? 0, s.need) })
  }
  for (const [key, s] of perAction) {
    const item = items.get(key) ?? { key, name: s.name, owned: 0, required: 0, missing: 0, uses: [] }
    item.owned = Math.max(item.owned, s.owned)
    item.required += s.quantity
    item.missing = Math.max(0, item.required - item.owned)
    item.uses.push({ epic: epic.name, action: row.action, quantity: s.quantity })
    items.set(key, item)
  }
}

/** Inventory is one pool for the current character, not one copy per selected class. */
export function epicSharedItems(epics: readonly Epic[], query = ''): SharedEpicItem[] {
  const items = new Map<string, SharedEpicItem>()
  for (const epic of epics) {
    if (epic.finished) continue
    const seen = new Set<string>()
    for (const section of epic.sections) {
      for (const row of section.rows) {
        if (seen.has(row.node.key)) continue
        seen.add(row.node.key)
        addRow(items, epic, row)
      }
    }
  }
  const needle = query.trim().toLowerCase()
  return [...items.values()].filter(i => i.name.toLowerCase().includes(needle))
    .sort((a,b) => b.missing - a.missing || a.name.localeCompare(b.name))
}
