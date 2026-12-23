[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$Root)

$ErrorActionPreference = 'Stop'
. (Join-Path $Root 'scripts\common-windows.ps1')

$managed = 'C:\Local Data\CodexDreamSkin\cdp-profile'
$install = [pscustomobject]@{ Executable = 'C:\App\ChatGPT.exe'; ManagedProfilePath = $managed }
$stage = [pscustomobject]@{
  ProcessId = 1; ExecutablePath = $install.Executable
  CommandLine = 'ChatGPT.exe --user-data-dir=C:\Local\CodexStage\Profile'
}
$ordinary = [pscustomobject]@{
  ProcessId = 2; ExecutablePath = $install.Executable; CommandLine = 'ChatGPT.exe'
}
$skin = [pscustomobject]@{
  ProcessId = 3; ExecutablePath = $install.Executable
  CommandLine = 'ChatGPT.exe "--user-data-dir=C:\Local Data\CodexDreamSkin\cdp-profile"'
}
$child = [pscustomobject]@{
  ProcessId = 4; ExecutablePath = $install.Executable
  CommandLine = 'ChatGPT.exe --type=renderer --user-data-dir="C:\Local Data\CodexDreamSkin\cdp-profile"'
}

if (Test-DreamSkinPreviousProfileActive -Processes @($stage) -SavedProfile $managed -ProfilePath $managed) {
  throw 'A separate profile blocked startup after a Store update.'
}
foreach ($process in @($ordinary, $skin, $child, [pscustomobject]@{ CommandLine = $null })) {
  if (-not (Test-DreamSkinPreviousProfileActive -Processes @($stage, $process) -SavedProfile $managed -ProfilePath $managed)) {
    throw 'Startup ignored a matching or unidentified process in the previous package.'
  }
}
if (Test-DreamSkinProcessProfile -CommandLine "$($skin.CommandLine) --user-data-dir=C:\Other" -ProfilePath $managed) {
  throw 'Ambiguous profile arguments were accepted.'
}

function Get-CimInstance {
  param($ClassName, $Filter, $ErrorAction)
  if ($Filter -like 'ProcessId = *') { return $script:listener }
  return @($stage, $ordinary, $skin, $child)
}
function Get-DreamSkinPortListeners {
  param([int]$Port)
  return [pscustomobject]@{ LocalAddress = '127.0.0.1'; OwningProcess = $script:listener.ProcessId }
}
$selected = @(Get-DreamSkinCodexProcessesExcept -Codex $install)
if (($selected.ProcessId -join ',') -ne '3,4') { throw 'Rollback selected the wrong profile.' }
foreach ($script:listener in @($ordinary, $stage, $skin)) {
  if ((Test-DreamSkinCodexPortOwner -Port 9335 -Codex $install) -ne ($script:listener.ProcessId -eq 3)) {
    throw 'The listener did not match the selected profile.'
  }
}
Write-Output 'PASS: startup, listener verification and rollback distinguish Codex profiles.'
