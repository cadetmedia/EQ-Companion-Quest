# Epic Tracker overlay requirements

Requested by the owner on 2026-12-19 for Quest Edition 1.0.2. Version 1.0.2 was published after its automated release gates passed.

| Request | Status |
| --- | --- |
| Independent Epic Tracker overlay menu entry, simultaneous with Quests | Implemented and verified in production run 50542486750 |
| Select one or more class epics and use corrected epicReader routes | Implemented and verified in production run 50542486750 |
| Accurate required-step progress, next objectives and completed state | Implemented and verified in production run 50542486750 |
| Inventory quantities, NPCs, verified zones/coordinates and dialogue | Implemented and verified in production run 50542486750 |
| Reuse waypoint and /say copying and manual quest progress seam | Implemented and verified in production run 50542486750 |
| React to inventory, quest progress and character changes without leaking progress | Implemented and verified in production run 50542486750 |
| Reuse Ready, Focus, zone, Status and Next controls and existing styling | Implemented and verified in production run 50542486750 |
| Independent position, dimensions, visibility, opacity, font and lock preferences surviving restart | Implemented and verified in production run 50542486750 |
| Missing data, loading and closing handled without errors or excessive work | Implemented and verified in production run 50542486750 |
| Preserve six implemented epic features and approved UI | Passed production regression |
| Typecheck, full lint, unit regression and Electron e2e | Passed exact production/publication verification |
| Production npm audit and Rust audit | Passed exact production/publication verification |
| Exact production Windows build, installation and launch | Passed exact production/publication verification |
| Quest-only updater identity, manifest, hashes and published asset checks | Passed exact production/publication verification |
| Controlled 1.0.1 to 1.0.2 upgrade with preserved settings and progress where executable | Passed installed 1.0.1 upgrade and preservation checks |
| Publish only through quest-publish after exact-commit production checks and installer verification | Passed exact production/publication verification |
| Live EverQuest Legends gameplay | Owner testing after publication; not performed by automation |
| Left navigation replaces the prior page, including Loot → Epics, without retaining stale DOM (owner, 2026-12-19) | Fixed unique Epic sibling key; navigation replacement Electron regression passed |
