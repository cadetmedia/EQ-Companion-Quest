# Quest Edition 1.0.2 release verification

This is a verification record for the candidate, not a claim that the release is published.

## Candidate behavior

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

Pending release record: candidate commit, production check/build run URLs, exact audit/test totals, publication run, public installer checksum and the controlled installed 1.0.1 upgrade result.

## Remaining live checks

No live EverQuest Legends gameplay has been performed by this automation. The owner will verify actual gameplay after publication. No automatic download/install upgrade should be claimed solely from a clean installer launch, manifest inspection or a source-level updater test.
