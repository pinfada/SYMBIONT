"""Empaqueter uniquement les entrées Chrome construites et la notice d’installation."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import json

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
docs = root / "docs" / "mission-parole-tenue"
manifest = json.loads((dist / "manifest.json").read_text())
if manifest != json.loads((root / "manifest.json").read_text()):
    raise SystemExit("Reconstruire d’abord le paquet Chrome avec npm run build.")
files = [manifest["background"]["service_worker"], manifest["action"]["default_popup"],
         "content/index.js", "popup.css", "popup.js", "manifest.json", *manifest["icons"].values()]
payload = {f"SYMBIONT-Chrome/{name}": (dist / name).read_bytes() for name in files}
payload["INSTALLER.txt"] = (docs / "INSTALLER.txt").read_bytes()
archive = docs / "SYMBIONT-Chrome.zip"
with ZipFile(archive, "w") as out:
    for name in sorted(payload):
        entry = ZipInfo(name)
        entry.external_attr = 0o100644 << 16
        out.writestr(entry, payload[name], compress_type=ZIP_DEFLATED)
print(archive)
