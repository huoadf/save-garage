# Save Garage - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Turn Lucia into Mandy (or revert back to Lucia) by swapping Lucia's 4 active PlayerAppearance look slots
(0x13cbed55, 0x2750d0b2, 0x3db5f65a, 0x9d26590d in section 0x9653b39d) and her 0x20c37cf5 state.

Derived by diffing SARC0002 -> SARC0012 and SARC0003 -> SARC0005 (PS5 retail-confirmed by user).
When applying Mandy, the save's original 4 Lucia slots and 0x20c37cf5 values are backed up locally to
data/mandy_backup.json so Revert restores the exact pre-Mandy Lucia look (or falls back to stock Lucia).
"""
import hashlib
import json
from pathlib import Path

import featurelib as fl

FEATURE = 'mandy'
SEC_APP = 0x9653b39d
SEC_STATE = 0x20c37cf5
LUCIA_KEY = '0xd058819f'
LUCIA_ID = -799506017
TARGET_SLOTS = ('0x13cbed55', '0x2750d0b2', '0x3db5f65a', '0x9d26590d')
MANDY_MARKER_KITS = {'0x776b20b8', '0xdd500b66', '0x1da907af'}
BACKUP_FILE = Path(__file__).resolve().parent.parent / 'data' / 'mandy_backup.json'

MANDY_SLOTS = {'0x13cbed55': [['0x9df06b83', '0x44e21c90'], ['0xc4a50ff5', '0x44e21c90'], ['0x1058a252', '0x44e21c90'], ['0x49400ca6', '0x44e21c90'], ['0x446b58a5', '0x44e21c90'], ['0x70dae552', '0x44e21c90'], ['0x57a44e85', '0x44e21c90'], ['0x6b138f66', '0x44e21c90'], ['0x568c336a', '0x44e21c90'], ['0x311dcee0', '0x44e21c90'], ['0x20b0fcc8', '0x44e21c90'], ['0x117d2b10', '0x44e21c90'], ['0x09ee558b', '0x44e21c90'], ['0x3556a951', '0x44e21c90'], ['0xc59b1098', '0x44e21c90'], ['0x776b20b8', '0x44e21c90'], ['0x4f23a9d1', '0x44e21c90'], ['0xdd500b66', '0x44e21c90'], ['0x1da907af', '0x44e21c90'], ['0xda41b1ae', '0x44e21c90'], ['0x9342c964', '0x44e21c90'], ['0x806b7d17', '0x44e21c90'], ['0x2d338191', '0x44e21c90'], ['0x8ee41e40', '0x44e21c90'], ['0x4f8b73eb', '0x44e21c90'], ['0xd7ecebfc', '0x44e21c90'], ['0x58ed26d1', '0x44e21c90'], ['0xadb206b7', '0x44e21c90'], ['0x9a20772d', '0x44e21c90'], ['0x7733f39e', '0x44e21c90'], ['0xbdee046e', '0x44e21c90'], ['0xa28df068', '0x44e21c90'], ['0x14e0819e', '0x44e21c90'], ['0xe50b1137', '0x44e21c90'], ['0xe2cf81e3', '0x44e21c90'], ['0x78dbdd55', '0x44e21c90'], ['0x1959e557', '0x44e21c90'], ['0xa58d2940', '0x44e21c90'], ['0xe98904df', '0x44e21c90'], ['0x75d96b01', '0x44e21c90'], ['0xca9a0cef', '0x44e21c90'], ['0xba26c63b', '0x44e21c90'], ['0xe180d739', '0x44e21c90'], ['0x03ff7512', '0x44e21c90'], ['0x53f9a174', '0x44e21c90'], ['0x72c83830', '0x44e21c90'], ['0xf11308d5', '0x44e21c90'], ['0x18661102', '0x44e21c90'], ['0x9ace2691', '0x44e21c90'], ['0xcb5ba5db', '0x44e21c90'], ['0x4c8626cc', '0x44e21c90'], ['0x0f041bfd', '0x44e21c90'], ['0x8824ce5a', '0x44e21c90']], '0x2750d0b2': [['0x9df06b83', '0x44e21c90'], ['0xc4a50ff5', '0x44e21c90'], ['0x1058a252', '0x44e21c90'], ['0x49400ca6', '0x44e21c90'], ['0x446b58a5', '0x44e21c90'], ['0x70dae552', '0x44e21c90'], ['0x57a44e85', '0x44e21c90'], ['0x6b138f66', '0x44e21c90'], ['0x568c336a', '0x44e21c90'], ['0x311dcee0', '0x44e21c90'], ['0x20b0fcc8', '0x44e21c90'], ['0x117d2b10', '0x44e21c90'], ['0x09ee558b', '0x44e21c90'], ['0x3556a951', '0x44e21c90'], ['0xc59b1098', '0x44e21c90'], ['0x776b20b8', '0x44e21c90'], ['0x4f23a9d1', '0x44e21c90'], ['0xdd500b66', '0x44e21c90'], ['0x1da907af', '0x44e21c90'], ['0xda41b1ae', '0x44e21c90'], ['0x9342c964', '0x44e21c90'], ['0x806b7d17', '0x44e21c90'], ['0x2d338191', '0x44e21c90'], ['0x8ee41e40', '0x44e21c90'], ['0x4f8b73eb', '0x44e21c90'], ['0xd7ecebfc', '0x44e21c90'], ['0x58ed26d1', '0x44e21c90'], ['0xadb206b7', '0x44e21c90'], ['0x9a20772d', '0x44e21c90'], ['0x7733f39e', '0x44e21c90'], ['0xbdee046e', '0x44e21c90'], ['0xa28df068', '0x44e21c90'], ['0x14e0819e', '0x44e21c90'], ['0xe50b1137', '0x44e21c90'], ['0xe2cf81e3', '0x44e21c90'], ['0x78dbdd55', '0x44e21c90'], ['0x1959e557', '0x44e21c90'], ['0xa58d2940', '0x44e21c90'], ['0xe98904df', '0x44e21c90'], ['0x75d96b01', '0x44e21c90'], ['0xca9a0cef', '0x44e21c90'], ['0xba26c63b', '0x44e21c90'], ['0xe180d739', '0x44e21c90'], ['0x03ff7512', '0x44e21c90'], ['0x53f9a174', '0x44e21c90'], ['0x72c83830', '0x44e21c90'], ['0xf11308d5', '0x44e21c90'], ['0x18661102', '0x44e21c90']], '0x3db5f65a': [['0x9df06b83', '0x44e21c90'], ['0xc4a50ff5', '0x44e21c90'], ['0x1058a252', '0x44e21c90'], ['0x49400ca6', '0x44e21c90'], ['0x446b58a5', '0x44e21c90'], ['0x70dae552', '0x44e21c90'], ['0x57a44e85', '0x44e21c90'], ['0x6b138f66', '0x44e21c90'], ['0x568c336a', '0x44e21c90'], ['0x311dcee0', '0x44e21c90'], ['0x20b0fcc8', '0x44e21c90'], ['0x117d2b10', '0x44e21c90'], ['0x09ee558b', '0x44e21c90'], ['0x3556a951', '0x44e21c90'], ['0xc59b1098', '0x44e21c90'], ['0x776b20b8', '0x44e21c90'], ['0x4f23a9d1', '0x44e21c90'], ['0xdd500b66', '0x44e21c90'], ['0x1da907af', '0x44e21c90'], ['0xda41b1ae', '0x44e21c90'], ['0x9342c964', '0x44e21c90'], ['0x806b7d17', '0x44e21c90'], ['0x2d338191', '0x44e21c90'], ['0x8ee41e40', '0x44e21c90'], ['0x4f8b73eb', '0x44e21c90'], ['0xd7ecebfc', '0x44e21c90'], ['0x58ed26d1', '0x44e21c90'], ['0xadb206b7', '0x44e21c90'], ['0x9a20772d', '0x44e21c90'], ['0x7733f39e', '0x44e21c90'], ['0xbdee046e', '0x44e21c90'], ['0xa28df068', '0x44e21c90'], ['0x14e0819e', '0x44e21c90'], ['0xe50b1137', '0x44e21c90'], ['0xe2cf81e3', '0x44e21c90'], ['0x78dbdd55', '0x44e21c90'], ['0x1959e557', '0x44e21c90'], ['0xa58d2940', '0x44e21c90'], ['0xe98904df', '0x44e21c90'], ['0x75d96b01', '0x44e21c90'], ['0xca9a0cef', '0x44e21c90'], ['0xba26c63b', '0x44e21c90'], ['0xe180d739', '0x44e21c90'], ['0x03ff7512', '0x44e21c90'], ['0x53f9a174', '0x44e21c90'], ['0x72c83830', '0x44e21c90'], ['0xf11308d5', '0x44e21c90'], ['0x18661102', '0x44e21c90']], '0x9d26590d': [['0x9ace2691', '0x44e21c90'], ['0xcb5ba5db', '0x44e21c90'], ['0x4c8626cc', '0x44e21c90'], ['0x0f041bfd', '0x44e21c90'], ['0x8824ce5a', '0x44e21c90'], ['0xda41b1ae', '0x44e21c90'], ['0x9342c964', '0x44e21c90'], ['0x806b7d17', '0x44e21c90'], ['0x2d338191', '0x44e21c90'], ['0x8ee41e40', '0x44e21c90'], ['0x4f8b73eb', '0x44e21c90'], ['0xec487e52', '0x44e21c90'], ['0xd7ecebfc', '0x44e21c90'], ['0x58ed26d1', '0x44e21c90']]}

STOCK_LUCIA_SLOTS = {'0x13cbed55': [['0xadb206b7', '0x44e21c90'], ['0x9b098d4e', '0x44e21c90'], ['0x144e6ee3', '0x44e21c90'], ['0x9a20772d', '0x44e21c90'], ['0x343c3d48', '0x44e21c90'], ['0x07d27af3', '0x44e21c90'], ['0x492eee75', '0x44e21c90'], ['0x9df06b83', '0x44e21c90'], ['0xc4a50ff5', '0x44e21c90'], ['0x1058a252', '0x44e21c90'], ['0x5ba5864b', '0x44e21c90'], ['0x49400ca6', '0x44e21c90'], ['0x446b58a5', '0x44e21c90'], ['0x70dae552', '0x44e21c90'], ['0x57a44e85', '0x44e21c90'], ['0x6b138f66', '0x44e21c90'], ['0x568c336a', '0x44e21c90'], ['0x311dcee0', '0x44e21c90'], ['0x20b0fcc8', '0x44e21c90'], ['0x117d2b10', '0x44e21c90'], ['0x09ee558b', '0x44e21c90'], ['0x3556a951', '0x44e21c90'], ['0xc59b1098', '0x44e21c90'], ['0x6fce18c7', '0x44e21c90'], ['0x2d1479a3', '0x44e21c90'], ['0x61ee1141', '0x44e21c90'], ['0xd50d44ff', '0x44e21c90'], ['0x2e50b2e8', '0x44e21c90'], ['0x776b20b8', '0x44e21c90'], ['0x5305781b', '0x44e21c90'], ['0x72c83830', '0x44e21c90'], ['0x4f23a9d1', '0x44e21c90'], ['0xdae69af9', '0x44e21c90'], ['0x00eb36e5', '0x9ed83011'], ['0x94d10f9b', '0x1e2f0834'], ['0xfcd26d04', '0x44e21c90']], '0x2750d0b2': [['0x07d27af3', '0x44e21c90'], ['0x09ee558b', '0x44e21c90'], ['0x1058a252', '0x44e21c90'], ['0x117d2b10', '0x44e21c90'], ['0x144e6ee3', '0x44e21c90'], ['0x20b0fcc8', '0x44e21c90'], ['0x343c3d48', '0x44e21c90'], ['0x3556a951', '0x44e21c90'], ['0x446b58a5', '0x44e21c90'], ['0x492eee75', '0x44e21c90'], ['0x49400ca6', '0x44e21c90'], ['0x5ba5864b', '0x44e21c90'], ['0x9a20772d', '0x44e21c90'], ['0x9b098d4e', '0x44e21c90'], ['0x9df06b83', '0x44e21c90'], ['0xadb206b7', '0x44e21c90'], ['0xc4a50ff5', '0x44e21c90'], ['0xc59b1098', '0x44e21c90'], ['0x70dae552', '0x44e21c90'], ['0x57a44e85', '0x44e21c90'], ['0x6b138f66', '0x44e21c90'], ['0x568c336a', '0x44e21c90'], ['0x311dcee0', '0x44e21c90'], ['0x6fce18c7', '0x44e21c90'], ['0x2d1479a3', '0x44e21c90'], ['0x595dfcfc', '0x44e21c90'], ['0xfcefeebf', '0x44e21c90'], ['0x3a818339', '0x44e21c90'], ['0xc84d8134', '0x44e21c90'], ['0x86488775', '0x44e21c90'], ['0xa49ecd22', '0x44e21c90'], ['0xabf688fb', '0x44e21c90'], ['0xbbf59fd3', '0x44e21c90'], ['0x5f9a46c5', '0x44e21c90'], ['0x2001a770', '0x44e21c90'], ['0x012eb1e9', '0x44e21c90'], ['0x64db3894', '0x44e21c90'], ['0x906a3109', '0x44e21c90'], ['0xf710e223', '0x44e21c90'], ['0xf7eb8cb6', '0x44e21c90'], ['0xd9a99157', '0x44e21c90'], ['0x3f900803', '0x44e21c90'], ['0x85f70ac1', '0x44e21c90'], ['0x1b4dbfc8', '0x44e21c90'], ['0xc74bd792', '0x44e21c90'], ['0x21bbb052', '0xfc104078'], ['0xa211f099', '0x44e21c90'], ['0x18c412d7', '0x44e21c90']], '0x3db5f65a': [['0x07d27af3', '0x44e21c90'], ['0x09ee558b', '0x44e21c90'], ['0x1058a252', '0x44e21c90'], ['0x117d2b10', '0x44e21c90'], ['0x144e6ee3', '0x44e21c90'], ['0x20b0fcc8', '0x44e21c90'], ['0x343c3d48', '0x44e21c90'], ['0x3556a951', '0x44e21c90'], ['0x446b58a5', '0x44e21c90'], ['0x492eee75', '0x44e21c90'], ['0x49400ca6', '0x44e21c90'], ['0x5ba5864b', '0x44e21c90'], ['0x9a20772d', '0x44e21c90'], ['0x9b098d4e', '0x44e21c90'], ['0x9df06b83', '0x44e21c90'], ['0xadb206b7', '0x44e21c90'], ['0xc4a50ff5', '0x44e21c90'], ['0xc59b1098', '0x44e21c90'], ['0x70dae552', '0x44e21c90'], ['0x57a44e85', '0x44e21c90'], ['0x6b138f66', '0x44e21c90'], ['0x568c336a', '0x44e21c90'], ['0x311dcee0', '0x44e21c90'], ['0x6fce18c7', '0x44e21c90'], ['0x2d1479a3', '0x44e21c90'], ['0x595dfcfc', '0x44e21c90'], ['0xfcefeebf', '0x44e21c90'], ['0x3a818339', '0x44e21c90'], ['0xc84d8134', '0x44e21c90'], ['0x86488775', '0x44e21c90'], ['0xa49ecd22', '0x44e21c90'], ['0xabf688fb', '0x44e21c90'], ['0xbbf59fd3', '0x44e21c90'], ['0x5f9a46c5', '0x44e21c90'], ['0x2001a770', '0x44e21c90'], ['0x012eb1e9', '0x44e21c90'], ['0x64db3894', '0x44e21c90'], ['0x906a3109', '0x44e21c90'], ['0xf710e223', '0x44e21c90'], ['0xf7eb8cb6', '0x44e21c90'], ['0xd9a99157', '0x44e21c90'], ['0x3f900803', '0x44e21c90'], ['0x85f70ac1', '0x44e21c90'], ['0x1b4dbfc8', '0x44e21c90'], ['0x2e50b2e8', '0x44e21c90'], ['0x776b20b8', '0x44e21c90'], ['0x5305781b', '0x44e21c90'], ['0x72c83830', '0x44e21c90']], '0x9d26590d': [['0x41102f7b', '0x44e21c90'], ['0xe5c0485b', '0x44e21c90'], ['0x12c00045', '0x44e21c90'], ['0xa15c2189', '0x44e21c90'], ['0x9c42da8a', '0x44e21c90'], ['0x4f4a1246', '0x44e21c90'], ['0xd9bfe381', '0x44e21c90'], ['0x2d366a6f', '0x44e21c90'], ['0x068c4c99', '0x44e21c90'], ['0x33b535e4', '0x44e21c90'], ['0x9305fdd5', '0x44e21c90']]}


def _sec_text(s, h):
    for i, e in enumerate(s.ents):
        eh = e[0] if isinstance(e, (tuple, list)) else e.get('hash')
        if eh == h:
            return s.secs[i]
    raise fl.FeatureError('mandy_layout')


def _load_backups():
    try:
        if BACKUP_FILE.exists():
            d = json.loads(BACKUP_FILE.read_text(encoding='utf-8'))
            return d if isinstance(d, dict) else {}
    except Exception:
        pass
    return {}


def _save_backup(key, payload):
    try:
        BACKUP_FILE.parent.mkdir(parents=True, exist_ok=True)
        d = _load_backups()
        d[key] = payload
        if len(d) > 32:
            for k in list(d.keys())[:-32]:
                d.pop(k, None)
        BACKUP_FILE.write_text(json.dumps(d), encoding='utf-8')
    except Exception:
        pass


def _extract_lucia(s):
    app = json.loads(_sec_text(s, SEC_APP))
    entries = app.get('$0x7a47cb05', {}).get('$0x9653b39d', {}).get('$0x32fe6867')
    if not isinstance(entries, list):
        raise fl.FeatureError('mandy_layout')
    lucia = next((x for x in entries if isinstance(x, dict) and x.get('$key') == LUCIA_KEY), None)
    if lucia is None or not isinstance(lucia.get('$0x05d6ce7c'), list):
        raise fl.FeatureError('mandy_layout')
    by_slot = {sl.get('$key'): sl for sl in lucia['$0x05d6ce7c'] if isinstance(sl, dict)}
    if any(k not in by_slot for k in TARGET_SLOTS):
        raise fl.FeatureError('mandy_layout')
    return app, by_slot


def _is_mandy(by_slot):
    kits = {it.get('$0x65121749', {}).get('$data') for it in by_slot['0x2750d0b2'].get('$0xfb5bb20d', []) if isinstance(it, dict)}
    return len(kits & MANDY_MARKER_KITS) >= 2


def _make_record(slot_key, pairs):
    return {
        '$key': slot_key,
        '$0xfb5bb20d': [{'$0x65121749': {'$data': g}, '$0x3eaddcd7': {'$data': st}} for g, st in pairs],
        '$0x890aca98': 0,
        '$0xce95106e': {'$data': '0x00000000'},
        '$0xd690d968': 0,
    }


def _extract_state(s):
    try:
        st = json.loads(_sec_text(s, SEC_STATE))
        rows = st.get('$0x24d043f2', {}).get('$0x20c37cf5', {}).get('$0x45a134ec', {}).get('$0xb77ca06f')
        if isinstance(rows, list):
            row = next((r for r in rows if isinstance(r, dict) and r.get('$0x6930c493') == LUCIA_ID and r.get('$0x5cceffc2') == 1), None)
            return st, row
    except Exception:
        pass
    return None, None


def read(b):
    try:
        s = fl.Save(b)
        _, by_slot = _extract_lucia(s)
        is_mandy = _is_mandy(by_slot)
        backups = _load_backups()
        sig = hashlib.sha256(json.dumps([by_slot[k] for k in TARGET_SLOTS], sort_keys=True).encode('utf-8')).hexdigest()[:16]
        has_backup = sig in backups or 'latest' in backups
        return {'isMandy': is_mandy, 'hasBackup': has_backup, 'sig': sig, 'problem': None}
    except fl.FeatureError as e:
        return {'isMandy': False, 'hasBackup': False, 'problem': str(e)}
    except Exception:
        return {'isMandy': False, 'hasBackup': False, 'problem': 'mandy_layout'}


def apply(b, choice):
    if not isinstance(choice, dict) or set(choice) - {'action'} or choice.get('action') not in ('apply', 'revert'):
        raise fl.FeatureError('bad_request')
    action = choice['action']
    s = fl.Save(b)
    app, by_slot = _extract_lucia(s)
    st_json, st_row = _extract_state(s)
    currently_mandy = _is_mandy(by_slot)

    if action == 'apply':
        if currently_mandy:
            return b, []
        orig_records = {k: by_slot[k] for k in TARGET_SLOTS}
        orig_state = None
        if st_row is not None:
            orig_state = {
                '29162931': st_row.get('$0x29162931', {}).get('$data', '0x00000000'),
                '3b715a02': st_row.get('$0x3b715a02', {}).get('$data', '0x44e21c90'),
            }
        mandy_records = {k: _make_record(k, MANDY_SLOTS[k]) for k in TARGET_SLOTS}
        mandy_sig = hashlib.sha256(json.dumps([mandy_records[k] for k in TARGET_SLOTS], sort_keys=True).encode('utf-8')).hexdigest()[:16]
        backup_payload = {'records': orig_records, 'state': orig_state}
        _save_backup(mandy_sig, backup_payload)
        _save_backup('latest', backup_payload)

        lucia = next(x for x in app['$0x7a47cb05']['$0x9653b39d']['$0x32fe6867'] if x.get('$key') == LUCIA_KEY)
        lucia['$0x05d6ce7c'] = [mandy_records.get(sl.get('$key'), sl) for sl in lucia['$0x05d6ce7c']]
        s.set_text(SEC_APP, json.dumps(app, separators=(',', ':')).encode('utf-8'))
        if st_row is not None:
            st_row['$0x29162931'] = {'$data': '0x00000000'}
            st_row['$0x3b715a02'] = {'$data': '0x1e2f0834'}
            s.set_text(SEC_STATE, json.dumps(st_json, separators=(',', ':')).encode('utf-8'))
        out = s.build()
        return out, [{'what': 'mandy', 'label': 'Lucia -> Mandy', 'from': 'Lucia', 'to': 'Mandy', 'bytes': len(out) - len(b)}]

    # action == 'revert'
    if not currently_mandy:
        return b, []
    cur_sig = hashlib.sha256(json.dumps([by_slot[k] for k in TARGET_SLOTS], sort_keys=True).encode('utf-8')).hexdigest()[:16]
    backups = _load_backups()
    bk = backups.get(cur_sig) or backups.get('latest')
    if bk and isinstance(bk.get('records'), dict) and all(k in bk['records'] for k in TARGET_SLOTS):
        restore_records = bk['records']
        restore_state = bk.get('state') or {'29162931': '0x00000000', '3b715a02': '0x44e21c90'}
        src_label = 'Saved Lucia backup'
    else:
        restore_records = {k: _make_record(k, STOCK_LUCIA_SLOTS[k]) for k in TARGET_SLOTS}
        restore_state = {'29162931': '0x00000000', '3b715a02': '0x44e21c90'}
        src_label = 'Stock Lucia'

    lucia = next(x for x in app['$0x7a47cb05']['$0x9653b39d']['$0x32fe6867'] if x.get('$key') == LUCIA_KEY)
    lucia['$0x05d6ce7c'] = [restore_records.get(sl.get('$key'), sl) for sl in lucia['$0x05d6ce7c']]
    s.set_text(SEC_APP, json.dumps(app, separators=(',', ':')).encode('utf-8'))
    if st_row is not None:
        st_row['$0x29162931'] = {'$data': restore_state.get('29162931', '0x00000000')}
        st_row['$0x3b715a02'] = {'$data': restore_state.get('3b715a02', '0x44e21c90')}
        s.set_text(SEC_STATE, json.dumps(st_json, separators=(',', ':')).encode('utf-8'))
    out = s.build()
    return out, [{'what': 'mandy', 'label': 'Revert Mandy -> Lucia', 'from': 'Mandy', 'to': src_label, 'bytes': len(out) - len(b)}]
