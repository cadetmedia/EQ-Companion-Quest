# Epic Tracker overlay requirements

Requested by the owner on 2026-12-19 for Quest Edition 1.0.2. The release remains gated until every required check passes.

| Request | Status |
| --- | --- |
| Independent Epic Tracker overlay menu entry, simultaneous with Quests | Implemented; automated Windows validation pending |
| Select one or more class epics and use corrected epicReader routes | Implemented; automated Windows validation pending |
| Accurate required-step progress, next objectives and completed state | Implemented; automated Windows validation pending |
| Inventory quantities, NPCs, verified zones/coordinates and dialogue | Implemented; automated Windows validation pending |
| Reuse waypoint and /say copying and manual quest progress seam | Implemented; automated Windows validation pending |
| React to inventory, quest progress and character changes without leaking progress | Implemented; automated Windows validation pending |
| Reuse Ready, Focus, zone, Status and Next controls and existing styling | Implemented; automated Windows validation pending |
| Independent position, dimensions, visibility, opacity, font and lock preferences surviving restart | Implemented; automated Windows validation pending |
| Missing data, loading and closing handled without errors or excessive work | Implemented; automated Windows validation pending |
| Preserve six implemented epic features and approved UI | Required regression gate |
| Typecheck, full lint, unit regression and Electron e2e | Required release gate |
| Production npm audit and Rust audit | Required release gate |
| Exact production Windows build, installation and launch | Required release gate |
| Quest-only updater identity, manifest, hashes and published asset checks | Required release gate |
| Controlled 1.0.1 to 1.0.2 upgrade with preserved settings and progress where executable | Pending environment verification |
| Publish only through quest-publish after exact-commit production checks and installer verification | Required release gate |
| Live EverQuest Legends gameplay | Owner testing after publication; not performed by automation |
| Left navigation replaces the prior page, including Loot → Epics, without retaining stale DOM (owner, 2026-12-19) | Fixed unique Epic sibling key; Electron regression pending |
