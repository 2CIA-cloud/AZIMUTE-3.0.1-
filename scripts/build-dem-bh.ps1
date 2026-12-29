<#
.SYNOPSIS
  Gera o pacote regional de relevo offline bh-rmbh-dem.pmtiles (Terrarium RGB, BH e RMBH).
.DESCRIPTION
  Separado do Planetiler (que gera apenas tiles vetoriais MVT).
  Pre-requisitos no Windows:
    - Python 3.10+ no PATH
    - Pacotes Python: pip install requests pmtiles mercantile
  BBox alvo (BH + RMBH): -44.35,-20.15,-43.75,-19.65 | Zoom: 0..12
  Estimativa de tamanho: ~12 MB a 28 MB (PMTiles v3 raster PNG Terrarium).
  Armazenamento no Android: copiar para filesDir/maps/bh-rmbh-dem.pmtiles
  (registrado no manifest.json com type "dem-terrain", fora do Git e do APK).
#>

param(
  [string]$OutDir = ".\offline-map-build",
  [int]$MinZoom = 0,
  [int]$MaxZoom = 12,
  [double]$West = -44.35,
  [double]$South = -20.15,
  [double]$East = -43.75,
  [double]$North = -19.65
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$DemOut = Join-Path $OutDir "bh-rmbh-dem.pmtiles"
$PyScript = Join-Path $OutDir "_build_dem_pmtiles.py"

@'
import json
import sys
import time
import mercantile
import requests
from pmtiles.tile import TileType, Compression, zxy_to_tileid
from pmtiles.writer import Writer

out_path = sys.argv[1]
min_z = int(sys.argv[2])
max_z = int(sys.argv[3])
west, south, east, north = map(float, sys.argv[4:8])

tiles = list(mercantile.tiles(west, south, east, north, range(min_z, max_z + 1)))
print(f"Total de tiles Terrarium a empacotar (z{min_z}..z{max_z}): {len(tiles)}")

session = requests.Session()
session.headers.update({"User-Agent": "AZIMUTE-DEM-Builder/1.0"})

with open(out_path, "wb") as f:
    writer = Writer(f)
    items = []
    for t in tiles:
        tid = zxy_to_tileid(t.z, t.x, t.y)
        items.append((tid, t))
    items.sort(key=lambda x: x[0])

    for idx, (tid, t) in enumerate(items, 1):
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{t.z}/{t.x}/{t.y}.png"
        resp = session.get(url, timeout=15)
        if resp.status_code == 200 and resp.content:
            writer.write_tile(tid, resp.content)
        if idx % 100 == 0:
            print(f"Progresso: {idx}/{len(items)}")
            time.sleep(0.05)

    writer.finalize(
        {
            "tile_type": TileType.PNG,
            "tile_compression": Compression.NONE,
            "min_zoom": min_z,
            "max_zoom": max_z,
            "min_lon_e7": int(west * 1e7),
            "min_lat_e7": int(south * 1e7),
            "max_lon_e7": int(east * 1e7),
            "max_lat_e7": int(north * 1e7),
            "center_zoom": min(10, max_z),
            "center_lon_e7": int(((west + east) / 2.0) * 1e7),
            "center_lat_e7": int(((south + north) / 2.0) * 1e7),
        },
        {"name": "BH/RMBH Terrarium DEM", "encoding": "terrarium", "type": "dem-terrain"},
    )
print(f"DEM PMTiles gerado em: {out_path}")
'@ | Set-Content -Path $PyScript -Encoding UTF8

Write-Host "Gerando $DemOut (z$MinZoom..z$MaxZoom)..."
python $PyScript $DemOut $MinZoom $MaxZoom $West $South $East $North

if (Test-Path $DemOut) {
  $mb = [math]::Round((Get-Item $DemOut).Length / 1MB, 2)
  Write-Host "Concluido: $DemOut ($mb MB)"
  Write-Host "Envie para filesDir/maps/bh-rmbh-dem.pmtiles no Android."
}
