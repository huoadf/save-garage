"""Build, package, sign, and optionally publish a self-updating Save Garage Custom Windows EXE release."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(ROOT / 'scripts'))
import sign_release  # noqa: E402
import updater  # noqa: E402


def read_app_version():
    txt = (ROOT / 'engine' / 'app.py').read_text('utf-8')
    m = re.search(r"^VERSION = '([^']+)'", txt, re.M)
    if not m:
        raise RuntimeError('VERSION not found in engine/app.py')
    return m.group(1)


def set_app_version(version):
    p = ROOT / 'engine' / 'app.py'
    txt = p.read_text('utf-8')
    new_txt, n = re.subn(r"^VERSION = '[^']+'", "VERSION = '%s'" % version, txt, count=1, flags=re.M)
    if n != 1:
        raise RuntimeError('Failed to update VERSION in engine/app.py')
    p.write_text(new_txt, encoding='utf-8')


def build_exe(python_exe):
    cmd = [
        str(python_exe), '-m', 'PyInstaller', str(ROOT / 'engine' / 'main.py'),
        '--name', 'SaveGarage', '--noconsole', '--onedir', '--noconfirm', '--clean',
        '--icon', str(ROOT / 'assets' / 'icon.ico'),
        '--distpath', str(ROOT / 'build_out' / 'dist'),
        '--workpath', str(ROOT / 'build_out' / 'work'),
        '--specpath', str(ROOT / 'build_out'),
        '--paths', str(ROOT / 'engine'),
        '--add-data', f'{ROOT / "vendor"};vendor',
        '--add-data', f'{ROOT / "ui"};ui',
        '--add-data', f'{ROOT / "engine" / "workers"};engine/workers',
        '--add-data', f'{ROOT / "engine" / "xbox_cloud" / "windows"};xbox_cloud/windows',
        '--add-data', f'{ROOT / "NOTICE"};.',
        '--add-data', f'{ROOT / "LICENSE"};.',
        '--add-data', f'{ROOT / "CREDITS.md"};.',
        '--add-data', f'{ROOT / "README.md"};.',
        '--hidden-import', 'app', '--hidden-import', 'bootstrap', '--hidden-import', 'updater',
        '--hidden-import', 'ed25519', '--hidden-import', 'money', '--hidden-import', 'garlic',
        '--hidden-import', 'savedit', '--hidden-import', 'statnames', '--hidden-import', 'vehicleshare',
        '--hidden-import', 'sqlite3', '--hidden-import', 'ipaddress', '--hidden-import', 'select',
        '--hidden-import', 'uuid', '--hidden-import', 'hashlib', '--hidden-import', 'tempfile',
        '--hidden-import', 'argparse', '--hidden-import', 'contextlib', '--hidden-import', 'stat',
        '--hidden-import', 'zipfile', '--hidden-import', 'runpy', '--hidden-import', 'urllib.parse',
        '--hidden-import', 'xbox_cloud.controller', '--hidden-import', 'xbox_cloud.native_bridge',
        '--hidden-import', 'xbox_cloud.storage', '--hidden-import', 'xbox_cloud.transport',
        '--collect-all', 'cryptography', '--collect-all', 'psutil',
    ]
    subprocess.run(cmd, cwd=str(ROOT), check=True)


def package_release(version):
    dist = ROOT / 'build_out' / 'dist' / 'SaveGarage'
    if not (dist / 'SaveGarage.exe').is_file() or not (dist / '_internal').is_dir():
        raise RuntimeError('Built SaveGarage folder incomplete: %s' % dist)
    build_json = {
        'flavour': 'windows',
        'version': version,
        'frozen': True,
        'files': sorted(['SaveGarage.exe', '_internal', 'build.json']),
    }
    (dist / 'build.json').write_text(json.dumps(build_json, indent=2) + '\n', encoding='utf-8')
    names = sorted(p.name for p in dist.iterdir() if p.name != '.update')
    if names != build_json['files']:
        build_json['files'] = names
        (dist / 'build.json').write_text(json.dumps(build_json, indent=2) + '\n', encoding='utf-8')

    rel_dir = ROOT / 'build_out' / ('release_' + version)
    rel_dir.mkdir(parents=True, exist_ok=True)
    asset_name = updater.ASSETS['windows'].format(v=version)
    zip_path = rel_dir / asset_name
    if zip_path.exists():
        zip_path.unlink()
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in sorted(dist.rglob('*')):
            rel = Path('SaveGarage') / p.relative_to(dist)
            if p.is_dir():
                continue
            z.write(p, rel.as_posix())

    h = hashlib.sha256()
    with open(zip_path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    (rel_dir / updater.SUMS).write_text('%s  %s\n' % (h.hexdigest(), asset_name), encoding='ascii', newline='\n')
    sign_release.sign(rel_dir, sign_release.KEY)
    verified_v = sign_release.check_folder(rel_dir)
    if verified_v != version:
        raise RuntimeError('Signature check version mismatch: %s' % verified_v)
    return rel_dir, zip_path


def publish_release(version, rel_dir, force=False, title=None, notes=None, target='save-garage-custom'):
    tag = 'v' + version
    rel_title = title or ('Save Garage Custom v%s%s' % (version, ' [FORCE]' if force else ''))
    rel_body = notes or (
        ('%s\n\n' % ('[FORCE] Required update — Save Garage installs and restarts automatically.' if force else ''))
        + 'Self-updating Windows build (`%s`). Extract `SaveGarage-%s-windows-x64.zip` and run `SaveGarage.exe`.' % (tag, version)
    )
    assets = [
        str(rel_dir / updater.ASSETS['windows'].format(v=version)),
        str(rel_dir / updater.SUMS),
        str(rel_dir / updater.SIG),
    ]
    subprocess.run([
        'gh', 'release', 'create', tag, *assets,
        '-R', updater.REPO, '--target', target,
        '--title', rel_title, '--notes', rel_body, '--latest',
    ], cwd=str(ROOT), check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--version', help='Version x.y.z (defaults to engine/app.py VERSION)')
    ap.add_argument('--force', action='store_true', help='Mark GitHub release [FORCE] so running apps auto-install and restart')
    ap.add_argument('--title', help='Custom release title')
    ap.add_argument('--notes', help='Custom release notes body')
    ap.add_argument('--skip-build', action='store_true', help='Package already-built build_out/dist/SaveGarage')
    ap.add_argument('--publish', action='store_true', help='Publish signed release assets to GitHub')
    args = ap.parse_args()

    ver = args.version or read_app_version()
    if not updater.parse_version(ver):
        raise SystemExit('Version must be X.Y.Z, got %r' % ver)
    if ver != read_app_version():
        set_app_version(ver)
    py = ROOT / '.venv' / 'Scripts' / 'python.exe'
    if not py.is_file():
        py = Path(sys.executable)
    if not args.skip_build:
        build_exe(py)
    rel_dir, zip_path = package_release(ver)
    print('Packaged & signed %s -> %s (%d bytes)' % (ver, zip_path, zip_path.stat().st_size))
    if args.publish:
        publish_release(ver, rel_dir, force=args.force, title=args.title, notes=args.notes)


if __name__ == '__main__':
    main()
