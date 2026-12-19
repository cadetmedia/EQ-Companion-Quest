import { useState, type CSSProperties, type JSX } from 'react'
import { EPIC_OVERLAY_SELECTION_KEY, EPIC_OVERLAY_SUMMARY_KEY } from '@shared/quests/epicOverlay'
import type { QuestOverlayPayload } from '@shared/quests/questOverlay'
import { useSharedStorage } from './useSharedStorage'

interface Summary {
  epics: { code: string; name: string; done: number; total: number; finished: boolean }[]
  selected: string[]
}
const EMPTY: Summary = { epics: [], selected: [] }

function validEpic(value: unknown): value is Summary['epics'][number] {
  if (value === null || typeof value !== 'object') return false
  const e = value as Record<string, unknown>
  return typeof e.code === 'string' && typeof e.name === 'string' && typeof e.done === 'number' && typeof e.total === 'number' && typeof e.finished === 'boolean'
}

function parse(raw: string | null): Summary {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (value === null || typeof value !== 'object') return EMPTY
    const s = value as Record<string, unknown>
    if (!Array.isArray(s.epics) || !Array.isArray(s.selected)) return EMPTY
    return { epics: s.epics.filter(validEpic), selected: s.selected.filter((v): v is string => typeof v === 'string') }
  } catch {
    return EMPTY
  }
}

function select(selected: string[], code: string): string[] | null {
  const next = selected.includes(code) ? selected.filter(c => c !== code) : [...selected, code]
  try {
    localStorage.setItem(EPIC_OVERLAY_SELECTION_KEY, JSON.stringify(next))
    return next
  } catch {
    // Keep the acknowledged choice if storage is unavailable.
    return null
  }
}

export function EpicOverlayControls({ interactive, noDrag }: { interactive: boolean; noDrag: CSSProperties }): JSX.Element {
  const summary = useSharedStorage(EPIC_OVERLAY_SUMMARY_KEY, parse, EMPTY)
  // A local choice is already persisted; acknowledge the click immediately while main rebuilds.
  const [choice, setChoice] = useState<string[] | null>(null)
  const selected = choice ?? summary.selected
  return (
    <div style={{ ...noDrag, padding: '4px 8px', fontSize: 10.5, maxHeight: 110, overflowY: 'auto' }} data-testid="epic-overlay-selection">
      {interactive && <div style={{ color: 'rgba(255,255,255,0.5)' }}>Track class epics</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 8px' }}>
        {summary.epics.filter(e => interactive || selected.includes(e.code)).map(e => (
          <label key={e.code} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            {interactive && <input type="checkbox" data-testid={`epic-overlay-class-${e.code}`} checked={selected.includes(e.code)} onChange={() => { const next = select(selected, e.code); if (next) setChoice(next) }} />}
            <span data-testid={`epic-overlay-progress-${e.code}`}>{e.code} {e.done}/{e.total} ({e.total > 0 ? Math.round(e.done / e.total * 100) : 0}%){e.finished ? ' · Complete' : ''}</span>
          </label>
        ))}
      </div>
      {summary.epics.length > 0 && selected.length === 0 && <div>Select a class epic to see its objectives.</div>}
    </div>
  )
}

export function epicOverlayEmptyText(payload: QuestOverlayPayload, shown: number): string {
  if (payload.noCharacter) return 'No character yet. Play with logging on and this fills in.'
  if (!payload.loaded) return 'Loading your epics…'
  if (payload.plan === 0) return 'Select a class epic to see its objectives.'
  if (payload.rows.length === 0) return 'Selected epics complete.'
  return shown === 0 ? 'No epic objectives match these filters.' : ''
}
