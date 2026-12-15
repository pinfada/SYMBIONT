"""Run the packaged extension on an isolated screen; no build or download."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--archive', required=True, type=Path)
parser.add_argument('--suite', choices=['synthetic', 'copies', 'diagnostic', 'existing'], default='synthetic')
parser.add_argument('--expect', choices=['fixed', '1.0.4'], default='fixed')
parser.add_argument('--copies', type=Path, default=Path('/tmp/pt4-campagne'))
parser.add_argument('--out', type=Path)
args = parser.parse_args()
out = args.out or Path(tempfile.mkdtemp(prefix='pt-training-'))
out.mkdir(parents=True, exist_ok=True)
if (out / 'run.json').exists():
    parser.error('Output already contains a run; use a fresh directory.')
archive = args.archive.resolve()
with tempfile.TemporaryDirectory(prefix='pt-training-zip-') as unpacked:
    with zipfile.ZipFile(archive) as z:
        for entry in z.infolist():
            target = Path(unpacked, entry.filename).resolve()
            if not target.is_relative_to(Path(unpacked)) or '\\' in entry.filename or (entry.external_attr >> 16) & 0o170000 == 0o120000:
                parser.error('Unsafe archive entry')
        z.extractall(unpacked)
    manifests = list(Path(unpacked).rglob('manifest.json'))
    if len(manifests) != 1:
        parser.error('Exactly one manifest required')
    extension = manifests[0].parent
    manifest = json.loads(manifests[0].read_text())
    if args.expect == '1.0.4' and manifest['version'] != '1.0.4':
        parser.error('Baseline requires version 1.0.4')
    metadata = {'archive': str(archive), 'archiveSha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
                'version': manifest['version'], 'suite': args.suite, 'expect': args.expect,
                'testFiles': {str(p): hashlib.sha256(p.read_bytes()).hexdigest()
                              for p in [*Path('tests/field').glob('training*.*'), Path('tests/field/terrain.spec.ts'),
                                        Path('tests/field/chrome-display.py'), Path('playwright.field.config.ts')] if p.is_file()},
                'extensionFiles': {str(p.relative_to(extension)): hashlib.sha256(p.read_bytes()).hexdigest()
                                   for p in extension.rglob('*') if p.is_file()}}
    (out / 'run.json').write_text(json.dumps(metadata, indent=2))
    with subprocess.Popen(['Xvfb', '-displayfd', '1', '-nolisten', 'tcp', '-ac', '-screen', '0', '1280x900x24'],
                          stdout=subprocess.PIPE, text=True) as screen:
        try:
            display = ':' + screen.stdout.readline().strip()
            if display == ':':
                raise RuntimeError('No isolated screen')
            env = dict(os.environ, DISPLAY=display, FIELD_DISPLAY=display, FIELD_EXTENSION_DIR=str(extension),
                       TRAINING_SUITE=args.suite, TRAINING_EXPECT=args.expect, TRAINING_COPIES=str(args.copies.resolve()),
                       TRAINING_OUT=str(out.resolve()))
            metadata['display'] = display
            command = ['node', 'node_modules/playwright/cli.js', 'test', '-c', 'playwright.field.config.ts',
                       'terrain.spec.ts' if args.suite == 'existing' else 'training.spec.ts',
                       '--output', str(out / 'playwright'), '--workers=1', '--retries=0']
            metadata['exitCode'] = subprocess.call(command, env=env)
        finally:
            screen.terminate()
            screen.wait(timeout=10)
            metadata['evidenceFiles'] = {str(p.relative_to(out)): hashlib.sha256(p.read_bytes()).hexdigest()
                                         for p in out.rglob('*') if p.is_file() and p.name != 'run.json'}
            (out / 'run.json').write_text(json.dumps(metadata, indent=2))
print(json.dumps({'out': str(out), **metadata}, ensure_ascii=False))
raise SystemExit(metadata['exitCode'])
