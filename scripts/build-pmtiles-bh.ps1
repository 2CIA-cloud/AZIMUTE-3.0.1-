<#
.SYNOPSIS
  Gera o pacote regional offline bh-rmbh.pmtiles (Belo Horizonte e RMBH) para o AZIMUTE.
.DESCRIPTION
  Requer Planetiler (Java 17+) ou Tilemaker instalado no PATH, alem de curl/Invoke-WebRequest.
  BBox alvo (BH + RMBH): -44.35,-20.15,-43.75,-19.65 | Zoom: 0..15
  Estimativa de tamanho: ~45 MB a 95 MB (PMTiles v3 vetorial MVT).
  Armazenamento recomendado no Android: copiar para filesDir/maps/bh-rmbh.pmtiles
  ou importar via Ajustes -> Mapa Offline (sem inflar o APK).
#>

param(
  [string]$OutDir = ".\offline-map-build",
  [int]$MaxZoom = 15,
  [string]$Bbox = "-44.35,-20.15,-43.75,-19.65"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$PbfPath = Join-Path $OutDir "sudeste-latest.osm.pbf"
$PmtilesOut = Join-Path $OutDir "bh-rmbh.pmtiles"

if (-not (Test-Path $PbfPath)) {
  Write-Host "Baixando recorte OSM Sudeste (Geofabrik)..."
  Invoke-WebRequest -Uri "https://download.geofabrik.de/south-america/brazil/sudeste-latest.osm.pbf" -OutFile $PbfPath
}

$PlanetilerJar = Join-Path $OutDir "planetiler.jar"
if (-not (Test-Path $PlanetilerJar)) {
  Write-Host "Baixando Planetiler..."
  Invoke-WebRequest -Uri "https://github.com/onthegomap/planetiler/releases/latest/download/planetiler.jar" -OutFile $PlanetilerJar
}

Write-Host "Gerando $PmtilesOut (bbox=$Bbox, maxzoom=$MaxZoom)..."
java -Xmx4g -jar $PlanetilerJar `
  --osm-path="$PbfPath" `
  --output="$PmtilesOut" `
  --bounds="$Bbox" `
  --maxzoom=$MaxZoom `
  --force

if (Test-Path $PmtilesOut) {
  $mb = [math]::Round((Get-Item $PmtilesOut).Length / 1MB, 2)
  Write-Host "Concluido: $PmtilesOut ($mb MB)"
  Write-Host "Para usar no Android sem inflar o APK:"
  Write-Host "  1) Importe pelo app em Ajustes -> Mapa Offline -> + Importar .pmtiles"
  Write-Host "  2) Ou envie via adb para filesDir/maps/bh-rmbh.pmtiles"
}
