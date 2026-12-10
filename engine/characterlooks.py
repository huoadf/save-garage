"""Reversible saved-look presets captured from the user's Sexyy Red and Vicki saves."""
import hashlib
import json
from pathlib import Path

import featurelib as fl
import mandy

FEATURE = 'characterLooks'
PRESET_FILE = Path(__file__).resolve().parent / 'character_looks.json'
BACKUP_FILE = Path(__file__).resolve().parent.parent / 'data' / 'character_looks_backup.json'
PRESETS = json.loads(PRESET_FILE.read_text(encoding='utf-8')).get('presets', {})


def _signature(records):
    payload = json.dumps([records[k] for k in mandy.TARGET_SLOTS], sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(payload.encode('utf-8')).hexdigest()[:16]


PRESET_SIGNATURES = {key: _signature(preset['records']) for key, preset in PRESETS.items()}


def _load_backups():
    try:
        data = json.loads(BACKUP_FILE.read_text(encoding='utf-8')) if BACKUP_FILE.exists() else {}
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_backup(key, payload):
    try:
        BACKUP_FILE.parent.mkdir(parents=True, exist_ok=True)
        backups = _load_backups()
        backups[key] = payload
        backups['latest'] = payload
        if len(backups) > 34:
            for old in list(backups)[:-34]:
                backups.pop(old, None)
        BACKUP_FILE.write_text(json.dumps(backups, separators=(',', ':')), encoding='utf-8')
        return True
    except Exception:
        return False


def _state_snapshot(row):
    if row is None:
        return None
    return {
        '29162931': row.get('$0x29162931', {}).get('$data', '0x00000000'),
        '3b715a02': row.get('$0x3b715a02', {}).get('$data', '0x44e21c90'),
    }


def read(raw):
    try:
        save = fl.Save(raw)
        _, slots = mandy._extract_lucia(save)
        signature = _signature(slots)
        active = next((key for key, sig in PRESET_SIGNATURES.items() if sig == signature), None)
        return {
            'activePreset': active,
            'activeLabel': PRESETS[active]['label'] if active else None,
            'hasBackup': signature in _load_backups(),
            'presets': [{'key': key, 'label': preset['label']} for key, preset in PRESETS.items()],
            'problem': None,
        }
    except fl.FeatureError as err:
        return {'activePreset': None, 'activeLabel': None, 'hasBackup': False, 'presets': [], 'problem': str(err)}
    except Exception:
        return {'activePreset': None, 'activeLabel': None, 'hasBackup': False, 'presets': [], 'problem': 'character_looks_layout'}


def apply(raw, choice):
    if (not isinstance(choice, dict) or set(choice) - {'action', 'preset'}
            or choice.get('action') not in ('apply', 'revert')
            or (choice.get('action') == 'apply' and choice.get('preset') not in PRESETS)
            or (choice.get('action') == 'revert' and choice.get('preset') is not None)):
        raise fl.FeatureError('bad_request')
    action = choice['action']
    save = fl.Save(raw)
    app, slots = mandy._extract_lucia(save)
    state_json, state_row = mandy._extract_state(save)
    current = {key: slots[key] for key in mandy.TARGET_SLOTS}
    current_sig = _signature(current)
    backups = _load_backups()

    if action == 'apply':
        key = choice['preset']
        preset = PRESETS[key]
        target_sig = PRESET_SIGNATURES[key]
        if current_sig == target_sig:
            return raw, []
        backup = backups.get(current_sig)
        if not (isinstance(backup, dict) and isinstance(backup.get('records'), dict)
                and all(slot in backup['records'] for slot in mandy.TARGET_SLOTS)):
            backup = {'records': current, 'state': _state_snapshot(state_row)}
        if not _save_backup(target_sig, backup):
            raise fl.FeatureError('character_looks_backup_failed')
        lucia = next(entry for entry in app['$0x7a47cb05']['$0x9653b39d']['$0x32fe6867'] if entry.get('$key') == mandy.LUCIA_KEY)
        lucia['$0x05d6ce7c'] = [preset['records'].get(row.get('$key'), row) for row in lucia['$0x05d6ce7c']]
        save.set_text(mandy.SEC_APP, json.dumps(app, separators=(',', ':')).encode('utf-8'))
        if state_row is not None:
            state_row['$0x29162931'] = {'$data': preset['state']['29162931']}
            state_row['$0x3b715a02'] = {'$data': preset['state']['3b715a02']}
            save.set_text(mandy.SEC_STATE, json.dumps(state_json, separators=(',', ':')).encode('utf-8'))
        output = save.build()
        return output, [{'what': FEATURE, 'label': f"Play as {preset['label']}", 'from': 'Lucia', 'to': preset['label'], 'bytes': len(output) - len(raw)}]

    if current_sig not in PRESET_SIGNATURES.values():
        return raw, []
    backup = backups.get(current_sig)
    if not (isinstance(backup, dict) and isinstance(backup.get('records'), dict)
            and all(slot in backup['records'] for slot in mandy.TARGET_SLOTS)):
        raise fl.FeatureError('character_looks_no_backup')
    restore = backup['records']
    lucia = next(entry for entry in app['$0x7a47cb05']['$0x9653b39d']['$0x32fe6867'] if entry.get('$key') == mandy.LUCIA_KEY)
    lucia['$0x05d6ce7c'] = [restore.get(row.get('$key'), row) for row in lucia['$0x05d6ce7c']]
    save.set_text(mandy.SEC_APP, json.dumps(app, separators=(',', ':')).encode('utf-8'))
    restore_state = backup.get('state')
    if state_row is not None and isinstance(restore_state, dict):
        state_row['$0x29162931'] = {'$data': restore_state.get('29162931', '0x00000000')}
        state_row['$0x3b715a02'] = {'$data': restore_state.get('3b715a02', '0x44e21c90')}
        save.set_text(mandy.SEC_STATE, json.dumps(state_json, separators=(',', ':')).encode('utf-8'))
    output = save.build()
    return output, [{'what': FEATURE, 'label': 'Revert character look', 'from': PRESETS[next(k for k, sig in PRESET_SIGNATURES.items() if sig == current_sig)]['label'], 'to': 'Saved look', 'bytes': len(output) - len(raw)}]
