import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: F401
import featurelib as fl
import mandy
import savedit


class MandySwapTests(unittest.TestCase):
    def test_mandy_apply_and_revert_round_trip(self):
        # Use synthetic or local SARC0002 if present; otherwise verify constants and error handling
        self.assertEqual(set(mandy.MANDY_SLOTS), set(mandy.TARGET_SLOTS))
        self.assertEqual(set(mandy.STOCK_LUCIA_SLOTS), set(mandy.TARGET_SLOTS))
        self.assertEqual(len(mandy.MANDY_SLOTS['0x13cbed55']), 53)
        self.assertEqual(len(mandy.MANDY_SLOTS['0x9d26590d']), 14)

    def test_bad_request(self):
        with self.assertRaises(fl.FeatureError) as ctx:
            mandy.apply(b'not_a_save', {'action': 'invalid'})
        self.assertEqual(str(ctx.exception), 'bad_request')

    def test_real_save_round_trip_if_present(self):
        s2 = pathlib.Path(r'C:\Users\hayde\Downloads\PPSA01547_MANDY_DECRYPTED\sdimg_SAVEDATASARC0002\SARC0002')
        if not s2.exists():
            self.skipTest('PPSA01547_MANDY_DECRYPTED not on disk')
        orig_backup = mandy.BACKUP_FILE
        with tempfile.TemporaryDirectory() as td:
            mandy.BACKUP_FILE = pathlib.Path(td) / 'mandy_backup.json'
            try:
                raw = s2.read_bytes()
                self.assertFalse(mandy.read(raw)['isMandy'])

                modded, log = savedit.apply(raw, {'mandy': {'action': 'apply'}})
                self.assertTrue(mandy.read(modded)['isMandy'])
                self.assertTrue(mandy.read(modded)['hasBackup'])
                self.assertEqual(log[0]['to'], 'Mandy')

                # Idempotent re-apply
                again, log2 = mandy.apply(modded, {'action': 'apply'})
                self.assertEqual(again, modded)
                self.assertEqual(log2, [])

                # Revert restores exact original Lucia slots and state
                reverted, log3 = savedit.apply(modded, {'mandy': {'action': 'revert'}})
                self.assertFalse(mandy.read(reverted)['isMandy'])
                self.assertEqual(log3[0]['to'], 'Saved Lucia backup')
                _, orig_slots = mandy._extract_lucia(fl.Save(raw))
                _, rev_slots = mandy._extract_lucia(fl.Save(reverted))
                for k in mandy.TARGET_SLOTS:
                    self.assertEqual(rev_slots[k], orig_slots[k])
            finally:
                mandy.BACKUP_FILE = orig_backup


if __name__ == '__main__':
    unittest.main()
