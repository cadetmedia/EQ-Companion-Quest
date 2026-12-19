# Quest Edition 1.0.2 release verification

Version **1.0.2** is publicly released. This records its production tests, installed update verification and public asset checks.

## Released behavior

Open **Overlays → Epic Tracker** to track one or more class epics in a dedicated window alongside the general Quests overlay. The overlay reuses the Quests overlay controls, copying actions and character-specific quest progress seam, with the corrected Epic 1.0 route reader.

## Identity and update path

The previously released source (`7e59832c21f6d4222f85295e2f82d016b3d3f962`, 1.0.1 installer source from `.github/quest-release.json`) and the candidate have the same:

- NSIS/application ID: `com.cadetmedia.eqcompanion.quest`.
- Product/executable: `EQ Companion Quest Edition`.
- Install directory: `%LOCALAPPDATA%\Programs\eq-companion-quest`.
- Writable settings/progress directory: `%APPDATA%\eq-companion-quest`.
- Generic update provider: `https://github.com/cadetmedia/EQ-Companion-Quest/releases/download/quest-stable/`.
- Manifest channel: `quest`, which resolves `quest.yml`.
- Updater cache: `eq-companion-quest-updater` (verified by the packaged identity checker).

`applyChannel()` leaves the packaged provider/channel intact, disables prereleases and disables downgrades. No feed override is present. The version increase therefore permits a 1.0.1 client to discover the candidate once the new manifest is public. That is a source/configuration verification; discovery, automatic download and actual update installation require an installed Windows client and must be recorded separately.

The app keeps settings and progress in the same Quest-specific directory across versions. The installer does not delete application data on uninstall. Initial seeding reads the original legacy directory by copying files, never shares its writable directory. No changes in this candidate alter these identities or seeding rules.

## Required evidence

`quest-check.yml` runs typechecking, full lint, production npm audit and Rust dependency audit, plus targeted identity/quest tests including the new epic overlay suite. `quest-windows.yml` builds the engine, runs the full unit regression suite against that binary, runs serial Electron epic/quest overlay regression specs, builds the production NSIS installer and silently installs and launches it. Failure artifacts from Electron are preserved.

The publication request must identify a successful `quest-windows.yml` production run and its exact production commit, with successful `quest-check.yml` on that same commit. The existing publication workflow verifies the installer SHA-256, manifest SHA-512, version, blockmap and production ancestry before uploading. After uploading it downloads and compares the public installer and manifest bytes.

The controlled upgrade gate downloads the public 1.0.1 installer and checks its pinned SHA-256 (`c3a364013bd71470cea14c34c16a070cec701431b9d80de49a60d2ca59eea7bf`). It installs that binary on a fresh hosted Windows runner, seeds valid character-specific quest progress, inventory and overlay preferences, and launches the installed app with Playwright. The test confirms the original packaged feed, redirects only its in-memory updater provider to a loopback server serving the exact production candidate manifest/installer, then invokes the original check and install IPC doors. It requires downloaded/ready status, updater-driven app exit, the installed executable's candidate version and unchanged sentinel progress/settings. The installed app files and its packaged update configuration are not edited. This is a real installed-app updater integration test against a controlled feed; it does not establish public post-publication availability by itself.

The verified production source, build runs, test totals and installer digest are recorded below. Publication and public asset verification passed.

## Remaining live checks

No live EverQuest Legends gameplay has been performed by this automation. The owner will verify actual gameplay after publication. No automatic download/install upgrade should be claimed solely from a clean installer launch, manifest inspection or a source-level updater test.

## Production verification record

- Version: **1.0.2**.
- Built production source: `d556b7ab18b535004606779b20ccc4b2a27f5042`.
- [Production Windows verification, run 50542486750](https://github.com/cadetmedia/EQ-Companion-Quest/actions/runs/50542486750): **passed**.
- [Production checks and audits, run 50542486697](https://github.com/cadetmedia/EQ-Companion-Quest/actions/runs/50542486697): **passed**, including typechecking, full lint, production npm audit and Rust audit.
- Windows full unit suite: **11,900 passed, 0 failed, 41 skipped** (11,941 total).
- Electron: **7/7 specs passed on the first run; 0 retries/flakes**. Includes dedicated Epic Tracker, navigation replacement, Quests, quest next steps, Sky quests, overlay synchronization and Overlays preferences.
- Installed public 1.0.1: fresh manifest and installer requests observed; downloaded installer SHA-512 matched the exact production candidate; real update installation to 1.0.2 and preserved per-character ticks, plan, pins, inventory and overlay settings passed.
- Local copy: `release/1.0.2/EQ-Companion-Quest-Setup-1.0.2.exe`, **141,678,075 bytes**.
- Installer SHA-256: `cc1a9b6998d18ef01be19f7894207763eb7baa80e9313af41efb8d6f2f061824`.
- Local artifact checks: installer SHA-256, manifest SHA-512, version, path and blockmap presence passed.

The navigation defect came from a duplicate React sibling key: the always-mounted Epic gate shared the active page's character key. A minimal reproduction using the installed React/Electron runtime retained both Loot and Epics before the fix and only Epics after giving its gate a unique key. The full application regression requires prior-page DOM removal across repeated sidebar transitions.

The first updater harness used an asynchronous browser wait predicate, which returned before the download finished. The corrected harness polls the original update-status IPC from Node, requires the actual downloaded event and staged bytes, and preserves both network assertions. A separate real-updater reproduction also confirmed that cached files can legitimately emit ready without a new installer request; the controlled gate therefore starts only the Quest updater cache empty on its disposable Windows runner.

## Milestone dashboard

| Milestone | Evidence/status |
| --- | --- |
| Original epic features | Preserved; epic and full regression suites passed |
| Security and dependency cleanup | Production npm audit: zero vulnerabilities; Rust audit: no findings in 142 locked dependencies |
| Electron and Rust verification | Production engine build and Electron suites passed |
| Previous installer verification | Historical runs 50388140569, 50391655239 and 50410138515 confirmed successful |
| Existing UI approval | Owner-approved layout preserved; new overlay reuses Quests controls |
| Overlay source inspection | Complete |
| Dedicated Epic Tracker implementation | Complete |
| Overlay functionality and synchronization testing | Passed, including inventory, character switching and restart persistence |
| Final installer and automatic update verification | Production Windows run passed |
| Public release | Published via run 50544340297; public assets match the tested production artifact |

## Public release verification

- [Public release: EQ Companion Quest Edition 1.0.2](https://github.com/cadetmedia/EQ-Companion-Quest/releases/tag/quest-stable).
- [Direct Windows installer](https://github.com/cadetmedia/EQ-Companion-Quest/releases/download/quest-stable/EQ-Companion-Quest-Setup-1.0.2.exe).
- [Successful guarded publication, run 50544340297](https://github.com/cadetmedia/EQ-Companion-Quest/actions/runs/50544340297), requested by commit `609197c52d64278da85a3c060f507ac046316b65`.
- Publication reinstalled the tested installer and verified a visible, responsive native main window titled **EQ Companion Quest Edition** before uploading.
- Unauthenticated public downloads of the installer, blockmap, `quest.yml` and `SHA256SUMS.txt` were each byte-for-byte identical to production run 50542486750's tested artifact.
- Public `quest.yml` advertises **1.0.2**, the correct Quest installer path and matching SHA-512. The original installed 1.0.1 configuration was verified to use this repository's `quest-stable/quest.yml` feed exclusively.
- This complements the successful real installed 1.0.1 controlled-feed download and installation test; no live EverQuest gameplay was performed.

The production npm audit reported zero vulnerabilities. Cargo audit loaded 1,663 RustSec advisories and scanned 142 locked application dependencies without findings. Installing the audit tool itself emitted yanked-package warnings from the tool's own locked build dependencies; those bootstrap warnings were separate from the successful application audit.
