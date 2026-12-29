<#
.SYNOPSIS
  Gera o indice espacial local de logradouros e cruzamentos bh-rmbh-qth.sqlite (BH e RMBH).
.DESCRIPTION
  Extrai vias, bairros e cruzamentos do recorte sudeste-latest.osm.pbf para SQLite particionado por celula de grade.
  Pre-requisitos no Windows:
    - Python 3.10+ no PATH
    - Pacote Python osmium: pip install osmium
    - Arquivo sudeste-latest.osm.pbf em .\offline-map-build\ (baixado pelo scripts/build-pmtiles-bh.ps1)
  BBox alvo (BH + RMBH): -44.35,-20.15,-43.75,-19.65
  Estimativa de tamanho: ~15 MB a 35 MB (SQLite com indice por celula de grade e nome normalizado).
  Armazenamento no Android: copiar para filesDir/maps/bh-rmbh-qth.sqlite (fora do Git e do APK).
#>

param(
  [string]$OutDir = ".\offline-map-build",
  [double]$West = -44.35,
  [double]$South = -20.15,
  [double]$East = -43.75,
  [double]$North = -19.65
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$PbfPath = Join-Path $OutDir "sudeste-latest.osm.pbf"
if (-not (Test-Path $PbfPath)) {
  throw "Arquivo $PbfPath nao encontrado. Execute scripts/build-pmtiles-bh.ps1 primeiro."
}

$SqliteOut = Join-Path $OutDir "bh-rmbh-qth.sqlite"
$PyScript = Join-Path $OutDir "_build_qth_sqlite.py"

@'
import os
import sqlite3
import sys
import unicodedata
import osmium

pbf_path = sys.argv[1]
db_path = sys.argv[2]
west, south, east, north = map(float, sys.argv[3:7])

def norm(text):
    s = unicodedata.normalize("NFD", str(text or ""))
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return " ".join(s.lower().split())

if os.path.exists(db_path):
    os.remove(db_path)

conn = sqlite3.connect(db_path)
cur = conn.cursor()
cur.execute("PRAGMA journal_mode=OFF")
cur.execute("PRAGMA synchronous=OFF")
cur.execute("""
CREATE TABLE qth_streets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cell_lat INTEGER NOT NULL,
  cell_lng INTEGER NOT NULL,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  suburb TEXT DEFAULT '',
  city TEXT DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  corner TEXT DEFAULT ''
)
""")

class StreetExtractor(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.batch = []
        self.count = 0

    def way(self, w):
        if "highway" not in w.tags or "name" not in w.tags:
            return
        nodes = [n for n in w.nodes if n.location.valid()]
        if not nodes:
            return
        mid = nodes[len(nodes) // 2].location
        lat, lng = mid.lat, mid.lon
        if not (south <= lat <= north and west <= lng <= east):
            return
        name = w.tags.get("name", "").strip()
        if not name:
            return
        suburb = w.tags.get("addr:suburb", "") or w.tags.get("is_in:suburb", "")
        city = w.tags.get("addr:city", "") or "Belo Horizonte"
        cell_lat = int(round(lat * 100))
        cell_lng = int(round(lng * 100))
        self.batch.append((cell_lat, cell_lng, name, norm(name), suburb, city, lat, lng, ""))
        if len(self.batch) >= 2000:
            cur.executemany(
                "INSERT INTO qth_streets (cell_lat, cell_lng, name, name_norm, suburb, city, lat, lng, corner) VALUES (?,?,?,?,?,?,?,?,?)",
                self.batch,
            )
            self.count += len(self.batch)
            self.batch.clear()

handler = StreetExtractor()
handler.apply_file(pbf_path, locations=True)
if handler.batch:
    cur.executemany(
        "INSERT INTO qth_streets (cell_lat, cell_lng, name, name_norm, suburb, city, lat, lng, corner) VALUES (?,?,?,?,?,?,?,?,?)",
        handler.batch,
    )
    handler.count += len(handler.batch)

cur.execute("CREATE INDEX idx_qth_cell ON qth_streets (cell_lat, cell_lng)")
cur.execute("CREATE INDEX idx_qth_norm ON qth_streets (name_norm)")
conn.commit()
cur.execute("VACUUM")
conn.close()
print(f"Total de vias indexadas: {handler.count} -> {db_path}")
'@ | Set-Content -Path $PyScript -Encoding UTF8

Write-Host "Gerando indice QTH SQLite em $SqliteOut..."
python $PyScript $PbfPath $SqliteOut $West $South $East $North

if (Test-Path $SqliteOut) {
  $mb = [math]::Round((Get-Item $SqliteOut).Length / 1MB, 2)
  Write-Host "Concluido: $SqliteOut ($mb MB)"
  Write-Host "Envie para filesDir/maps/bh-rmbh-qth.sqlite no Android."
}
