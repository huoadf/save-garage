from pathlib import Path
import json
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))
import standout  # noqa: E402


class GtaBaseStandoutImages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = (ROOT / 'ui' / 'gtabase-standout-images.js').read_text(encoding='utf-8')
        match = re.search(r'window\.GA_GTABASE_IMAGES\s*=\s*Object\.freeze\((\{.*\})\);', source, re.S)
        if not match:
            raise AssertionError('The GTA Base image manifest is missing or invalid')
        cls.images = json.loads(match.group(1))
        cls.keys = {f'{model:08x}:{preset:08x}' for (model, preset), _ in standout.offered()}

    def test_every_url_is_an_exact_catalogue_card_image(self):
        self.assertEqual(len(self.images), 250)
        self.assertTrue(set(self.images) <= self.keys)
        for key, url in self.images.items():
            with self.subTest(key=key):
                self.assertRegex(key, r'^[0-9a-f]{8}:[0-9a-f]{8}$')
                self.assertRegex(url, r'^https://www\.gtabase\.com/images/gta-6/vehicles/standouts/resized/.+_320x180\.jpg$')

    def test_requested_variants_use_their_catalogue_card_urls(self):
        self.assertEqual(self.images['3e3d1f59:9f91b4b6'],
                         'https://www.gtabase.com/images/gta-6/vehicles/standouts/resized/andrew-nodes-thrax_320x180.jpg')
        self.assertEqual(self.images['2d6d913b:ee805833'],
                         'https://www.gtabase.com/images/gta-6/vehicles/standouts/resized/burnished-alvino_320x180.jpg')

    def test_unmatched_quad_keeps_its_existing_preview(self):
        self.assertNotIn('e5ba6858:11e6bd0f', self.images)

    def test_renderer_keeps_delegated_fallback_and_preview_actions(self):
        source = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')
        self.assertIn('data-gtabase-image', source)
        self.assertIn('data-fallback-src', source)
        self.assertIn("document.addEventListener('error'", source)
        self.assertIn("data-act=\"art-preview\"", source)
        self.assertIn('gaM3d(m)', source)


if __name__ == '__main__':
    unittest.main()
