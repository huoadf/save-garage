"""Tests for frozen Windows EXE auto-update detection, signed staging, and [FORCE] release push."""
import hashlib
import io
import json
import os
import secrets
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))

import ed25519  # noqa: E402
import updater  # noqa: E402


class FakeSignedFetch:
    def __init__(self, rel, files_map):
        self.rel = rel
        self.files = files_map

    def get(self, url, limit, timeout, accept='*/*', sink=None, progress=None, stop=None):
        if url.endswith('/releases/latest'):
            return json.dumps(self.rel).encode('utf-8')
        name = url.rsplit('/', 1)[-1]
        data = self.files[name]
        if sink is not None:
            sink(data)
            if progress:
                progress(len(data))
            return b''
        return data


class CustomFrozenUpdaterTests(unittest.TestCase):
    def test_detect_frozen_windows_bundle(self):
        with tempfile.TemporaryDirectory() as td:
            inst = Path(td) / 'SaveGarage'
            internal = inst / '_internal'
            internal.mkdir(parents=True)
            exe = inst / 'SaveGarage.exe'
            exe.write_bytes(b'MZ')
            (inst / '.update').mkdir()
            (inst / 'build.json').write_text(json.dumps({
                'flavour': 'windows', 'version': '1.56.2', 'frozen': True,
                'files': ['SaveGarage.exe', '_internal', 'build.json'],
            }), encoding='utf-8')
            layout = updater.detect(internal, '1.56.2', desktop=True, platform='windows', executable=exe, frozen=True)
            self.assertEqual(layout.mode, 'install')
            self.assertEqual(layout.flavour, 'windows')
            self.assertTrue(layout.build.get('frozen'))

    def test_stage_and_force_push_frozen_windows_release(self):
        seed = secrets.token_bytes(32)
        pub = ed25519.public_key(seed)
        v_cur, v_next = '1.56.2', '1.56.3'
        asset = updater.ASSETS['windows'].format(v=v_next)

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as z:
            z.writestr('SaveGarage/SaveGarage.exe', b'MZ-NEW')
            z.writestr('SaveGarage/_internal/app.py', b"VERSION = '1.56.3'\n")
            z.writestr('SaveGarage/build.json', json.dumps({
                'flavour': 'windows', 'version': v_next, 'frozen': True,
                'files': ['SaveGarage.exe', '_internal', 'build.json'],
            }))
        zip_bytes = buf.getvalue()
        digest = hashlib.sha256(zip_bytes).hexdigest()
        sums = ('%s  %s\n' % (digest, asset)).encode('ascii')
        sig = ed25519.sign(seed, sums)

        rel = {
            'tag_name': 'v' + v_next,
            'draft': False,
            'prerelease': False,
            'name': 'Hotfix ' + v_next + ' [FORCE]',
            'body': 'Critical update',
            'assets': [
                {'name': asset, 'size': len(zip_bytes), 'state': 'uploaded'},
                {'name': updater.SUMS, 'size': len(sums), 'state': 'uploaded'},
                {'name': updater.SIG, 'size': len(sig), 'state': 'uploaded'},
            ],
        }
        fetch = FakeSignedFetch(rel, {asset: zip_bytes, updater.SUMS: sums, updater.SIG: sig})

        with tempfile.TemporaryDirectory() as td:
            inst = Path(td) / 'SaveGarage'
            internal = inst / '_internal'
            internal.mkdir(parents=True)
            exe = inst / 'SaveGarage.exe'
            exe.write_bytes(b'MZ-OLD')
            (inst / 'build.json').write_text(json.dumps({
                'flavour': 'windows', 'version': v_cur, 'frozen': True,
                'files': ['SaveGarage.exe', '_internal', 'build.json'],
            }), encoding='utf-8')
            with mock.patch.dict(os.environ, {'LOCALAPPDATA': str(Path(td) / 'data')}):
                layout = updater.detect(internal, v_cur, desktop=True, platform='windows', executable=exe, frozen=True)
                self.assertEqual(layout.mode, 'install')
                forced = []
                # auto=False AND skipped=v_next: [FORCE] must override both, stage, and call on_force
                u = updater.Updater(v_cur, layout, auto=False, skip=v_next, fetch=fetch, key=pub,
                                    on_force=lambda v: forced.append(v))
                u.check(manual=False)
                pub_state = u.public()
                self.assertEqual(pub_state['status'], 'ready')
                self.assertEqual(pub_state['latest'], v_next)
                self.assertTrue(pub_state['force'])
                self.assertEqual(pub_state['action'], 'restart')
                self.assertEqual(forced, [v_next])
                self.assertTrue(u.ready())
                self.assertTrue((layout.data / 'update' / 'staged' / 'SaveGarage' / 'SaveGarage.exe').is_file())


if __name__ == '__main__':
    unittest.main()
