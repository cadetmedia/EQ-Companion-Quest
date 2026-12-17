import { useState, type JSX } from 'react'
import type { EpicRow } from '../../../../shared/quests/epicTracker'
import { epicNpcGuide } from '../../../../shared/quests/epicNpcGuide'
import type { BoardProps } from './EpicBoard'

export function EpicNpcGuide({ row, board }: { row: EpicRow; board: BoardProps }): JSX.Element | null {
  const [feedback, setFeedback] = useState('')
  const guide = epicNpcGuide(row)
  if (!guide.npc && !guide.commands.length && !guide.location) return null
  const copy = (value: string): void => {
    void navigator.clipboard.writeText(value).then(() => setFeedback('Copied: ' + value), () => setFeedback('Copy failed. Select the text manually.'))
  }
  return <details className="ep-note" data-testid="epic-npc-guide">
    <summary>NPC dialogue and location</summary>
    <div className="ep-line ep-place">
      {guide.npc && <button onClick={() => board.mob(guide.npc)}>{guide.npc}</button>}
      {guide.zone && <button onClick={() => board.zone(guide.zone)}>{guide.zone}</button>}
    </div>
    {guide.location && <div className="ep-line"><code>{guide.location}</code><button onClick={() => copy(guide.location)}>Copy coordinates</button><small>{guide.locationSource ?? 'Source unspecified'}</small></div>}
    <p>{guide.locationTip}</p>
    {guide.commands.map((say,i) => <div key={i} className="ep-line"><code>{say.command}</code><button title={say.tip} onClick={() => copy(say.command)}>Copy</button></div>)}
    {guide.npc && !guide.commands.length && <p>No specific dialogue recorded for this action. Check the full guide before a hand-in.</p>}
    {feedback && <div role="status">{feedback}</div>}
  </details>
}
