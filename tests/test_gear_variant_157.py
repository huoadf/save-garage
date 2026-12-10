"""Customising a variant (unreleased): the parts, camos and finishes of the kit in use on a gun, when that kit is a variant
(a standout, reward or edition kit) and not the gun's standard kit. items.apply puts a part under a kit the gun holds
({'add': [{'owner', 'item', 'gun', 'kit'}]}), gungear takes one out of a variant or found kit (a kit keeps one part) and
fits it, and a pick without 'kit' still goes under the standard kit. On a synthetic save shaped like a game-written one:
Lucia's micro SMG with its standard kit and the Little Friend W-10 (a found kit) in use, with two parts of its own."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: F401  (puts engine/ on the path)
import featurelib as fl
import guns
import gungear
import items
import money as M
import savedit
from test_guns_copy_recipes import make_save
from test_guns_keep_rewards import with_awards
from test_guns_variants import all_weapons, rows_under

J = M.joaat
MICRO = 'weaponspec_smg_micro_default'
MICRO_ID = '%08x' % J(MICRO)
KS = 0xfe5d2084                                  # the micro SMG's kit slot
STD, LF = 0xd01bfe8c, 0x555e2464                 # the standard kit, the Little Friend W-10 (a variant)
# the standard kit's factory parts (itemcatalog.GUNS): frame, grip, mag, stock, barrel, trigger, bolt
FACTORY = [(0x06cacffe, 0x6ba562d4), (0x12706346, 0x6a73547b), (0x136b939b, 0x453e6ecd), (0x1878be48, 0xf3be9dab),
           (0x9b4bd939, 0xbdd96fbd), (0xcd059395, 0x867cce97), (0xf03f917d, 0x9bae6e9d)]
LF_FRAME, LF_MAG = (0x06cacffe, 0x6ba562d4), (0x136b939b, 0x453e6ecd)        # the variant's own two parts
MAG_EXT, MAG_SLOT = 0x3d6bdf66, 0x453e6ecd       # another magazine: same slot as the variant's mag
SIGHT, SIGHT_SLOT = 0x4c44117a, 0x6d9cd683       # a slot the variant has nothing in
SUPPRESSOR = 0xc892777a


def save(lf_in_use=True):
    tree = [(-1, STD, KS, 1, not lf_in_use)] + [(0, p, s, 1, True) for p, s in FACTORY]
    tree += [(-1, LF, KS, 1, lf_in_use), (len(tree), LF_FRAME[0], LF_FRAME[1], 1, True), (len(tree), LF_MAG[0], LF_MAG[1], 1, True)]
    lw = [(J(MICRO), guns.OWNED_SLOT, 'container', 0, guns.INVENTORY_ID['lucia'], tree)]
    return make_save(lucia_w=lw, comp_weapons=all_weapons())


def lf_rows(b):
    """[(item, slot, equipped)] under the Little Friend row of Lucia's micro SMG."""
    for item, slot, qty, eq, kids in rows_under(b, 'lucia', MICRO):
        if item == LF:
            return sorted((c[0], c[1], c[3]) for c in kids)
    raise AssertionError('no Little Friend row')


def std_rows(b):
    for item, slot, qty, eq, kids in rows_under(b, 'lucia', MICRO):
        if item == STD:
            return sorted((c[0], c[1], c[3]) for c in kids)
    raise AssertionError('no standard kit row')


def add(b, item, kit=None):
    e = {'owner': 'lucia', 'item': '%08x' % item, 'gun': MICRO_ID}
    if kit is not None:
        e['kit'] = '%08x' % kit
    return items.apply(b, {'add': [e]})


class AddUnderAVariant(unittest.TestCase):
    def setUp(self):
        self.b = save()

    def test_setup_is_a_game_shaped_gun(self):
        self.assertEqual(len(lf_rows(self.b)), 2)
        self.assertEqual(len(std_rows(self.b)), 7)
        _, _, _, states = gungear._states(self.b)
        self.assertEqual(gungear.read(self.b)['lucia'].get('problem'), None)

    def test_a_part_goes_under_the_variant_not_the_standard_kit(self):
        out, log = add(self.b, SIGHT, LF)
        self.assertIn((SIGHT, SIGHT_SLOT, True), lf_rows(out))           # a slot with nothing fitted: it is fitted
        self.assertEqual(std_rows(out), std_rows(self.b))                # the standard kit is as it was
        self.assertEqual(len(lf_rows(out)), 3)
        self.assertEqual(log[0]['added'], {'attachment': 1})

    def test_a_second_part_in_a_fitted_slot_is_owned_not_fitted(self):
        out, _ = add(self.b, MAG_EXT, LF)
        rows = lf_rows(out)
        self.assertIn((MAG_EXT, MAG_SLOT, False), rows)
        self.assertIn((LF_MAG[0], LF_MAG[1], True), rows)                # the part fitted stays fitted
        self.assertEqual(sum(1 for r in rows if r[1] == MAG_SLOT and r[2]), 1)

    def test_twice_changes_nothing(self):
        once, _ = add(self.b, SIGHT, LF)
        twice, log = add(once, SIGHT, LF)
        self.assertEqual(twice, once)

    def test_without_a_kit_it_still_goes_under_the_standard_kit(self):
        out, _ = add(self.b, SIGHT)
        self.assertIn((SIGHT, SIGHT_SLOT, True), std_rows(out))
        self.assertEqual(lf_rows(out), lf_rows(self.b))

    def test_naming_the_standard_kit_is_the_same_as_leaving_it_out(self):
        a, _ = add(self.b, SIGHT)
        b, _ = add(self.b, SIGHT, STD)
        self.assertEqual(std_rows(a), std_rows(b))

    def test_a_kit_the_gun_does_not_hold_is_refused(self):
        with self.assertRaises(fl.FeatureError) as c:
            add(self.b, SIGHT, 0x12345678)
        self.assertEqual(str(c.exception), 'not_offered')

    def test_a_kit_with_something_that_is_not_a_part_is_refused(self):
        with self.assertRaises(fl.FeatureError) as c:
            items.apply(self.b, {'add': [{'owner': 'lucia', 'item': '%08x' % LF, 'gun': MICRO_ID, 'kit': '%08x' % LF}]})
        self.assertEqual(str(c.exception), 'bad_request')

    def test_through_savedit_and_classify(self):
        choice = {'add': [{'owner': 'lucia', 'item': '%08x' % SIGHT, 'gun': MICRO_ID, 'kit': '%08x' % LF}]}
        entries, res = items.classify(self.b, choice)
        self.assertEqual(res, ['add'])
        self.assertEqual(entries[0][3], LF)
        out, _ = savedit.apply(self.b, {'items': choice})
        self.assertIn((SIGHT, SIGHT_SLOT, True), lf_rows(out))

    def test_read_says_what_each_kit_holds(self):
        c = next(x for x in items.read(self.b)['characters'] if x['key'] == 'lucia')
        g = c['guns'][MICRO_ID]
        self.assertEqual(g['kitsInUse'], ['%08x' % LF])
        self.assertEqual(sorted(g['kitParts']['%08x' % LF]), sorted('%08x' % x for x, _ in (LF_FRAME, LF_MAG)))


class RemoveFromAVariant(unittest.TestCase):
    def setUp(self):
        self.b = save()
        self.b, _ = add(self.b, MAG_EXT, LF)                              # three parts, two in the magazine slot
        self.b, _ = add(self.b, SIGHT, LF)

    def gun(self, b):
        return gungear.read(b)['lucia']['guns'][MICRO_ID]

    def test_a_variant_part_can_be_removed_and_a_found_kit_stays(self):
        kit = next(k for k in self.gun(self.b)['kits'] if k['item'] == '%08x' % LF)
        self.assertEqual({p['item']: p['remove'] for p in kit['parts']}['%08x' % MAG_EXT], None)
        self.assertEqual(kit['remove'], None if not kit['award'] else 'award')

    def test_removing_the_fitted_part_fits_the_one_left_in_the_slot(self):
        out, log = gungear.apply(self.b, {'remove': [{'owner': 'lucia', 'gun': MICRO_ID, 'kit': '%08x' % LF, 'item': '%08x' % LF_MAG[0]}]})
        rows = lf_rows(out)
        self.assertNotIn(LF_MAG[0], [r[0] for r in rows])
        self.assertIn((MAG_EXT, MAG_SLOT, True), rows)                   # the slot keeps one fitted row
        self.assertEqual(std_rows(out), std_rows(self.b))

    def test_fit_works_on_a_variant_part(self):
        out, _ = gungear.apply(self.b, {'use': [{'owner': 'lucia', 'gun': MICRO_ID, 'kit': '%08x' % LF, 'item': '%08x' % MAG_EXT}]})
        rows = lf_rows(out)
        self.assertIn((MAG_EXT, MAG_SLOT, True), rows)
        self.assertIn((LF_MAG[0], LF_MAG[1], False), rows)

    def test_a_kit_is_never_left_without_parts(self):
        every = [{'owner': 'lucia', 'gun': MICRO_ID, 'kit': '%08x' % LF, 'item': '%08x' % p} for p in (LF_FRAME[0], LF_MAG[0], MAG_EXT, SIGHT)]
        with self.assertRaises(fl.FeatureError) as c:
            gungear.apply(self.b, {'remove': every})
        self.assertEqual(str(c.exception), 'not_offered')
        out, _ = gungear.apply(self.b, {'remove': every[:3]})              # all but one: fine
        self.assertEqual([r[0] for r in lf_rows(out)], [SIGHT])

    def test_last_part_is_marked_in_read(self):
        out, _ = gungear.apply(self.b, {'remove': [{'owner': 'lucia', 'gun': MICRO_ID, 'kit': '%08x' % LF, 'item': '%08x' % p}
                                                     for p in (LF_FRAME[0], LF_MAG[0], MAG_EXT)]})
        kit = next(k for k in self.gun(out)['kits'] if k['item'] == '%08x' % LF)
        self.assertEqual([p['remove'] for p in kit['parts']], ['last_part'])

    def test_standard_kit_rules_are_as_before(self):
        std = next(k for k in self.gun(self.b)['kits'] if k['standard'])
        self.assertTrue(all(p['remove'] == 'factory' for p in std['parts']))
        with self.assertRaises(fl.FeatureError):
            gungear.apply(self.b, {'remove': [{'owner': 'lucia', 'gun': MICRO_ID, 'kit': '%08x' % STD, 'item': '%08x' % FACTORY[0][0]}]})

    def test_reset_leaves_a_found_kit_and_its_parts(self):
        import weaponawards
        found = with_awards(self.b, [weaponawards.AWARDS[LF][0]])          # the game recorded the Little Friend as found
        before = lf_rows(found)
        out, _ = gungear.apply(found, {'reset': [{'owner': 'lucia', 'gun': MICRO_ID}]})
        self.assertEqual(lf_rows(out), before)                             # its own parts, fitted as they were
        kit = next(k for k in self.gun(found)['kits'] if k['item'] == '%08x' % LF)
        self.assertTrue(kit['award'])
        self.assertEqual(kit['remove'], 'award')                           # the kit stays, its parts can still be changed
        self.assertEqual({p['item']: p['remove'] for p in kit['parts']}['%08x' % MAG_EXT], None)


class FitEquipAndForceSlots(unittest.TestCase):
    def setUp(self):
        self.b = save(lf_in_use=True)

    def test_fit_replaces_existing_fitted_part_in_one_edit(self):
        out, _ = items.apply(self.b, {'add': [{
            'owner': 'lucia', 'item': '%08x' % MAG_EXT, 'gun': MICRO_ID, 'kit': '%08x' % LF, 'fit': True
        }]})
        rows = lf_rows(out)
        self.assertIn((MAG_EXT, MAG_SLOT, True), rows)
        self.assertIn((LF_MAG[0], LF_MAG[1], False), rows)
        self.assertEqual(sum(1 for r in rows if r[1] == MAG_SLOT and r[2]), 1)

    def test_fit_on_already_owned_part_without_adding_rows(self):
        with_ext, _ = items.apply(self.b, {'add': [{
            'owner': 'lucia', 'item': '%08x' % MAG_EXT, 'gun': MICRO_ID, 'kit': '%08x' % LF
        }]})
        self.assertIn((MAG_EXT, MAG_SLOT, False), lf_rows(with_ext))
        fitted, _ = items.apply(with_ext, {'add': [{
            'owner': 'lucia', 'item': '%08x' % MAG_EXT, 'gun': MICRO_ID, 'kit': '%08x' % LF, 'fit': True
        }]})
        rows = lf_rows(fitted)
        self.assertIn((MAG_EXT, MAG_SLOT, True), rows)
        self.assertIn((LF_MAG[0], LF_MAG[1], False), rows)

    def test_equip_on_existing_and_new_variant_kit(self):
        off = save(lf_in_use=False)
        out, _ = items.apply(off, {'add': [{
            'owner': 'lucia', 'item': '%08x' % LF, 'gun': MICRO_ID, 'equip': True
        }]})
        kits = {r[0]: r[3] for r in rows_under(out, 'lucia', MICRO)}
        self.assertTrue(kits[LF])
        self.assertFalse(kits[STD])

    def test_force_cross_gun_part_remaps_to_target_gun_slot_and_fits(self):
        # Duke 556 magazine (0x2b2bf784, slot 0xdfc84584) forced onto Micro SMG: should remap to Micro SMG's MAG_SLOT (0x453e6ecd) and replace LF_MAG
        duke_mag = 0x2b2bf784
        out, _ = items.apply(self.b, {'add': [{
            'owner': 'lucia', 'item': '%08x' % duke_mag, 'gun': MICRO_ID, 'kit': '%08x' % LF, 'force': True, 'fit': True
        }]})
        rows = lf_rows(out)
        self.assertIn((duke_mag, MAG_SLOT, True), rows)
        self.assertIn((LF_MAG[0], LF_MAG[1], False), rows)
        self.assertEqual(sum(1 for r in rows if r[1] == MAG_SLOT and r[2]), 1)

    def test_savedit_check_kept_allows_fit_and_equip(self):
        out, _ = savedit.apply(self.b, {'items': {'add': [{
            'owner': 'lucia', 'item': '%08x' % MAG_EXT, 'gun': MICRO_ID, 'kit': '%08x' % LF, 'fit': True
        }]}})
        self.assertIn((MAG_EXT, MAG_SLOT, True), lf_rows(out))


if __name__ == '__main__':
    unittest.main()
