# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Car Transfer: inspect any decrypted save (or exported .json car) and transfer a single car
with all its parts, paint, tints, rims, tyres, upgrades, and mod-shop rows into another save's garage.
Nothing else from the source save (no money, stats, story progress, or trunk contents) is copied."""

import json
import struct

import featurelib as fl
import garage
import garagepolicevariants as gpv
import standout
import xboxsave

FORMAT = 'save-garage-car'
VERSION = 1
M32 = garage.M32


def _hash32(x):
    return type(x) is int and 0 < x < M32


def _hex32(s):
    if not isinstance(s, str):
        raise fl.FeatureError('bad_request')
    t = s.strip().lower().removeprefix('0x')
    if len(t) != 8:
        raise fl.FeatureError('bad_request')
    try:
        return int(t, 16) & M32
    except ValueError as e:
        raise fl.FeatureError('bad_request') from e


def _clean_plate(raw):
    rp = garage.record_plate(raw)
    if not rp:
        return garage.DONOR_PLATE
    pb = rp[2]
    if pb.rstrip(b'\x00 ') == garage.PLACEHOLDER:
        return garage.DONOR_PLATE
    txt = garage.plate_text(pb)
    try:
        garage.plate_bytes(txt)
        return txt
    except fl.FeatureError:
        return garage.DONOR_PLATE


def _unwrap_save(raw_bytes):
    if not isinstance(raw_bytes, (bytes, bytearray)) or not raw_bytes:
        raise fl.FeatureError('bad_request')
    b = bytes(raw_bytes)
    stripped = b.lstrip()
    if stripped.startswith(b'{'):
        try:
            obj = json.loads(stripped.decode('utf-8'))
        except Exception as e:
            raise fl.FeatureError('bad_request') from e
        if not isinstance(obj, dict) or obj.get('format') != FORMAT:
            raise fl.FeatureError('bad_request')
        return 'car_json', obj
    try:
        unwrapped = xboxsave.unwrap_slayer(b)
        if unwrapped is not None:
            b = unwrapped
    except Exception:
        pass
    try:
        s = fl.Save(b)
    except Exception as e:
        raise fl.FeatureError('bad_request') from e
    return 'save', s


def _where_map(v):
    by_guid = {r['guid']: r for r in v['rows']}
    out = {}
    for vr in v['vehicles']:
        pg = vr['parent_guid']
        label = 'Personal / Street'
        cur = by_guid.get(pg)
        seen = set()
        while cur is not None and cur['guid'] not in seen:
            seen.add(cur['guid'])
            it = cur['item']
            if it in garage.PROPERTIES:
                label = garage.property_label(it)
                break
            if it == garage.EXCLUSIVE:
                label = 'Edition garage'
                break
            if it == garage.IMPOUND_STORAGE:
                label = 'Impound'
                break
            if it in (garage.VEHICLE_STORAGE_PERSONAL, garage.VEHICLE_STORAGE_POOL):
                label = 'Personal / Phone list'
                break
            cur = by_guid.get(cur['parent_guid'])
        out[vr['guid']] = label
    return out


def _summary_from_payload(payload, key='car00001', where='Exported car file', is_standout=False):
    mh = _hex32(payload['model'])
    build = build_from_transfer(mh, payload)
    m = garage.MODELS[mh]
    wear_slots = {garage.J('slotid_vmod_%s_base_wear_%s' % (m['name'], k)) for k, _ in garage.WEAR_ROWS}
    mods_count = sum(1 for _, sl, _ in build['children'] if sl not in wear_slots and sl != garage.S_TRUNK)
    return {
        'key': key,
        'model': '%08x' % mh,
        'modelName': m['name'],
        'label': payload.get('label') or garage.model_label(mh),
        'class': m['class'] or 'Vehicle',
        'plate': payload.get('plate') or garage.DONOR_PLATE,
        'isStandout': bool(is_standout or build['preset'] != 0),
        'partsCount': len(build['parts']),
        'modsCount': mods_count,
        'upgrades': list(build['upgrades']),
        'where': where,
        'payload': payload,
    }


def inspect_save_cars(raw_bytes):
    """Return {'cars': [...]} for every transferable vehicle in a save file or save-garage-car JSON."""
    kind, obj = _unwrap_save(raw_bytes)
    if kind == 'car_json':
        return {'cars': [_summary_from_payload(obj)]}

    s = obj
    v = garage._view(s.text(garage.SEC_INV))
    recs = {
        r[garage.K_REC_ID] & M32: bytes(r[garage.K_REC_BYTES]['$data'])
        for r in fl.payload(s.text(garage.SEC_VEH), garage.SEC_VEH)[garage.K_RECORDS]
    }
    by_item = {m['item']: m for m in garage.MODELS.values()}
    kids_by = {}
    for row in v['rows']:
        kids_by.setdefault(row['parent_guid'], []).append(row)
    where_by = _where_map(v)
    omitted_words = garage.OMITTED_PARTS | standout.TRACKER_PARTS
    omitted_items = set(garage.TRACKER_ITEMS) | set(standout.TRACKER_ITEMS)
    base_forbidden_slots = {
        garage.S_PROPERTY, garage.S_AMBIENT, garage.S_GARAGE, garage.S_REGISTRATION, *garage.SPOT
    }

    cars = []
    for vr in v['vehicles']:
        m = by_item.get(vr['item'])
        if not m or not m['name'] or m['hash'] in garage.HELD_BACK:
            continue
        mh = m['hash']
        key = vr['cols'][garage.V_KEY] & M32
        raw = recs.get(key)
        words = garage.record_words(raw) if raw else None
        if not words:
            continue
        clean_words = [w for w in words if w not in omitted_words and _hash32(w)]
        if not clean_words:
            continue
        preset = vr['cols'][garage.V_PRESET] & M32
        if preset in gpv.BY_PRESET or preset in gpv.BY_KEY:
            preset = 0
        if preset != 0 and not _hash32(preset):
            preset = 0

        forbidden_slots = base_forbidden_slots | {standout.tracker_slot(m['name'])}
        seen_slots = set()
        children = []
        for crow in kids_by.get(vr['guid'], ()):
            c_item = crow['item'] & M32
            c_slot = crow['slot'] & M32
            c_eq = bool(crow.get('eq', False))
            if not _hash32(c_item) or not _hash32(c_slot):
                continue
            if c_item in omitted_items or c_slot in forbidden_slots or c_slot in seen_slots:
                continue
            if c_slot == garage.S_TRUNK:
                if c_item not in garage.TRUNK_ITEM.values():
                    continue
                c_eq = False
            seen_slots.add(c_slot)
            children.append(['%08x' % c_item, '%08x' % c_slot, c_eq])

        plate = _clean_plate(raw)
        label = garage.model_label(mh)
        payload = {
            'format': FORMAT,
            'version': VERSION,
            'model': '%08x' % mh,
            'modelName': m['name'],
            'label': label,
            'spec': '%08x' % garage.J(m['name'] + '_base_spec'),
            'preset': '%08x' % preset,
            'plate': plate,
            'parts': ['%08x' % w for w in clean_words],
            'children': children,
        }
        try:
            summary = _summary_from_payload(
                payload,
                key='%08x' % key,
                where=where_by.get(vr['guid'], 'Personal / Street'),
                is_standout=(preset != 0),
            )
            cars.append(summary)
        except fl.FeatureError:
            continue

    return {'cars': cars}


def export_car(raw_bytes, car_key_hex):
    """Extract the portable save-garage-car v1 JSON payload for one car in raw_bytes."""
    want = _hex32(car_key_hex)
    want_hex = '%08x' % want
    res = inspect_save_cars(raw_bytes)
    for c in res['cars']:
        if c['key'] == want_hex:
            return c['payload']
    raise fl.FeatureError('stale_item')


def build_from_transfer(mh, payload):
    """Validate a save-garage-car v1 payload and return a build dict compatible with garage._build."""
    if not isinstance(payload, dict) or payload.get('format') != FORMAT or payload.get('version') != VERSION:
        raise fl.FeatureError('bad_request')
    m = garage.MODELS.get(mh)
    if not _hash32(mh) or not m or not m['name'] or mh in garage.HELD_BACK:
        raise fl.FeatureError('unknown_model')
    pm = _hex32(payload.get('model'))
    if pm != mh:
        raise fl.FeatureError('bad_request')

    raw_parts = payload.get('parts')
    if not isinstance(raw_parts, list) or not 0 < len(raw_parts) <= 0xffff:
        raise fl.FeatureError('bad_request')
    omitted_words = garage.OMITTED_PARTS | standout.TRACKER_PARTS
    parts = []
    for w_hex in raw_parts:
        w = _hex32(w_hex)
        if not _hash32(w) or w in omitted_words:
            raise fl.FeatureError('bad_request')
        parts.append(w)
    parts_tuple = tuple(parts)

    raw_children = payload.get('children')
    if not isinstance(raw_children, list) or len(raw_children) > garage.ITEM_BUDGET:
        raise fl.FeatureError('bad_request')
    omitted_items = set(garage.TRACKER_ITEMS) | set(standout.TRACKER_ITEMS)
    slots_seen = {
        garage.S_PROPERTY, garage.S_AMBIENT, garage.S_GARAGE, garage.S_REGISTRATION,
        *garage.SPOT, standout.tracker_slot(m['name']),
    }
    children = []
    for entry in raw_children:
        if not isinstance(entry, (list, tuple)) or len(entry) != 3 or type(entry[2]) is not bool:
            raise fl.FeatureError('bad_request')
        c_item = _hex32(entry[0])
        c_slot = _hex32(entry[1])
        c_eq = entry[2]
        if not _hash32(c_item) or not _hash32(c_slot) or c_slot in slots_seen or c_item in omitted_items:
            raise fl.FeatureError('bad_request')
        if c_slot == garage.S_TRUNK:
            if c_item not in garage.TRUNK_ITEM.values() or c_eq:
                raise fl.FeatureError('bad_request')
        slots_seen.add(c_slot)
        children.append((c_item, c_slot, c_eq))
    children_tuple = tuple(children)

    preset_raw = payload.get('preset', '00000000')
    preset = _hex32(preset_raw) if preset_raw else 0
    if preset != 0 and (not _hash32(preset) or preset in gpv.BY_PRESET or preset in gpv.BY_KEY):
        raise fl.FeatureError('bad_request')

    spec = garage.J(m['name'] + '_base_spec')
    label = str(payload.get('label') or garage.model_label(mh)).strip()[:80] or garage.model_label(mh)
    return {
        'kind': 'stock',
        'key': preset,
        'model': mh,
        'preset': preset,
        'spec': spec,
        'config': 0,
        'parts': parts_tuple,
        'children': children_tuple,
        'name': label,
        'source': 'transfer',
        'words': len(parts_tuple),
        'bytes': 42 + 4 * len(parts_tuple) + 12 + garage.PLATE_LEN + 12,
        'upgrades': [k for k, u in garage.UPGRADES.items() if u['word'] in parts_tuple],
        'note': 'Transferred car: %s' % label,
    }
