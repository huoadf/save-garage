# MY MODS: not part of Save Garage by NotHGM. Import 3D models (the optional high-quality car files in ui/mm-hq).
"""Import 3D models (My Mods): bring a folder or a zip of high-quality car files into <ui>/mm-hq and build its index.

THE FOLDER OR ZIP
  The player picks a folder or a .zip on this computer that holds the car files. Three layouts are read:
    named   the files under their own names: <car>.glb, <car>.opts.json, <car>_parts.opts.json, part_*.glb,
            rim_*.glb, tyre_*.glb, plate_*.glb, *.webp ... (the folder itself, or its cars/, data/cars/ or mm-hq/)
    cache   a download cache of <id>.meta + <id>.body pairs, where the meta is JSON whose "key" ends in the file's
            name (in the folder itself or one folder down)
    zip     a zip of the named files, at its top or in any one folder inside it (the one with the most cars)
  Only names of the form [a-z0-9_]+.glb|.webp|.json|.opts.json are taken; nothing else is read or unpacked, and a
  name never carries a folder, so a zip can't write outside mm-hq.

WHAT IT DOES
  From a folder each file is hard-linked into <ui>/mm-hq (no second copy when both are on one drive), else copied;
  from a zip it is unpacked there. Files already there stay, so a second import adds to the first. Then
  mm-hq/index.json is written: the cars that have a body and both of their lists, every file name, the rims' paint
  zones, which paint zone a respray category colours, and for each fitment and handling kind the car with the longest
  list of it (so another car can borrow it). The factory paint and the named colours come from the vehicle table
  (gta6-table.json) when the folder, its parent or the zip has one; else from an index.json that came with the files
  (a copied or zipped mm-hq folder); else the ones of an earlier import are kept.

Local only: no network, and the picked folder or zip is only read.
"""
import json
import os
import re
import shutil
import string
import threading
import time
import zipfile

NAME = re.compile(r'[a-z0-9_]+(\.opts)?\.(glb|json|webp)')
TABLE = 'gta6-table.json'
MAX_MEMBER = 1 << 30                # one file of a zip: far above the largest car body, a stop for a zip made to fill the disk
SUBDIRS = ('', 'cars', os.path.join('data', 'cars'), 'mm-hq')
HANDLING = {'Swap the handling ID': 'h_profile', 'Increases or Decreases max steering angle': 'h_steer', 'Engine': 'h_engine',
            'Torque + Weight Reduction': 'h_torque', 'Intakes': 'h_intake',
            'Slot for adding forced induction (turbo, supercharger)': 'h_induction',
            'Change the stats of the tyre handling': 'h_traction', 'Suspension': 'h_susp', 'Suspension Front': 'h_susp_f',
            'Suspension Rear': 'h_susp_r', 'Suspension Kits': 'h_suspkit', 'Brakes': 'h_brakes'}

LOCK = threading.Lock()
JOB = {'state': 'idle', 'stage': '', 'done': 0, 'total': 0, 'error': '', 'source': '', 'result': None}


class ImportError_(Exception):
    pass


def joaat(text):
    h = 0
    for ch in text.lower().encode():
        h = (h + ch) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h ^= h >> 6
    h = (h + (h << 3)) & 0xffffffff
    h ^= h >> 11
    return (h + (h << 15)) & 0xffffffff


def _is_car_list(name):
    """<car>.opts.json, and not one of a car's other lists (<car>_parts / _tuning / _prints)."""
    m = re.fullmatch(r'([a-z0-9_]+)\.opts\.json', name)
    return m.group(1) if m and not re.search(r'_(parts|tuning|prints)$', m.group(1)) else None


def _cars_of(names):
    """The cars a set of file names can draw: a body and both of its lists."""
    out = []
    for f in names:
        a = _is_car_list(f)
        if a and a + '.glb' in names and a + '_parts.opts.json' in names:
            out.append(a)
    return sorted(out)


def _kinds(names):
    """How many of each kind a set of file names holds: part, rim, tyre and plate models, and textures."""
    k = {'parts': 0, 'rims': 0, 'tyres': 0, 'plates': 0, 'textures': 0}
    for f in names:
        if f.endswith('.webp'):
            k['textures'] += 1
        elif f.endswith('.glb'):
            for pre, key in (('part_', 'parts'), ('rim_', 'rims'), ('tyre_', 'tyres'), ('plate_', 'plates')):
                if f.startswith(pre):
                    k[key] += 1
                    break
    return k


def _named(folder):
    """{file name: path} of the car files lying in folder under their own names."""
    out = {}
    try:
        with os.scandir(folder) as it:
            for e in it:
                if e.name != 'index.json' and NAME.fullmatch(e.name) and e.is_file():
                    out[e.name] = e.path
    except OSError:
        pass
    return out


def _cached(folder, deep=True):
    """{file name: path of its .body} for a download cache: <id>.meta (JSON, "key" ends in the name) + <id>.body."""
    out = {}
    try:
        entries = list(os.scandir(folder))
    except OSError:
        return out
    for e in entries:
        if e.name.endswith('.meta') and e.is_file():
            body = e.path[:-5] + '.body'
            if not os.path.isfile(body):
                continue
            try:
                with open(e.path, encoding='utf-8') as fh:
                    key = json.load(fh).get('key') or ''
            except (OSError, ValueError, AttributeError):
                continue
            name = str(key).replace('\\', '/').rsplit('/', 1)[-1]
            if name != 'index.json' and NAME.fullmatch(name):
                out[name] = body
        elif deep and e.is_dir():
            for k, v in _cached(e.path, deep=False).items():
                out.setdefault(k, v)
    return out


def is_zip(path):
    return path.lower().endswith('.zip') and os.path.isfile(path)


def _find_zip(path):
    """A zip of car files: the folder inside it (or its top) with the most of them. 'files' maps a name to its member."""
    best = {'layout': 'zip', 'files': {}, 'cars': [], 'table': '', 'index': '', 'folder': path, 'zip': path}
    try:
        with zipfile.ZipFile(path) as z:
            by_dir, table, index = {}, '', {}
            for info in z.infolist():
                if info.is_dir() or info.file_size > MAX_MEMBER:
                    continue
                d, _, name = info.filename.replace('\\', '/').rpartition('/')
                if name == TABLE:
                    table = table or info.filename
                elif name == 'index.json':
                    index[d] = info.filename
                elif NAME.fullmatch(name):
                    by_dir.setdefault(d, {})[name] = info.filename
    except (OSError, zipfile.BadZipFile, RuntimeError, ValueError):
        raise ImportError_('bad_zip')
    for d, files in by_dir.items():
        cars = _cars_of(set(files))
        if (len(cars), len(files)) > (len(best['cars']), len(best['files'])):
            best.update(files=files, cars=cars, index=index.get(d, ''))
    best['table'] = table
    return best


def find(path):
    """What a picked folder or zip holds: {'layout', 'files': {name: where}, 'cars': [asset], 'table', 'index', 'zip'}.
    table: the vehicle table, when there is one. index: an index.json lying with the files (an mm-hq folder that was
    copied or zipped), whose paint and colours are used when there is no table."""
    path = os.path.abspath(path)
    if is_zip(path):
        return _find_zip(path)
    folder = path
    best = {'layout': '', 'files': {}, 'cars': [], 'table': '', 'index': '', 'folder': folder, 'zip': ''}
    for sub in SUBDIRS:
        d = os.path.join(folder, sub) if sub else folder
        files = _named(d) if os.path.isdir(d) else {}
        if len(files) > len(best['files']):
            best.update(layout='named', files=files, cars=_cars_of(set(files)), folder=d)
    if not best['cars']:
        files = _cached(folder)
        if len(files) > len(best['files']):
            best.update(layout='cache', files=files, cars=_cars_of(set(files)), folder=folder)
    for d in (best['folder'], os.path.dirname(best['folder']), folder, os.path.dirname(folder)):
        t = os.path.join(d, TABLE)
        if os.path.isfile(t):
            best['table'] = t
            break
    i = os.path.join(best['folder'], 'index.json')
    best['index'] = i if os.path.isfile(i) else ''
    return best


def ls(path):
    """One step of the picker: the folders and zip files in path (the Downloads, Desktop and home folders and the
    drives when path is empty), and what find() sees in it. A zip's own path gives what the zip holds."""
    if not path:
        home = os.path.expanduser('~')
        roots = [{'name': n, 'path': os.path.join(home, n)} for n in ('Downloads', 'Desktop') if os.path.isdir(os.path.join(home, n))]
        roots.append({'name': home, 'path': home})
        if os.name == 'nt':
            roots += [{'name': d + ':\\', 'path': d + ':\\'} for d in string.ascii_uppercase if os.path.isdir(d + ':\\')]
        else:
            roots.append({'name': '/', 'path': '/'})
        return {'path': '', 'parent': None, 'folders': roots, 'zips': [], 'found': None, 'zip': False}
    path = os.path.abspath(os.path.expanduser(path.strip().strip('"')))
    folders, zips = [], []
    if is_zip(path):
        parent = os.path.dirname(path)
    elif not os.path.isdir(path):
        raise ImportError_('no_folder')
    else:
        try:
            with os.scandir(path) as it:
                for e in it:
                    try:
                        if e.is_dir():
                            folders.append({'name': e.name, 'path': e.path})
                        elif e.name.lower().endswith('.zip'):
                            zips.append({'name': e.name, 'path': e.path, 'size': e.stat().st_size})
                    except OSError:
                        continue
        except OSError:
            raise ImportError_('cant_read')
        folders.sort(key=lambda x: x['name'].lower())
        zips.sort(key=lambda x: x['name'].lower())
        parent = os.path.dirname(path)
    got = find(path)
    return {'path': path, 'parent': parent if parent != path else '', 'folders': folders[:2000], 'zips': zips[:500], 'zip': bool(got['zip']),
            'found': dict(_kinds(got['files']), layout=got['layout'], files=len(got['files']), cars=len(got['cars']), table=bool(got['table'] or got['index']))}


def _put(src, out):
    """src at out: nothing when it is that file already, a hard link when the drive allows, else a copy."""
    if os.path.exists(out):
        try:
            if os.path.samefile(src, out):
                return 'same'
        except OSError:
            pass
        os.remove(out)
    try:
        os.link(src, out)
        return 'link'
    except OSError:
        tmp = out + '.part'
        shutil.copyfile(src, tmp)
        os.replace(tmp, out)
        return 'copy'


def _load(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def build_index(dst, table=None, seed=None, tick=None):
    """Write <dst>/index.json from the files in dst. table: the vehicle table (parsed), when the source had one. seed:
    an index.json that came with the files (parsed), for its paint and colours when there is no table. Returns a summary."""
    files = sorted(_named(dst))
    names = set(files)
    cars = {'%08x' % joaat(a): a for a in _cars_of(names)}
    old = {}
    try:
        old = _load(os.path.join(dst, 'index.json'))
    except (OSError, ValueError):
        pass
    # the factory paint of every vehicle (P/S/T as sRGB hex) and the named colours, from the vehicle table
    paint, colours = {}, []
    if table:
        try:
            T = table['screens'][0]
            pal = {x['i']: x['srgb'] for x in T.get('palette', [])}
            for m in T.get('models', []):
                fp = (m.get('factory') or {}).get('paint') or {}
                d = {k: pal.get(v.get('palette'), '') for k, v in fp.items() if isinstance(v, dict)}
                if any(d.values()):
                    paint[m['asset']] = d
            colours = [{'id': c['id'], 'name': c['name'], 'srgb': c['srgb']} for c in T.get('colours', [])]
        except (KeyError, IndexError, TypeError, AttributeError):
            paint, colours = {}, []
    if not paint and not colours and isinstance(seed, dict):         # no table: the index that came with the files
        paint, colours = seed.get('paint') or {}, seed.get('colours') or []
    if not paint and not colours and isinstance(old, dict):          # neither this time: an earlier import's stay
        paint, colours = old.get('paint') or {}, old.get('colours') or []
    # the rims' paint zones: each wheel_<id>_parts file names its rim meshes (zone per vertex), by mesh name
    rimZones = {}
    for f in files:
        if f.startswith('wheel_') and f.endswith('_parts.opts.json'):
            try:
                m = _load(os.path.join(dst, f)).get('meshes') or {}
            except Exception:
                continue
            for k in m:
                rimZones[k] = f
    # labelRegions: which paint zone a respray category colours, by its name (on some cars a category's options don't
    # say, on others the same category does). fitment / handling: for each kind, the car with the most options of it,
    # so a car without that list can borrow it through Merge. fitWords: every such option word -> [a car that has it
    # (the kind's donor when it does), its category, its kind, its name]
    labelRegions, fitment, handling, fitOwners = {}, {}, {}, {}
    hashOf = {a: h for h, a in cars.items()}
    order = sorted(cars.values())
    for i, a in enumerate(order):
        if tick:
            tick(i, len(order))
        try:
            P = _load(os.path.join(dst, a + '_parts.opts.json'))
        except Exception:
            continue
        G = P.get('partGeometry') or {}
        cat_names = P.get('categoryNames') or {}
        for cid, opts in G.items():
            lab = cat_names.get(cid)
            if not lab:
                continue
            for e in opts.values():
                fx = (e or {}).get('effects') or {}
                for k in ('cabinPaint', 'wheelPaint'):
                    for r in ((fx.get(k) or {}).get('regions') or {}):
                        labelRegions.setdefault(lab, {}).setdefault(r, set()).add(a)
        try:
            O = _load(os.path.join(dst, a + '.opts.json'))
        except Exception:
            continue
        labels = P.get('labels') or {}
        for c in O.get('categories') or []:
            g = str(c.get('group') or '')
            hk = HANDLING.get(str(c.get('label') or ''))
            if hk:   # a handling list (steering lock, torque, grip profile, ride height...): the car with the longest one
                n = len(c.get('options') or [])
                if n > handling.get(hk, {}).get('n', 0):
                    handling[hk] = {'m': hashOf[a], 'cat': c['id'], 'n': n}
                for w in c.get('options') or []:
                    fitOwners.setdefault(str(w), []).append((hashOf[a], c['id'], hk, labels.get(str(w), '')))
                continue
            if not g.startswith('wheels.fitment.'):
                continue
            n = sum(1 for w in c.get('options') or [] if ((G.get(str(c['id'])) or {}).get(str(w)) or {}).get('effects', {}).get('wheels'))
            k = g.split('.', 2)[2]
            if n and n > fitment.get(k, {}).get('n', 0):
                fitment[k] = {'m': hashOf[a], 'cat': c['id'], 'n': n}
            for w in c.get('options') or []:
                fitOwners.setdefault(str(w), []).append((hashOf[a], c['id'], k, labels.get(str(w), '')))
    labelRegions = {lab: [r for r, cs in sorted(rs.items(), key=lambda x: -len(x[1])) if len(cs) >= 3] for lab, rs in labelRegions.items()}
    labelRegions = {k: v for k, v in labelRegions.items() if v}
    fitWords = {w: list(next((o for o in os_ if o[0] == (fitment.get(o[2]) or handling.get(o[2]) or {}).get('m')), os_[0]))
                for w, os_ in fitOwners.items()}
    index = {'cars': cars, 'files': files, 'paint': paint, 'colours': colours, 'rimZones': rimZones, 'labelRegions': labelRegions,
             'fitment': fitment, 'handling': handling, 'fitWords': fitWords}
    tmp = os.path.join(dst, 'index.json.part')
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(index, fh, separators=(',', ':'))
    os.replace(tmp, os.path.join(dst, 'index.json'))
    return {'cars': len(cars), 'files': len(files), 'colours': len(colours)}


def _unzip(z, member, out):
    """One member of the zip at out (through a .part file, so a stopped import leaves no half file)."""
    tmp = out + '.part'
    with z.open(member) as src, open(tmp, 'wb') as fh:
        shutil.copyfileobj(src, fh, 1 << 20)
    os.replace(tmp, out)
    return 'copy'


def _json_of(z, where):
    """The JSON at where (a path, or a member of the zip z), or None."""
    if not where:
        return None
    try:
        if z:
            with z.open(where) as fh:
                return json.loads(fh.read().decode('utf-8'))
        return _load(where)
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, RuntimeError):
        return None


def _run(folder, ui):
    z = None
    try:
        got = find(folder)
        if not got['cars']:
            raise ImportError_('no_cars')
        dst = os.path.join(str(ui), 'mm-hq')
        os.makedirs(dst, exist_ok=True)
        z = zipfile.ZipFile(got['zip']) if got['zip'] else None
        todo = sorted(got['files'].items())
        with LOCK:
            JOB.update(stage='files', done=0, total=len(todo))
        how = {'same': 0, 'link': 0, 'copy': 0}
        for i, (name, src) in enumerate(todo):
            out = os.path.join(dst, name)
            how[_unzip(z, src, out) if z else _put(src, out)] += 1
            if i % 16 == 0:
                with LOCK:
                    JOB['done'] = i
        table, seed = _json_of(z, got['table']), _json_of(z, got['index'])
        with LOCK:
            JOB.update(stage='index', done=0, total=len(got['cars']))

        def tick(i, n):
            with LOCK:
                JOB.update(done=i, total=n)
        out = build_index(dst, table, seed, tick)
        # imported: what this folder or zip brought (cars, files, and each kind of part); cars and files: all of mm-hq now
        out.update(layout=got['layout'], linked=how['link'], copied=how['copy'], kept=how['same'], table=bool(out['colours']),
                   imported=dict(_kinds(got['files']), cars=len(got['cars']), files=len(got['files'])))
        with LOCK:
            JOB.update(state='done', stage='', result=out, error='')
    except (zipfile.BadZipFile, RuntimeError):      # a damaged or password-protected zip
        with LOCK:
            JOB.update(state='error', error='bad_zip')
    except ImportError_ as e:
        with LOCK:
            JOB.update(state='error', error=str(e))
    except Exception as e:                      # a full disk, a file in use, a folder that went away
        with LOCK:
            JOB.update(state='error', error='failed', detail=repr(e)[:300])
    finally:
        if z:
            z.close()


def start(folder, ui):
    """Start importing a folder or a zip into <ui>/mm-hq on a thread; status() follows it."""
    folder = os.path.abspath(os.path.expanduser(str(folder or '').strip().strip('"')))
    if not os.path.isdir(folder) and not is_zip(folder):
        raise ImportError_('no_folder')
    if not os.path.isfile(os.path.join(str(ui), 'app.js')):
        raise ImportError_('no_ui')
    with LOCK:
        if JOB['state'] == 'running':
            raise ImportError_('busy')
        JOB.update(state='running', stage='scan', done=0, total=0, error='', source=folder, result=None, started=time.time())
        JOB.pop('detail', None)
    threading.Thread(target=_run, args=(folder, ui), name='mmhq-import', daemon=True).start()
    return status(ui)


def status(ui):
    """The import now (state idle / running / done / error) and what <ui>/mm-hq holds."""
    with LOCK:
        out = {k: JOB.get(k) for k in ('state', 'stage', 'done', 'total', 'error', 'detail', 'source', 'result')}
    have = {'cars': 0, 'files': 0}
    if out['state'] != 'running':
        try:
            idx = _load(os.path.join(str(ui), 'mm-hq', 'index.json'))
            have = {'cars': len(idx.get('cars') or {}), 'files': len(idx.get('files') or [])}
        except (OSError, ValueError, AttributeError):
            pass
    out['have'] = have
    return out
