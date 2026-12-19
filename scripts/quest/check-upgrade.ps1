# Hosted Windows release gate: real installed 1.0.1 updater, exact production candidate.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'The upgrade gate requires a disposable GitHub-hosted Windows runner'
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$dir = "release/$version"
$exe = "EQ-Companion-Quest-Setup-$version.exe"
node --import tsx scripts/community/check-release-identity.mts $dir $version $exe --require-unpacked
if ($LASTEXITCODE -ne 0) { throw 'Incorrect candidate release identity' }
$dest = "$env:LOCALAPPDATA\Programs\eq-companion-quest"
$settingsDir = "$env:APPDATA\eq-companion-quest"
if (Test-Path $settingsDir) { throw 'Upgrade test refuses to overwrite existing Quest settings' }
$old = Join-Path $env:RUNNER_TEMP 'EQ-Companion-Quest-Setup-1.0.1.exe'
Invoke-WebRequest 'https://github.com/cadetmedia/EQ-Companion-Quest/releases/download/quest-stable/EQ-Companion-Quest-Setup-1.0.1.exe' -OutFile $old
# Pinned from the public Quest-only SHA256SUMS.txt before candidate publication.
if ((Get-FileHash $old -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'c3a364013bd71470cea14c34c16a070cec701431b9d80de49a60d2ca59eea7bf') {
  throw 'Public 1.0.1 installer checksum differs from its verified release'
}
$setup = Start-Process -FilePath $old -ArgumentList '/S' -PassThru -Wait
if ($setup.ExitCode -ne 0) { throw 'Public 1.0.1 installation failed' }
function Stop-QuestProcess {
  Get-Process -Name 'EQ Companion Quest Edition' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$dest\EQ Companion Quest Edition.exe" } | Stop-Process -Force
}
Start-Sleep 2
Stop-QuestProcess
# An updater is allowed to re-emit ready from a verified pending cache. This gate must
# prove a new network download, so start only Quest Edition's updater cache empty.
$updateCache = "$env:LOCALAPPDATA\eq-companion-quest-updater"
if (Test-Path $updateCache) {
  Write-Host 'Quest updater cache before the controlled download:'
  Get-ChildItem -LiteralPath $updateCache -Recurse -File | Select-Object FullName, Length | Format-Table | Out-String | Write-Host
  Remove-Item -LiteralPath $updateCache -Recurse -Force
}
if (Test-Path $updateCache) { throw 'Quest updater cache did not clear' }
New-Item -ItemType Directory -Force -Path $settingsDir | Out-Null
$settings = Join-Path $settingsDir 'everquest-companion-progress.json'
@'
{
  "schemaVersion": 14,
  "byCharacter": {
    "UpgradeSentinel_freeport": {
      "inventory": {"orb of mastery": 1}, "completedQuests": [],
      "questProgress": {"ticks": {"Magician Epic Quest|upgrade-preserved": true}, "plan": ["Magician Epic Quest"], "pins": ["Magician Epic Quest"]}
    },
    "UpgradeOther_freeport": {
      "inventory": {}, "completedQuests": [],
      "questProgress": {"ticks": {"Magician Epic Quest|upgrade-preserved": false}, "plan": [], "pins": []}
    }
  },
  "overlays": {"quests": {"open": false, "locked": true, "bgAlpha": 0.63, "textScale": 1.1, "bounds": {"x": 83, "y": 91, "width": 410, "height": 340}, "questOverlay": {"sort": "zone", "ready": false, "focus": true}}}
}
'@ | Set-Content -Path $settings -Encoding utf8NoBOM
node --import tsx scripts/quest/check-update.mts "$dest\EQ Companion Quest Edition.exe" $dir
if ($LASTEXITCODE -ne 0) { throw 'Controlled installed 1.0.1 updater check failed' }
# quitAndInstall starts NSIS asynchronously. Wait for the actual installed exe to change.
$changed = $false
for ($i = 0; $i -lt 90; $i++) {
  Start-Sleep 2
  $info = (Get-Item "$dest\EQ Companion Quest Edition.exe" -ErrorAction SilentlyContinue).VersionInfo
  # Windows resources carry four numeric version components, including a CI build number.
  if ($info -and "$($info.ProductMajorPart).$($info.ProductMinorPart).$($info.ProductBuildPart)" -eq $version) { $changed = $true; break }
}
if (!$changed) { throw "The updater did not install $version" }
Start-Sleep 5
Stop-QuestProcess
$after = Get-Content $settings -Raw | ConvertFrom-Json
if ($after.byCharacter.UpgradeSentinel_freeport.questProgress.ticks.'Magician Epic Quest|upgrade-preserved' -ne $true -or
    $after.byCharacter.UpgradeOther_freeport.questProgress.ticks.'Magician Epic Quest|upgrade-preserved' -ne $false -or
    $after.byCharacter.UpgradeSentinel_freeport.inventory.'orb of mastery' -ne 1 -or
    $after.byCharacter.UpgradeSentinel_freeport.questProgress.plan[0] -ne 'Magician Epic Quest' -or
    $after.byCharacter.UpgradeSentinel_freeport.questProgress.pins[0] -ne 'Magician Epic Quest') { throw 'Update lost or mixed character quest progress' }
$overlay = $after.overlays.quests
if ($overlay.bgAlpha -ne 0.63 -or $overlay.textScale -ne 1.1 -or $overlay.bounds.x -ne 83 -or
    $overlay.bounds.y -ne 91 -or $overlay.bounds.width -ne 410 -or $overlay.bounds.height -ne 340 -or
    $overlay.locked -ne $true -or $overlay.questOverlay.sort -ne 'zone' -or
    $overlay.questOverlay.ready -ne $false -or $overlay.questOverlay.focus -ne $true) { throw 'Update lost saved overlay preferences' }
Write-Host "Verified real 1.0.1 discovery, download and automatic installer upgrade to $version; character progress, inventory and overlay settings survived"
