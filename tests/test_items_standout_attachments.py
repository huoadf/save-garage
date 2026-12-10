"""Unit tests for forcing attachments, camos, and cross-gun parts onto Standout / Reward weapon kits."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: F401
import featurelib as fl
import guns
import itemcatalog
import items
import money as M
import savedit
from test_guns_keep_rewards import reward_save

MICRO = '241c85a2'
MICRO_PART = '1878be48'
KOZLOV_PART = '0e4e3ca1'
REWARD_KIT = '555e2464'


class ForceStandoutAttachmentsTests(unittest.TestCase):
    def setUp(self):
        self.b = reward_save()

    def test_force_part_onto_standout_kit_without_standard_kit(self):
        _, before_invs = guns._inventories(fl.Save(self.b).text(M.SEC_INV))
        before_ginfo = items._State(before_invs[0], 'lucia').guns[int(MICRO, 16)]
        self.assertIsNone(before_ginfo['base'])

        out, log = savedit.apply(self.b, {
            'items': {'add': [{'owner': 'lucia', 'item': MICRO_PART, 'gun': MICRO, 'kit': REWARD_KIT}]}
        })
        self.assertNotEqual(out, self.b)
        _, invs = guns._inventories(fl.Save(out).text(M.SEC_INV))
        st = items._State(invs[0], 'lucia')
        ginfo = st.guns[int(MICRO, 16)]
        std_kit = int(itemcatalog.GUNS[MICRO]['kit'], 16)
        self.assertNotIn(std_kit, ginfo['kits'])
        self.assertIn(int(MICRO_PART, 16), ginfo['kit_parts'][int(REWARD_KIT, 16)])

    def test_force_cross_gun_part_onto_standout_kit(self):
        with self.assertRaises(fl.FeatureError) as ctx:
            items.apply(self.b, {
                'add': [{'owner': 'lucia', 'item': KOZLOV_PART, 'gun': MICRO, 'kit': REWARD_KIT}]
            })
        self.assertEqual(ctx.exception.args[0], 'not_offered')

        out, _ = savedit.apply(self.b, {
            'items': {'add': [{'owner': 'lucia', 'item': KOZLOV_PART, 'gun': MICRO, 'kit': REWARD_KIT, 'force': True}]}
        })
        _, invs = guns._inventories(fl.Save(out).text(M.SEC_INV))
        st = items._State(invs[0], 'lucia')
        self.assertIn(int(KOZLOV_PART, 16), st.guns[int(MICRO, 16)]['kit_parts'][int(REWARD_KIT, 16)])

    def test_invalid_kit_target_rejected(self):
        with self.assertRaises(fl.FeatureError) as ctx:
            items._choice({'add': [{'owner': 'lucia', 'item': MICRO_PART, 'gun': MICRO, 'kit': MICRO_PART}]})
        self.assertEqual(ctx.exception.args[0], 'bad_request')

    def test_variant_kit_on_second_gun_row(self):
        import test_guns_copy_recipes as tgc
        std_kit = int(itemcatalog.GUNS[MICRO]['kit'], 16)
        w = int(MICRO, 16)
        ks = int(items.ITEMS[std_kit]['s'], 16)
        rkit = int(REWARD_KIT, 16)
        rslot = int(items.ITEMS[rkit]['s'], 16)
        lw = [
            (w, guns.OWNED_SLOT, 'container', 0, guns.INVENTORY_ID['lucia'], [(-1, std_kit, ks, 1, True)]),
            (w, guns.OWNED_SLOT, 'container', 0, guns.INVENTORY_ID['lucia'], [(-1, rkit, rslot, 1, False)]),
        ]
        two_row_save = tgc.make_save(lucia_w=lw)
        out, _ = savedit.apply(two_row_save, {
            'items': {'add': [{'owner': 'lucia', 'item': KOZLOV_PART, 'gun': MICRO, 'kit': REWARD_KIT, 'force': True}]}
        })
        _, invs = guns._inventories(fl.Save(out).text(M.SEC_INV))
        st = items._State(invs[0], 'lucia')
        self.assertIn(rkit, st.guns[w]['kits'])
        self.assertIn(int(KOZLOV_PART, 16), st.guns[w]['kit_parts'][rkit])


if __name__ == '__main__':
    unittest.main()
