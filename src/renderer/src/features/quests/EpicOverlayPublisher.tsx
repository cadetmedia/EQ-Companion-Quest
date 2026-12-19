import { useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterRef, CharacterSnap } from '@shared/types'
import { epicReader } from '@shared/quests/epicTracker'
import { buildEpicOverlay, epicOverlaySelection, EPIC_OVERLAY_KEY, EPIC_OVERLAY_SELECTION_KEY, EPIC_OVERLAY_SUMMARY_KEY, EPIC_OVERLAY_TICK_KEY } from '@shared/quests/epicOverlay'
import { buildQuestOverlayPayload, parseQuestOverlayTick, questOverlayRecent, questOverlayTickWrite } from '@shared/quests/questOverlay'
import { questOverlayHere, withQuestOverlayHops } from '@shared/quests/questOverlayZones'
import { useModule } from '../../lib/useModule'
import { useSharedStorage } from '../../overlay/useSharedStorage'
import { useZoneGraph } from '../maps/useZoneTravel'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { useQuestData } from './questData'
import { useQuestTabProgress } from './questProgressSeam'

function write(key: string, raw: string): void {
  try { if (localStorage.getItem(key) !== raw) localStorage.setItem(key, raw) } catch { /* Keep the last readable payload. */ }
}

const readSelection = (raw: string | null): string | null => raw

function Feed({ who }: { who: CharacterRef }) {
  const data = useQuestData()
  const prog = useQuestTabProgress(data)
  const read = useMemo(() => epicReader(), [])
  const mine = useCurrentClasses()
  const selectedRaw = useSharedStorage(EPIC_OVERLAY_SELECTION_KEY, readSelection, null)
  const selected = epicOverlaySelection(selectedRaw, mine)
  const epics = read(data, prog.progress, prog.evidence)
  const [recent, setRecent] = useState<readonly string[]>([])
  const character = `${who.name}|${who.server}`
  const zone = questOverlayHere(useModule<CharacterSnap>('character')?.zone)
  const graph = useZoneGraph()
  const loading = data.loading || prog.loading
  const base = buildEpicOverlay(epics, selected, prog.progress, { loading, recent, standings: prog.evidence.standings })
  const payload = { ...base, character, zone, rows: withQuestOverlayHops(base.rows, zone, graph),
    logNote: data.error ?? (epics.length === 0 && !loading ? 'Epic quest data is unavailable.' : undefined) }
  const live = useRef({ payload, prog })
  useEffect(() => { live.current = { payload, prog } })
  useEffect(() => {
    let active = true
    const offCharacter = window.eq.onCharacter(() => { active = false })
    const receive = (e: StorageEvent): void => {
      if (!active) return
      if (e.key !== EPIC_OVERLAY_TICK_KEY || !e.newValue) return
      const current = live.current
      if (!current.payload.loaded || current.prog.loading) return
      try {
        const scope = JSON.parse(e.newValue) as { character?: string }
        if (scope.character !== character) return
      } catch { return }
      const req = parseQuestOverlayTick(e.newValue)
      if (!req) return
      const tick = questOverlayTickWrite(req, current.payload.rows)
      if (!tick) return
      current.prog.setTick(tick.keys, tick.next)
      setRecent(r => questOverlayRecent(r, req.key, tick.next === true))
    }
    window.addEventListener('storage', receive)
    return () => { offCharacter(); window.removeEventListener('storage', receive) }
  }, [character])
  const raw = JSON.stringify(payload)
  const summary = JSON.stringify({ epics: epics.map(({ code, name, done, total, finished }) => ({ code, name, done, total, finished })), selected })
  useEffect(() => { write(EPIC_OVERLAY_KEY, raw); write(EPIC_OVERLAY_SUMMARY_KEY, summary) }, [raw, summary])
  return null
}

export default function EpicOverlayPublisher() {
  const [who, setWho] = useState<CharacterRef | null | undefined>(undefined)
  // A world rebuild can keep the same character (for example reselecting its log).
  // Each rebuild must replace the feed whose tick listener was invalidated immediately.
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    let alive = true
    let changed = false
    void window.eq.getCharacter().then(c => { if (alive && !changed) setWho(c) })
    const off = window.eq.onCharacter(c => {
      changed = true
      setGeneration(n => n + 1)
      write(EPIC_OVERLAY_KEY, JSON.stringify(buildQuestOverlayPayload({ loaded: false, noCharacter: c === null, plan: 0, rows: [] })))
      write(EPIC_OVERLAY_SUMMARY_KEY, JSON.stringify({ epics: [], selected: [] }))
      setWho(c)
    })
    return () => { alive = false; off() }
  }, [])
  useEffect(() => {
    if (who == null) {
      write(EPIC_OVERLAY_KEY, JSON.stringify(buildQuestOverlayPayload({ loaded: false, noCharacter: who === null, plan: 0, rows: [] })))
      write(EPIC_OVERLAY_SUMMARY_KEY, JSON.stringify({ epics: [], selected: [] }))
    }
  }, [who])
  return who ? <Feed key={`${who.name}|${who.server}|${generation}`} who={who} /> : null
}
