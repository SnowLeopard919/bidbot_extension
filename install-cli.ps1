param([string]$ExtensionId)
$ErrorActionPreference = 'Stop'
if (!$ExtensionId) { $ExtensionId = Read-Host 'Paste the extension ID shown in Bidbot Connection' }
if ($ExtensionId -cnotmatch '^[a-p]{32}$') { throw 'Expected a 32-letter Chrome extension ID' }
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (!$node) {
  $node = Join-Path $HOME 'Documents\bidbot_workspace\bidbot_dashboard\node-v22.24.0-win-x64\node.exe'
}
if (!(Test-Path -LiteralPath $node)) {throw 'Install Node.js 22 first.'}
$dir = Join-Path $env:LOCALAPPDATA 'BidbotCLI'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'cli-host.mjs') -Destination $dir -Force
$launcher = Join-Path $dir 'run.cmd'
$manifest = Join-Path $dir 'host.json'
[IO.File]::WriteAllText($launcher, "@echo off`r`n`"$node`" `"%~dp0cli-host.mjs`"`r`n")
$hostConfig = @{name='com.bidbot.cli';description='Bidbot CLI';path=$launcher;type='stdio';allowed_origins=@("chrome-extension://$ExtensionId/")}
[IO.File]::WriteAllText($manifest,($hostConfig | ConvertTo-Json))
$key='HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.bidbot.cli'
New-Item -Path $key -Force | Out-Null
Set-Item -LiteralPath $key -Value $manifest
Write-Output "Bidbot CLI connected to Chrome extension $ExtensionId."
