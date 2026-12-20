param(
  [switch]$Stop,
  [switch]$NoBrowser,
  [ValidateRange(1,65535)][int]$Port = 4187,
  [ValidateSet('en','zh-Hant')][string]$Language
)
$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$serverFile = Join-Path $project 'scripts\serve-local.mjs'
$siteUrl = "http://127.0.0.1:$Port/"
$identity = 'hexamotion-studio'
function Get-HexamotionHealth {
  try { return Invoke-RestMethod -Uri ($siteUrl + '__stewart_health') -TimeoutSec 2 } catch { return $null }
}
try {
  $health = Get-HexamotionHealth
  if ($Stop) {
    if (-not $health) { Write-Output 'HEXAMOTION is already stopped.'; exit 0 }
    if ($health.app -ne $identity -or $health.root -ne (Join-Path $project 'dist')) { throw "Port $Port belongs to another checkout. No process was stopped." }
    $serverProcessId = 0
    if (-not [int]::TryParse([string]$health.pid, [ref]$serverProcessId) -or $serverProcessId -le 0 -or $health.port -ne $Port) {
      throw 'Invalid local server identity. No process was stopped.'
    }
    $serverProcess = Get-Process -Id $serverProcessId -ErrorAction SilentlyContinue
    if ($serverProcess) {
      try {
        # Retain this process handle from identity check through shutdown.
        # A stop request alone can return before Windows frees the listener.
        $null = $serverProcess.Handle
        $running = Get-CimInstance Win32_Process -Filter "ProcessId = $serverProcessId"
        if ($running.Name -ne 'node.exe' -or -not $running.CommandLine.Contains($serverFile)) {
          throw 'The running process does not match this HEXAMOTION launcher. No process was stopped.'
        }
        if (-not $serverProcess.HasExited) { Stop-Process -InputObject $serverProcess }
        if (-not $serverProcess.WaitForExit(5000)) {
          throw "The local server is still stopping on port $Port. Please try again."
        }
      } finally { $serverProcess.Dispose() }
    }
    Write-Output 'HEXAMOTION stopped.'
    exit 0
  }
  if ($health -and ($health.app -ne $identity -or $health.root -ne (Join-Path $project 'dist'))) {
    throw "Port $Port is in use. Run with -Port 4188 to use another port."
  }
  if (-not $health) {
    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    $nodePath = if ($nodeCommand) { $nodeCommand.Source } else {
      $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1
      if ($runtime) { Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe' }
    }
    if (-not $nodePath -or -not (Test-Path -LiteralPath $nodePath)) { throw 'Install Node.js 22.13 or later to run the offline edition.' }
    if (-not (Test-Path -LiteralPath (Join-Path $project 'dist\index.html'))) { throw 'The HEXAMOTION build is missing. Run pnpm build inside hexamotion first.' }
    $logDir = Join-Path $project 'work\launcher'
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    $previousPort = $env:HEXAMOTION_PORT
    try {
      $env:HEXAMOTION_PORT = [string]$Port
      $service = Start-Process -FilePath $nodePath -ArgumentList ('"' + $serverFile + '"') -WorkingDirectory $project -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDir 'server.log') -RedirectStandardError (Join-Path $logDir 'server-error.log')
    } finally { $env:HEXAMOTION_PORT = $previousPort }
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
      $health = Get-HexamotionHealth
      if ($health) { break }
      $service.Refresh()
      if ($service.HasExited) { throw 'The local server failed. See hexamotion\work\launcher\server-error.log.' }
      Start-Sleep -Milliseconds 200
    }
  }
  if (-not $health -or $health.app -ne $identity -or $health.root -ne (Join-Path $project 'dist')) { throw "HEXAMOTION could not start on port $Port." }
  $launchUrl = $siteUrl
  if ($Language) { $launchUrl += '?lang=' + $Language }
  if (-not $NoBrowser) { Start-Process $launchUrl }
  Write-Output ('HEXAMOTION ready: ' + $launchUrl)
} catch {
  Write-Error $_.Exception.Message
  exit 1
}
