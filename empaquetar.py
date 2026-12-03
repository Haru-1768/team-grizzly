# Arma el .zip que se sube a Cloudflare Pages:  python empaquetar.py
# A sw.js le agrega una marca que cambia con el contenido: así los celulares notan que hay una versión nueva.
import hashlib
import sys
import zipfile
from pathlib import Path

APP = Path(__file__).parent
destino = Path(sys.argv[1]) if len(sys.argv) > 1 else APP.parent / "teamgrizzly.zip"

rutas = [APP / f for f in ("index.html", "manifest.webmanifest", "sw.js", "_headers")]
for carpeta in ("css", "js", "img"):
    rutas += sorted(f for f in (APP / carpeta).rglob("*") if f.is_file())

archivos = {f.relative_to(APP).as_posix(): f.read_bytes() for f in rutas}
marca = hashlib.sha256(b"".join(archivos.values())).hexdigest()[:12]
archivos["sw.js"] += f"// Versión {marca}\n".encode()

with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
    for nombre, contenido in archivos.items():
        z.writestr(nombre, contenido)
print(f"{destino}: {len(archivos)} archivos, versión {marca}")
