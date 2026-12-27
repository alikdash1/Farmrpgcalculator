# Farm RPG Crafting Calculator — data refresh.
# Re-downloads source snapshots into raw\, then regenerates data\ via tools\build-data.mjs.
# Never touches data\drop_overrides.json (your hand corrections always win).
#
# Usage: .\update-data.ps1            (fetch everything, then rebuild)
#        .\update-data.ps1 -BuildOnly (skip downloads, just rebuild from existing raw\)
#
# NOTE: items/recipes come from coderanger/farmrpg-etl2, which has no public export
# URL - refresh raw\items-etl2.json manually when that project publishes a snapshot.

param([switch]$BuildOnly)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# This script lives in tools\, one level below the project root.
$Root = if ($PSScriptRoot) { Split-Path -Parent $PSScriptRoot } else { (Get-Location).Path }
$Raw = Join-Path $Root "raw"
New-Item -ItemType Directory -Force -Path $Raw | Out-Null

$ExtBase = "https://raw.githubusercontent.com/coderanger/farmrpg-ext/main/data"
$Sources = [ordered]@{
    "drop_rates.json"        = "$ExtBase/drop_rates.json"
    "locations.json"         = "$ExtBase/locations.json"
    "cooking_recipes.json"   = "$ExtBase/cooking_recipes.json"
    "cooking_recipe_items.json" = "$ExtBase/cooking_recipe_items.json"
    "xp.json"                = "$ExtBase/xp.json"
}

function Save-Raw([string]$Name, [string]$Content) {
    # only ever write things that parse as JSON - never poison raw\ with HTML
    $trimmed = $Content.TrimStart()
    if ($trimmed.Length -lt 1 -or ($trimmed[0] -ne "{" -and $trimmed[0] -ne "[")) {
        throw "response is not JSON"
    }
    $null = $Content | ConvertFrom-Json   # hard validation
    $dest = Join-Path $Raw $Name
    if (Test-Path $dest) { Copy-Item $dest "$dest.bak" -Force }  # rollback copy
    Set-Content -LiteralPath $dest -Value $Content -Encoding UTF8
    Write-Host ("  ok {0} ({1} KB)" -f $Name, [math]::Round((Get-Item $dest).Length / 1KB))
}

function Get-GitHub([string]$Url) {
    try {
        $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 60 `
            -Headers @{ "User-Agent" = "farmrpg-calc update-data" }
        return $r.Content
    } catch {
        Write-Warning "fetch failed: $Url -> $($_.Exception.Message)"
        return $null
    }
}

$failures = 0
if (-not $BuildOnly) {
    foreach ($name in $Sources.Keys) {
        Write-Host "- fetching $name ..."
        $content = Get-GitHub $Sources[$name]
        if ($null -eq $content) { $failures++; continue }
        try { Save-Raw $name $content } catch { $failures++; Write-Warning "rejected $name : $($_.Exception.Message)" }
    }

    # Market prices: raw\market-pricecheck.json is saved by hand. The price-check
    # site blocks automated downloads, and this script respects that.

    if (-not (Test-Path (Join-Path $Raw "items-etl2.json"))) {
        Write-Warning "raw\items-etl2.json missing - etl2 has no public export; primary dataset stays whatever you last saved."
    }
}

Write-Host "`nbuilding data\ ..."
node (Join-Path $Root "tools\build-data.mjs")
if ($LASTEXITCODE -ne 0) { Write-Error "build-data.mjs failed"; exit 1 }

if ($failures -gt 0) {
    Write-Warning "$failures source(s) failed; rebuilt from everything available (.bak copies kept next to raw files)."
} else {
    Write-Host "done."
}
