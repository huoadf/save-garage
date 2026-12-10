// Save Garage - GTA VI 3D Car Studio v2 (Modern Full-Bleed Glass Configurator)
// Uses Save Garage's 3D assets, Thumbs offscreen 3D part renderer, multi-zone & per-material
// live painting/finishing, visual rim/part tiles, stance/fitment, donor merges, and Save Garage bridge.

import {readGarage, assemble, mergeAssembly, swatches, donorSlots, donorKits, partFiles, kitFiles, MM_SLOT_NAMES, slotLabel, HEX} from './garage3d.js';
import {CarStudioController, Thumbs, PAINT_FINISHES, LAMP_TINTS, STAGES} from './studio3d.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const mb = b => (Math.max(0, Number(b) || 0) / (1 << 20)).toFixed(1);

const joaat = t => {
  let h = 0;
  for (const ch of String(t).toLowerCase()) {
    h = (h + ch.charCodeAt(0)) >>> 0;
    h = (h + (h << 10)) >>> 0;
    h = (h ^ (h >>> 6)) >>> 0;
  }
  h = (h + (h << 3)) >>> 0;
  h = (h ^ (h >>> 11)) >>> 0;
  h = (h + (h << 15)) >>> 0;
  return h.toString(16).padStart(8, '0');
};

const WHEEL_TYPES = [
  ['highend', 'High end'], ['street', 'Street'], ['race', 'Race'], ['muscle', 'Muscle'],
  ['lowrider', 'Lowrider'], ['donk', 'Donk'], ['hotrod', 'Hot rod'], ['offroad', 'Off-road'],
  ['retro', 'Retro'], ['uni', 'Standard'], ['serv911', 'Police'], ['industrial', 'Industrial'],
  ['motorbike_sports', 'Sports bike'], ['motorbike_street', 'Street bike'], ['motorbike_custom', 'Custom bike'],
  ['motorbike_classic', 'Classic bike'], ['motorbike_offroad', 'Off-road bike'], ['motorbike_scooter', 'Scooter'],
  ['quad', 'Quad'], ['misc', 'Other'],
];

const PART_GROUPS = [
  ['mirrors', 'Mirrors', ['wing_mirrors', 'b32aea33']],
  ['front', 'Front Bumper, Grille & Splitter', ['bumper_f', 'splitter', 'grille', 'grill', 'bullbars', 'skidplate']],
  ['rear', 'Rear Bumper, Diffuser & Spoiler', ['bumper_r', 'diffuser', 'spoiler', 'roof_spoiler']],
  ['sides', 'Side Skirts, Fenders & Body Kit', ['skirts', 'skirt_splitter', 'wing_l', 'wing_r', 'wings', 'body_kit', 'chassis']],
  ['hood', 'Hood, Intakes & Snorkel', ['bonnet', 'bonnet_catches', 'intakes', 'snorkel']],
  ['roof', 'Roof, Racks, Lights & Aerials', ['roof', 'roof_attachments', 'roof_accessories', 'lights_roof', 'aerials', 'aerial_mounts']],
  ['exhaust', 'Exhaust & Truck Bed', ['exhaust', 'truckbed_accessories', 'towing']],
];

const CAMERA_BY_GROUP = {
  mirrors: 'mirrors',
  front: 'front',
  rear: 'rear',
  sides: 'side',
  hood: 'front',
  roof: 'top',
  exhaust: 'rear',
  wheels: 'wheels',
  other: 'hero',
};

const CURATED_PAINTS = [
  ['Chalk Grey', '#d4d5d0'], ['Nardo Grey', '#6e737b'], ['Stealth Black', '#101217'], ['Pearl White', '#f2f4f8'],
  ['Miami Cyan', '#06b6d4'], ['Vice Magenta', '#ff3e9d'], ['Midnight Purple', '#4c1d95'], ['Cobalt Blue', '#1d4ed8'],
  ['Rosso Corsa', '#dc2626'], ['Wine Metallic', '#6b1224'], ['Sunset Orange', '#f97316'], ['Solar Yellow', '#eab308'],
  ['Acid Lime', '#4ade80'], ['Racing Green', '#0f5132'], ['Champagne Gold', '#c8a35a'], ['Bronze Satin', '#8a5a3c'],
];

const TINT_NAMES = ['Stock', 'Light Smoke', 'Dark Smoke', 'Limo', 'Pure Black'];
const STAGE_ORDER = ['dark', 'sunset', 'neon', 'garage'];
const SEARCH_TAB_HINTS = [
  ['wheels', ['wheel', 'rim', 'tire', 'tyre', 'stance', 'suspension', 'camber', 'fitment', 'offset', 'brake']],
  ['liveries', ['livery', 'liveries', 'decal', 'sticker', 'plate', 'license', 'registration']],
  ['lights', ['light', 'lights', 'headlight', 'lamp', 'tint', 'window', 'neon', 'underglow']],
  ['merge', ['merge', 'donor', 'swap', 'borrow', 'emergency kit', 'other car', 'police kit']],
  ['parts', ['body', 'spoiler', 'bumper', 'mirror', 'hood', 'bonnet', 'skirt', 'exhaust', 'grille', 'grill', 'roof', 'wing', 'fender', 'carbon', 'mod']],
  ['paint', ['paint', 'color', 'colour', 'chrome', 'trim', 'pearl', 'matte', 'gloss', 'blackout', 'material']],
];

const app = {
  base: '',
  manifestRaw: null,
  garage: {},
  backdrops: {},
  vehicles: [],
  byHash: new Map(),
  modCats: new Map(),
  partSwapCats: new Map(),
  car: null,
  cfg: '0',
  quality: (window.Q3?.() && window.Q3().get?.()) || 'web',
  tab: 'paint',
  autoFocus: true,
  hudHidden: false,
  picks: {},
  merges: [],
  wtFilter: '',
  donorHash: '',
  inspected: null,
  materials: [],
  ctl: null,
  thumbs: null,
  thumbIo: null,
  loadSeq: 0,
  vehicleSeq: 0,
  toastTimer: 0,
};

function toast(msg, type = 'success') {
  const el = $('#st-toast');
  if (!el) return;
  el.textContent = msg;
  el.dataset.type = type;
  el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  el.classList.add('is-on');
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => el.classList.remove('is-on'), type === 'error' ? 4800 : 2800);
}

function setStatus(text, state = 'ready') {
  const el = $('#st-status');
  if (!el) return;
  el.textContent = text;
  el.dataset.state = state;
}

function showLoading(title, detail) {
  const overlay = $('#st-loading');
  if (!overlay) return;
  $('#st-loading-title').textContent = title;
  $('#st-loading-detail').textContent = detail;
  $('#st-loading-percent').textContent = 'Preparing showroom';
  $('#st-loading-bytes').textContent = '';
  $('#st-loading-progress').style.width = '34%';
  $('#st-loading-progress').classList.add('is-indeterminate');
  overlay.hidden = false;
}

function updateLoadingProgress(got, total) {
  const overlay = $('#st-loading');
  if (!overlay || overlay.hidden) return;
  const progress = $('#st-loading-progress');
  const percent = total ? Math.min(100, Math.round((got / total) * 100)) : 0;
  progress.classList.toggle('is-indeterminate', !total);
  progress.style.width = total ? `${percent}%` : '34%';
  $('#st-loading-percent').textContent = total ? `${percent}% loaded` : 'Downloading model';
  $('#st-loading-bytes').textContent = total ? `${mb(got)} / ${mb(total)} MB` : `${mb(got)} MB`;
  $('#st-loading-detail').textContent = 'Building your vehicle…';
}

function hideLoading() {
  const overlay = $('#st-loading');
  if (overlay) overlay.hidden = true;
}

async function fetchJson(url) {
  const r = await fetch(url, {credentials: 'same-origin'});
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function getThumbRenderer() {
  if (!app.thumbs) {
    try { app.thumbs = new Thumbs(96); } catch { app.thumbs = null; }
  }
  return app.thumbs;
}

function observeThumbs() {
  const imgs = $$('img[data-th-key]:not([src])', $('#st-panel'));
  if (!imgs.length) return;
  const th = getThumbRenderer();
  if (!th) return;
  if (!app.thumbIo) {
    app.thumbIo = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        app.thumbIo.unobserve(e.target);
        const img = e.target;
        const [mHash, kind, id] = img.dataset.thKey.split('|');
        const carObj = app.byHash.get(mHash);
        const gv = carObj?.gv;
        if (!gv) continue;
        let srcs = [];
        if (kind === 'part') srcs = partFiles(gv, id);
        else if (kind === 'livery') srcs = [...(gv.tiers?.web?.body || []), ...partFiles(gv, id)];
        else if (kind === 'kit') srcs = kitFiles(gv, id);
        if (!srcs.length) continue;
        th.shot(img.dataset.thKey, srcs.slice(0, 14)).then(u => {
          if (u && img.isConnected) img.src = u;
        });
      }
    }, {rootMargin: '220px'});
  }
  for (const img of imgs) app.thumbIo.observe(img);
}

async function init() {
  showLoading('Starting Car Studio', 'Loading the vehicle library…');
  setStatus('Connecting…', 'busy');
  const host = $('#st-canvas-host');
  $('#sel-quality').value = app.quality;

  try {
    app.ctl = new CarStudioController(host, {
    quality: app.quality,
    onSpin: spinning => $('#btn-spin')?.setAttribute('aria-pressed', String(spinning)),
    onLost: q => {
      if (q !== 'simple') {
        app.quality = 'simple';
        $('#sel-quality').value = 'simple';
        app.ctl.setQuality('simple');
        reloadCar(true);
        toast('WebGL memory limit reached — switched to Simple quality.');
      } else {
        setStatus('3D view paused (WebGL context lost)');
      }
    },
    onInspect: info => {
      app.inspected = info;
      renderInspectCard();
    },
    onReady: ({bones, materials}) => {
      app.materials = materials || [];
      $('#btn-open-doors').disabled = !bones.doors;
      $('#btn-open-hood').disabled = !bones.hood;
      $('#btn-open-trunk').disabled = !bones.trunk;
      const sirened = app.ctl.hasSirens;
      $('#btn-sirens').hidden = !sirened;
      $('#btn-sirens').setAttribute('aria-pressed', String(!!app.ctl.sirens?.on));
      $('#btn-solo-foreign').hidden = !app.merges.length;
      renderPanel();
    },
    });
  } catch (e) {
    console.error(e);
    hideLoading();
    setStatus(`3D view unavailable: ${e.message || e}`, 'error');
    toast(`Couldn't start the 3D view: ${e.message || e}`, 'error');
    return;
  }

  bindGlobalEvents();
  await loadCatalog();
}

function renderInspectCard() {
  const card = $('#st-inspect-card');
  const title = $('#st-inspect-title');
  const ctrls = $('#st-inspect-controls');
  const info = app.inspected;
  if (!info) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  title.textContent = [info.slotLabel || info.role, info.mesh, info.material ? `(${info.material})` : ''].filter(Boolean).join(' · ');

  if (!info.matUuid) {
    ctrls.innerHTML = '<p class="st-note">Select a painted or metallic mesh to recolor.</p>';
    return;
  }
  const ov = app.ctl.materialOverrides.get(info.matUuid) || {};
  const col = ov.color || info.matColor || '#d92638';
  const fin = ov.finish || 'gloss';
  ctrls.innerHTML = `
    <div class="st-color-row">
      <input type="color" id="inp-inspect-col" value="${esc(col)}" data-inspect-uuid="${esc(info.matUuid)}">
      <span class="st-hex">${esc(col.toUpperCase())}</span>
      <button type="button" class="st-act-btn is-small" data-act="inspect-reset" data-uuid="${esc(info.matUuid)}">Reset Material</button>
    </div>
    <div class="st-chips">
      ${['gloss', 'metallic', 'pearlescent', 'satin', 'matte', 'chrome'].map(f =>
        `<button type="button" class="st-chip${fin === f ? ' is-on' : ''}" data-inspect-fin="${f}" data-uuid="${esc(info.matUuid)}">${esc(PAINT_FINISHES[f].label)}</button>`).join('')}
    </div>`;
}

async function loadCatalog() {
  try {
    setStatus('Loading 3D catalog…', 'busy');
    $('#st-loading-detail').textContent = 'Connecting to the vehicle library…';
    const info = await fetchJson('/api/models3d');
    const base = info?.assets?.base || 'https://savegarage.dev/assets3d/';
    app.base = base;
    const man = await fetchJson(new URL('manifest.json', base).href);
    app.manifestRaw = man;
    app.garage = readGarage(man, base);
    $('#st-loading-detail').textContent = 'Preparing available vehicles…';

    const bd = {};
    for (const k of ['garage']) {
      const x = man?.backdrops?.[k];
      if (x && typeof x.file === 'string') {
        const url = new URL(x.file, base).href;
        if (url.startsWith(base)) {
          bd[k] = {url, size: Number(x.bytes || x.size || 0), meshopt: true, lights: x.lights || []};
        }
      }
    }
    app.backdrops = bd;
    app.ctl.setBackdropsManifest(bd);

    const artByHash = new Map();
    const artVehicles = window.SG_ART?.vehicles || {};
    for (const [id, entry] of Object.entries(artVehicles)) {
      const h = HEX.test(id) ? id : joaat(id);
      artByHash.set(h, {id, label: entry[0], thumb: `art/vehicles/${entry[1]}`});
    }

    const list = [];
    for (const [hash, gv] of Object.entries(app.garage)) {
      const art = artByHash.get(hash);
      const cfgs = Object.values(gv.configs || {});
      const emergency = cfgs.some(c => c.emergency);
      const modCount = Object.keys(gv.mods || {}).length;
      const name = art?.label || gv.name || hash;
      const item = {hash, id: art?.id || hash, name, make: gv.make || '', thumb: art?.thumb || '', modCount, emergency, gv};
      list.push(item);
      app.byHash.set(hash, item);
    }

    list.sort((a, b) => (b.modCount > 0) - (a.modCount > 0) || a.name.localeCompare(b.name));
    app.vehicles = list;
    if (!list.length) {
      hideLoading();
      setStatus('No 3D vehicles found.', 'error');
      toast('No 3D vehicles were found in the catalog.', 'error');
      return;
    }

    const qp = new URLSearchParams(location.search).get('car')?.toLowerCase();
    let initial = null;
    if (qp) initial = app.byHash.get(qp) || list.find(v => v.id.toLowerCase() === qp || v.name.toLowerCase().includes(qp));
    if (!initial) {
      initial = list.find(v => v.id === 'buffalo6') || list.find(v => v.id === 'banshee') || list.find(v => v.modCount > 5) || list[0];
    }

    renderCarGrid();
    await selectVehicle(initial.hash);
  } catch (e) {
    console.error(e);
    hideLoading();
    setStatus(`Load failed: ${e.message || e}`, 'error');
    toast(`Could not load the vehicle library: ${e.message || e}`, 'error');
  }
}

async function ensureModCat(hash) {
  if (app.modCats.has(hash)) return app.modCats.get(hash);
  try {
    const res = await fetchJson(`/api/garage/mods?model=${encodeURIComponent(hash)}`);
    const data = {slots: res?.models?.[hash] || [], names: res?.names || {}, groups: res?.groups || {}, slotMeta: res?.slots || []};
    app.modCats.set(hash, data);
    return data;
  } catch {
    const empty = {slots: [], names: {}, groups: {}, slotMeta: []};
    app.modCats.set(hash, empty);
    return empty;
  }
}

async function ensurePartSwap(targetHash, donorHash = '') {
  const k = `${targetHash}|${donorHash}`;
  if (app.partSwapCats.has(k)) return app.partSwapCats.get(k);
  const res = await fetchJson(`/api/garage/partswap?model=${encodeURIComponent(targetHash)}${donorHash ? `&donor=${encodeURIComponent(donorHash)}` : ''}`);
  app.partSwapCats.set(k, res);
  return res;
}

async function selectVehicle(hash, keepVisuals = false) {
  const car = app.byHash.get(hash);
  if (!car) return;
  const vehicleSeq = ++app.vehicleSeq;
  showLoading(`Loading ${car.name}`, 'Preparing vehicle configuration…');
  setStatus(`Loading ${car.name}…`, 'busy');
  app.car = car;
  app.picks = {};
  app.merges = [];
  app.wtFilter = '';
  app.inspected = null;
  renderInspectCard();

  const cfgs = Object.keys(car.gv.configs || {});
  const civilCfg = cfgs.find(k => !car.gv.configs[k].emergency) ?? cfgs[0] ?? '0';
  app.cfg = civilCfg;

  $('#cur-car-name').textContent = car.name;
  $('#cur-car-sub').textContent = `${car.make ? car.make + ' · ' : ''}${car.modCount} parts · Switch ▾`;
  const th = $('#cur-car-thumb');
  if (car.thumb) { th.src = car.thumb; th.hidden = false; } else th.hidden = true;

  const cfgSel = $('#sel-config');
  cfgSel.innerHTML = cfgs.map(c => {
    const em = car.gv.configs[c]?.emergency ? ' (Emergency)' : '';
    return `<option value="${esc(c)}"${c === app.cfg ? ' selected' : ''}>${esc(c)}${em}</option>`;
  }).join('');
  cfgSel.disabled = cfgs.length <= 1;

  if (!keepVisuals) resetVisualState(false);

  await ensureModCat(hash);
  if (vehicleSeq !== app.vehicleSeq) return;
  renderPanel();
  await reloadCar(false);
}

function resetVisualState(redraw = true) {
  const defPaint = app.car?.gv?.configs?.[app.cfg]?.paint || null;
  app.ctl?.materialOverrides?.clear();
  app.ctl?.updateState({
    primaryColor: defPaint,
    primaryFinish: 'gloss',
    pearlColor: '#ffffff',
    pearlStrength: 0.75,
    secondaryColor: null,
    secondaryFinish: 'gloss',
    mirrorMode: 'stock',
    mirrorColor: '#181a20',
    rimColor: null,
    rimFinish: 'stock',
    caliperColor: null,
    tireMode: 'stock',
    trimMode: 'stock',
    trimColor: '#14161b',
    exhaustMode: 'stock',
    interiorColor: null,
    windowTint: 0,
    windowTintCustom: null,
    lampTint: 'stock',
    headlightsOn: false,
    underglowOn: false,
    underglowColor: '#ff3da8',
    underglowIntensity: 1.0,
    wheelScale: 1.0,
    rideHeight: 0.0,
    trackOffset: 0.0,
    camber: 0.0,
    openHood: false,
    openTrunk: false,
    openDoors: false,
    wireframe: false,
    soloForeign: false,
  });
  syncQuickButtons();
  if (redraw) renderPanel();
}

function buildSlotIndex(gv, modCat) {
  const byHash = new Map();
  for (const sl of (modCat?.slots || [])) {
    const sh = joaat(sl.slot);
    byHash.set(sh, {
      slot: sl.slot, hash: sh, label: sl.label || sl.slot.replace(/_/g, ' '),
      stock: sl.stock || [], options: [...(sl.options || [])], nullable: sl.nullable !== false, model3d: sl.model3d !== false,
    });
  }
  for (const [partHash, m] of Object.entries(gv.mods || {})) {
    const sh = m.slot;
    if (!byHash.has(sh)) {
      const sName = gv.slotNames?.[sh] || MM_SLOT_NAMES[sh] || sh;
      byHash.set(sh, {slot: sName, hash: sh, label: slotLabel(gv, sh), stock: [], options: [], nullable: true, model3d: true});
    }
    const entry = byHash.get(sh);
    if (!entry.options.includes(partHash)) entry.options.push(partHash);
  }
  return {byHash};
}

function buildAssemblyWithMeta(car, cfg, tier, picks, merges) {
  const gv = car.gv;
  const viewMods = {};
  for (const [k, p] of Object.entries(picks)) {
    const sh = HEX.test(k) ? k : joaat(k);
    if (p) viewMods[sh] = p;
  }
  let asm = assemble(gv, cfg, tier, {mods: viewMods});
  if (!asm) return {asm: null, meta: []};

  const modCat = app.modCats.get(car.hash);
  const {byHash} = buildSlotIndex(gv, modCat);
  const urlMeta = new Map();
  const T = tier === 'hd' && gv.tiers.hd ? gv.tiers.hd : gv.tiers.web;
  const srcUrlOfPiece = k => {
    const p = T.pieces[k] || gv.tiers.web.pieces[k];
    return (tier === 'hd' && p?.hd ? p.hd : p?.src)?.url;
  };
  for (const [partHash, mod] of Object.entries(gv.mods || {})) {
    const slInfo = byHash.get(mod.slot);
    for (const pk of mod.pieces || []) {
      const u = srcUrlOfPiece(pk);
      if (u) {
        urlMeta.set(u, {slot: slInfo?.slot || gv.slotNames?.[mod.slot] || mod.slot, slotLabel: slInfo?.label || slotLabel(gv, mod.slot), part: partHash, key: pk});
      }
    }
  }
  for (const [pk, p] of Object.entries(gv.tiers.web.pieces || {})) {
    const u = srcUrlOfPiece(pk);
    if (u && !urlMeta.has(u)) urlMeta.set(u, {slot: p.role || 'part', slotLabel: p.role || 'Stock piece', part: p.part || '', key: pk, origRole: p.role});
    else if (u && urlMeta.has(u)) urlMeta.get(u).origRole = p.role;
  }

  if (merges.length) asm = mergeAssembly(asm, gv, cfg, viewMods, merges, app.garage, tier);

  const meta = asm.files.map(f => {
    if (f.mm) {
      const donor = app.byHash.get(f.mm.from);
      return {
        slot: f.mm.slot || (f.mm.kit != null ? 'siren' : 'merge'),
        slotLabel: `${donor?.name || f.mm.from} (${f.mm.slot || 'Kit ' + f.mm.kit})`,
        part: f.mm.w || '', key: f.mm.w || '', role: f.role, origRole: f.role, mm: f.mm,
      };
    }
    const found = urlMeta.get(f.src?.url);
    return found ? {...found, role: f.role} : {slot: f.role || 'body', slotLabel: f.role === 'body' ? 'Body' : 'Part', part: '', key: '', role: f.role, origRole: f.role};
  });
  return {asm, meta};
}

async function reloadCar(keepView = true) {
  const car = app.car;
  if (!car) return;
  const announceLoaded = !$('#st-loading').hidden;
  const seq = ++app.loadSeq;
  const tier = app.quality === 'hd' ? 'hd' : 'web';
  const {asm, meta} = buildAssemblyWithMeta(car, app.cfg, tier, app.picks, app.merges);
  if (!asm) {
    hideLoading();
    setStatus(`No 3D model for ${car.name}`, 'error');
    toast(`No 3D model is available for ${car.name}.`, 'error');
    return;
  }
  setStatus(`Loading ${mb(asm.bytes)} MB…`, 'busy');
  if (!$('#st-loading').hidden) {
    $('#st-loading-title').textContent = `Loading ${car.name}`;
    $('#st-loading-detail').textContent = 'Downloading and assembling vehicle parts…';
    updateLoadingProgress(0, asm.bytes);
  }
  try {
    await app.ctl.loadAssembly(asm, meta, {
      keepView,
      onProgress: (got, tot) => {
        if (seq !== app.loadSeq) return;
        setStatus(tot ? `${mb(got)} / ${mb(tot)} MB` : `${mb(got)} MB`, 'busy');
        updateLoadingProgress(got, tot);
      },
    });
    if (seq !== app.loadSeq) return;
    const modChanges = Object.keys(app.picks).length + app.merges.length;
    hideLoading();
    setStatus(`${asm.files.length} parts · ${mb(asm.bytes)} MB${modChanges ? ` · ${modChanges} mod(s)` : ''}`, 'ready');
    if (announceLoaded) toast(`${car.name} is ready to customize.`);
  } catch (e) {
    if (seq !== app.loadSeq || e?.name === 'AbortError') return;
    hideLoading();
    setStatus(`3D error: ${e.message || e}`, 'error');
    toast(`Couldn't load ${car.name}: ${e.message || e}`, 'error');
  }
}

function syncQuickButtons() {
  const s = app.ctl?.state;
  if (!s) return;
  $('#btn-headlights').setAttribute('aria-pressed', String(!!s.headlightsOn));
  $('#btn-underglow-quick').setAttribute('aria-pressed', String(!!s.underglowOn));
  $('#btn-wireframe').setAttribute('aria-pressed', String(!!s.wireframe));
  $('#btn-open-doors').setAttribute('aria-pressed', String(!!s.openDoors));
  $('#btn-open-hood').setAttribute('aria-pressed', String(!!s.openHood));
  $('#btn-open-trunk').setAttribute('aria-pressed', String(!!s.openTrunk));
  $('#btn-solo-foreign').setAttribute('aria-pressed', String(!!s.soloForeign));
  const stObj = STAGES[s.stage] || STAGES.dark;
  const lbl = $('#lbl-stage');
  if (lbl) lbl.textContent = stObj.label.split(' ')[0];
}

function renderPanel() {
  const panel = $('#st-panel');
  const car = app.car;
  if (!panel || !car) return;

  if (app.tab === 'paint') renderPaintTab(panel, car);
  else if (app.tab === 'wheels') renderWheelsTab(panel, car);
  else if (app.tab === 'parts') renderPartsTab(panel, car);
  else if (app.tab === 'lights') renderLightsTab(panel, car);
  else if (app.tab === 'liveries') renderLiveriesTab(panel, car);
  else if (app.tab === 'merge') renderMergeTab(panel, car);

  applyPanelSearch();
  observeThumbs();
}

function tabForSearch(query) {
  const q = query.trim().toLowerCase();
  if (!q) return '';
  return SEARCH_TAB_HINTS.find(([, words]) => words.some(word => q.includes(word)))?.[0] || '';
}

function applyPanelSearch() {
  const panel = $('#st-panel');
  if (!panel) return;
  const query = ($('#st-control-search')?.value || '').trim().toLowerCase();
  const sections = $$('.st-sec', panel);
  let matches = 0;

  for (const section of sections) {
    const slots = app.tab === 'parts' ? $$('.st-slot-box', section) : [];
    if (query && slots.length) {
      let slotMatches = 0;
      for (const slot of slots) {
        const found = slot.textContent.toLowerCase().includes(query);
        slot.hidden = !found;
        if (found) slotMatches++;
      }
      const titleMatches = section.querySelector('.st-sec-h')?.textContent.toLowerCase().includes(query);
      if (titleMatches) for (const slot of slots) slot.hidden = false;
      section.hidden = !slotMatches && !titleMatches;
    } else {
      section.hidden = !!query && !section.textContent.toLowerCase().includes(query);
    }
    if (!section.hidden) matches++;
  }

  let empty = $('.st-search-empty', panel);
  if (query && !matches) {
    if (!empty) {
      empty = document.createElement('p');
      empty.className = 'st-note st-search-empty';
      empty.setAttribute('role', 'status');
      panel.append(empty);
    }
    empty.textContent = `No matches in ${$('.st-tab.is-active')?.textContent.trim() || 'this category'}. Try another search or clear the field.`;
    empty.hidden = false;
  } else if (empty) {
    empty.hidden = true;
  }
}

function swatchGridHtml(bucket, activeColor, extraColors = []) {
  const all = [...new Set([...extraColors, ...CURATED_PAINTS.map(x => x[1])].filter(Boolean))];
  return `<div class="st-swatches">${all.map(c => `<button type="button" class="st-sw${c.toLowerCase() === String(activeColor || '').toLowerCase() ? ' is-on' : ''}" data-sw-bucket="${bucket}" data-color="${esc(c)}" style="--sw:${esc(c)}" title="${esc(c)}"></button>`).join('')}</div>`;
}

function renderPaintTab(panel, car) {
  const s = app.ctl.state;
  const pal = swatches(car.gv, app.cfg, 18);
  const curPrim = s.primaryColor || car.gv.configs[app.cfg]?.paint || '#d92638';
  const z = app.ctl.getZoneCounts();

  const matsHtml = app.materials.length ? `
    <div class="st-sec">
      <div class="st-sec-h"><h3>All Car Materials (Click Any Part)</h3><span class="st-tag">${app.materials.length} zones</span></div>
      <p class="st-note">Click any mesh directly on the 3D car OR pick a material below to customize its color &amp; finish:</p>
      <div class="st-mat-list">
        ${app.materials.map(m => {
          const ov = app.ctl.materialOverrides.get(m.uuid);
          const col = ov?.color || m.color;
          return `<button type="button" class="st-mat-row" data-pick-mat="${esc(m.uuid)}">
            <span style="display:flex;align-items:center;gap:7px;min-width:0"><span class="st-mat-dot" style="background:${esc(col)}"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.label)}</span></span>
            <span class="st-tag${ov ? ' is-on' : ''}">${ov ? esc(ov.finish || 'Custom') : 'Edit'}</span>
          </button>`;
        }).join('')}
      </div>
    </div>` : '';

  panel.innerHTML = `
    <div class="st-sec">
      <div class="st-sec-h"><h3>Primary Body Paint</h3><span class="st-tag is-on">${z.primary || 0} meshes</span></div>
      ${swatchGridHtml('primary', s.primaryColor, pal)}
      <div class="st-color-row">
        <input type="color" id="inp-prim-col" value="${esc(curPrim)}">
        <span class="st-hex">${esc(curPrim.toUpperCase())}</span>
        <button type="button" class="st-act-btn is-small" data-act="reset-prim">Stock</button>
      </div>
      <div class="st-chips">
        ${Object.entries(PAINT_FINISHES).map(([k, f]) => `<button type="button" class="st-chip${s.primaryFinish === k ? ' is-on' : ''}" data-finish-prim="${k}">${esc(f.label)}</button>`).join('')}
      </div>
      ${(s.primaryFinish === 'pearlescent' || s.primaryFinish === 'chameleon') ? `
        <div class="st-color-row">
          <span class="st-note">${s.primaryFinish === 'chameleon' ? 'Flip sheen:' : 'Pearl tint:'}</span>
          <input type="color" id="inp-pearl-col" value="${esc(s.pearlColor || '#ffffff')}">
          <span class="st-hex">${esc((s.pearlColor || '#ffffff').toUpperCase())}</span>
        </div>
        <div class="st-slider-row">
          <div class="st-slider-head"><span>Effect Intensity</span><span>${Math.round(s.pearlStrength * 100)}%</span></div>
          <input type="range" id="rng-pearl-str" min="0" max="1" step="0.05" value="${s.pearlStrength}">
        </div>` : ''}
    </div>

    <div class="st-sec">
      <div class="st-sec-h"><h3>Trim, Chrome &amp; Two-Tone</h3></div>
      <div class="st-chips">
        ${[['stock', 'Factory Trim'], ['blackout', 'Gloss Blackout'], ['satin', 'Satin Black'], ['gold', 'Brushed Gold'], ['custom', 'Custom']].map(([k, l]) =>
          `<button type="button" class="st-chip${s.trimMode === k ? ' is-on' : ''}" data-trim="${k}">${l}</button>`).join('')}
      </div>
      ${s.trimMode === 'custom' ? `<div class="st-color-row"><input type="color" id="inp-trim-col" value="${esc(s.trimColor)}"><span class="st-hex">${esc(s.trimColor.toUpperCase())}</span></div>` : ''}
      ${z.secondary > 0 ? `
        <div class="st-slot-box">
          <div class="st-slot-top"><span>Secondary Paint</span><span class="st-tag is-on">${z.secondary}</span></div>
          ${swatchGridHtml('secondary', s.secondaryColor)}
        </div>` : ''}
    </div>

    ${matsHtml}`;
}

function renderTilePicker(slotObj, namesMap, filterType = '', maxTiles = 27) {
  const car = app.car;
  const cur = Object.prototype.hasOwnProperty.call(app.picks, slotObj.slot) ? (app.picks[slotObj.slot] || '') : '';
  const all = slotObj.options.map((p, i) => ({
    p,
    name: namesMap?.[p] || `Option ${i + 1}`,
    has3d: !!(car.gv.mods?.[p]?.pieces?.length || car.gv.decals?.[p] || Object.values(car.gv.tiers.web.pieces).some(x => x.part === p)),
  }));
  const with3d = all.filter(o => o.has3d);
  const shownList = filterType ? with3d.filter(o => (app.modCats.get(car.hash)?.groups?.[o.p] || '').replace(/^uni_.*/, 'uni') === filterType || o.p === cur) : (with3d.length ? with3d : all);

  if (!with3d.length) {
    return `<select class="st-select" data-slot-pick="${esc(slotObj.slot)}">
      <option value=""${!cur ? ' selected' : ''}>Stock</option>
      ${all.map(o => `<option value="${esc(o.p)}"${o.p === cur ? ' selected' : ''}>${esc(o.name)} (Save only)</option>`).join('')}
    </select>`;
  }

  return `
    <div class="st-tile-grid">
      <button type="button" class="st-part-tile${!cur ? ' is-on' : ''}" data-tile-pick="${esc(slotObj.slot)}|">
        <span class="st-part-thumb">STOCK</span>
        <span class="st-part-nm">Stock</span>
      </button>
      ${shownList.slice(0, maxTiles).map(o => `
        <button type="button" class="st-part-tile${o.p === cur ? ' is-on' : ''}" data-tile-pick="${esc(slotObj.slot)}|${esc(o.p)}" title="${esc(o.name)}">
          <span class="st-part-thumb"><img data-th-key="${esc(car.hash)}|part|${esc(o.p)}" alt=""></span>
          <span class="st-part-nm">${esc(o.name)}</span>
        </button>`).join('')}
    </div>
    ${shownList.length > maxTiles ? `<select class="st-select" data-slot-pick="${esc(slotObj.slot)}">
      <option value=""${!cur ? ' selected' : ''}>All ${shownList.length} options (Dropdown)…</option>
      ${shownList.map(o => `<option value="${esc(o.p)}"${o.p === cur ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}
    </select>` : ''}`;
}

function renderWheelsTab(panel, car) {
  const s = app.ctl.state;
  const modCat = app.modCats.get(car.hash);
  const {byHash} = buildSlotIndex(car.gv, modCat);
  const rimSlot = byHash.get(joaat('rims')) || byHash.get('rims');
  const tyreSlot = byHash.get(joaat('tyres')) || byHash.get('tyres');
  const z = app.ctl.getZoneCounts();

  let rimFilterHtml = '';
  if (rimSlot) {
    const typesPresent = WHEEL_TYPES.filter(([k]) => rimSlot.options.some(p => (modCat?.groups?.[p] || '').replace(/^uni_.*/, 'uni') === k));
    if (typesPresent.length > 1) {
      rimFilterHtml = `<select class="st-select" id="sel-wt-filter">
        <option value="">All Wheel Categories</option>
        ${typesPresent.map(([k, lbl]) => `<option value="${k}"${k === app.wtFilter ? ' selected' : ''}>${esc(lbl)}</option>`).join('')}
      </select>`;
    }
  }

  panel.innerHTML = `
    <div class="st-sec">
      <div class="st-sec-h"><h3>Wheels &amp; Rims (3D Preview)</h3><span class="st-tag is-on">${z.rims || 0} rim meshes</span></div>
      ${rimFilterHtml}
      ${rimSlot ? renderTilePicker(rimSlot, modCat?.names, app.wtFilter, 24) : '<p class="st-note">Fixed factory wheels. Use <b>Merge</b> tab to swap 3D wheels from any other car.</p>'}
      ${tyreSlot ? `<select class="st-select" data-slot-pick="${esc(tyreSlot.slot)}">
        <option value=""${!app.picks[tyreSlot.slot] ? ' selected' : ''}>Stock Tires</option>
        ${tyreSlot.options.map((p, i) => `<option value="${esc(p)}"${app.picks[tyreSlot.slot] === p ? ' selected' : ''}>${esc(modCat?.names?.[p] || `Tire ${i + 1}`)}</option>`).join('')}
      </select>` : ''}
    </div>

    <div class="st-sec">
      <div class="st-sec-h"><h3>Rim Paint, Finish &amp; Tires</h3></div>
      ${swatchGridHtml('rim', s.rimColor, ['#0e0f13', '#c8ced9', '#f1f4fa', '#d4a64a', '#9c6f44', '#b91c1c', '#2563eb'])}
      <div class="st-color-row">
        <input type="color" id="inp-rim-col" value="${esc(s.rimColor || '#c8ced9')}">
        <span class="st-hex">${esc(s.rimColor ? s.rimColor.toUpperCase() : 'STOCK')}</span>
        <button type="button" class="st-act-btn is-small" data-act="reset-rim">Stock</button>
      </div>
      <div class="st-chips">
        ${[['stock', 'Factory'], ['gloss', 'Gloss'], ['metallic', 'Alloy'], ['chrome', 'Chrome'], ['matte', 'Matte']].map(([k, l]) =>
          `<button type="button" class="st-chip${s.rimFinish === k ? ' is-on' : ''}" data-finish-rim="${k}">${l}</button>`).join('')}
        ${[['stock', 'Stock Rubber'], ['matte', 'Matte Tire'], ['wet', 'Wet Shine']].map(([k, l]) =>
          `<button type="button" class="st-chip${s.tireMode === k ? ' is-on' : ''}" data-tire="${k}">${l}</button>`).join('')}
      </div>
    </div>

    <div class="st-sec">
      <div class="st-sec-h"><h3>Stance, Fitment &amp; Wheel Size</h3>
        <button type="button" class="st-act-btn is-small" data-act="reset-stance">Reset</button></div>
      <div class="st-slider-row">
        <div class="st-slider-head"><span>Wheel Size</span><span>${Math.round(s.wheelScale * 100)}%</span></div>
        <input type="range" id="rng-wscale" min="0.82" max="1.26" step="0.01" value="${s.wheelScale}">
      </div>
      <div class="st-slider-row">
        <div class="st-slider-head"><span>Suspension Ride Height</span><span>${(s.rideHeight * 100).toFixed(1)} cm</span></div>
        <input type="range" id="rng-ride" min="-0.07" max="0.09" step="0.005" value="${s.rideHeight}">
      </div>
      <div class="st-slider-row">
        <div class="st-slider-head"><span>Track Width / Wheel Offset</span><span>${(s.trackOffset * 100).toFixed(1)} cm</span></div>
        <input type="range" id="rng-track" min="-0.03" max="0.07" step="0.005" value="${s.trackOffset}">
      </div>
      <div class="st-slider-row">
        <div class="st-slider-head"><span>Negative Camber</span><span>-${s.camber.toFixed(1)}°</span></div>
        <input type="range" id="rng-camber" min="0" max="10" step="0.5" value="${s.camber}">
      </div>
    </div>`;
}

function renderPartsTab(panel, car) {
  const s = app.ctl.state;
  const modCat = app.modCats.get(car.hash);
  const {byHash} = buildSlotIndex(car.gv, modCat);
  const z = app.ctl.getZoneCounts();

  const skip = new Set(['rims', 'tyres', 'wheel_rim_size', 'livery', 'plate_front_rear', 'plate_base', 'plate_position',
    'respray_wheel_brake_caliper', 'light_tint_front', 'exhaust_vfx', 'engine', 'transmission', 'boost']);
  const allSlots = [...byHash.values()].filter(sl => !skip.has(sl.slot) && !sl.slot.startsWith('respray_'));

  const groupFor = sl => PART_GROUPS.find(([, , keys]) => keys.includes(sl.slot) || keys.includes(sl.hash))?.[0] || 'other';
  const grouped = [...PART_GROUPS, ['other', 'Other Parts', []]].map(([gk, gLabel]) => {
    const list = allSlots.filter(sl => groupFor(sl) === gk);
    if (!list.length) return '';
    return `
      <div class="st-sec" data-part-group="${gk}">
        <div class="st-sec-h"><h3>${esc(gLabel)}</h3><span class="st-tag">${list.length} slot(s)</span></div>
        ${list.map(sl => {
          const cur = Object.prototype.hasOwnProperty.call(app.picks, sl.slot) ? (app.picks[sl.slot] || '') : '';
          return `
            <div class="st-slot-box" data-cam-hint="${CAMERA_BY_GROUP[gk] || 'hero'}">
              <div class="st-slot-top">
                <span>${esc(sl.label)}</span>
                ${cur ? '<span class="st-tag is-on">Modified</span>' : ''}
              </div>
              ${renderTilePicker(sl, modCat?.names, '', 18)}
            </div>`;
        }).join('')}
      </div>`;
  }).join('');

  panel.innerHTML = `
    <div class="st-sec">
      <div class="st-sec-h"><h3>Mirrors Look &amp; Exhaust Finish</h3><span class="st-tag">${z.mirrors || 0} mirrors</span></div>
      <div class="st-chips">
        ${[['stock', 'Stock Mirrors'], ['match', 'Body Match'], ['carbon', 'Carbon'], ['black', 'Gloss Black'], ['chrome', 'Chrome'], ['custom', 'Custom']].map(([k, l]) =>
          `<button type="button" class="st-chip${s.mirrorMode === k ? ' is-on' : ''}" data-mirror="${k}">${l}</button>`).join('')}
      </div>
      ${s.mirrorMode === 'custom' ? `<div class="st-color-row"><input type="color" id="inp-mirror-col" value="${esc(s.mirrorColor)}"><span class="st-hex">${esc(s.mirrorColor.toUpperCase())}</span></div>` : ''}
      <div class="st-chips">
        ${[['stock', 'Stock Exhaust'], ['chrome', 'Chrome Tips'], ['burnt', 'Burnt Ti'], ['black', 'Matte Black'], ['gold', 'Gold Tips']].map(([k, l]) =>
          `<button type="button" class="st-chip${s.exhaustMode === k ? ' is-on' : ''}" data-exhaust="${k}">${l}</button>`).join('')}
      </div>
    </div>
    ${grouped || '<div class="st-sec"><p class="st-note">No factory body mod slots on this model — click any part directly on the 3D car to customize its paint/material, or use <b>Merge</b>!</p></div>'}`;
}

function renderLightsTab(panel) {
  const s = app.ctl.state;
  const z = app.ctl.getZoneCounts();
  const customPct = s.windowTintCustom != null ? Math.round(s.windowTintCustom * 100) : [0, 30, 55, 75, 92][s.windowTint];

  panel.innerHTML = `
    <div class="st-sec">
      <div class="st-sec-h"><h3>Window Tint</h3><span class="st-tag is-on">${z.glass || 0} panes</span></div>
      <div class="st-chips">
        ${TINT_NAMES.map((t, i) => `<button type="button" class="st-chip${s.windowTintCustom == null && s.windowTint === i ? ' is-on' : ''}" data-tint="${i}">${t}</button>`).join('')}
      </div>
      <div class="st-slider-row">
        <div class="st-slider-head"><span>Fine Tint Darkness</span><span>${customPct}%</span></div>
        <input type="range" id="rng-tint" min="0" max="0.98" step="0.02" value="${s.windowTintCustom ?? [0, 0.3, 0.55, 0.75, 0.9][s.windowTint]}">
      </div>
    </div>

    <div class="st-sec">
      <div class="st-sec-h"><h3>Headlights &amp; Lamps</h3><span class="st-tag">${z.lamps || 0} lamps</span></div>
      <div class="st-chips">
        <button type="button" class="st-chip${s.headlightsOn ? ' is-on' : ''}" data-act="toggle-headlights">${s.headlightsOn ? 'Headlights: ON' : 'Headlights: OFF'}</button>
        ${Object.entries(LAMP_TINTS).map(([k, v]) => `<button type="button" class="st-chip${s.lampTint === k ? ' is-on' : ''}" data-lamp="${k}">${esc(v.label)}</button>`).join('')}
      </div>
    </div>

    <div class="st-sec">
      <div class="st-sec-h"><h3>Underglow Neon Kit</h3></div>
      <div class="st-chips">
        <button type="button" class="st-chip${s.underglowOn ? ' is-on' : ''}" data-act="toggle-underglow">${s.underglowOn ? 'Neon: ON' : 'Neon: OFF'}</button>
      </div>
      ${swatchGridHtml('underglow', s.underglowColor, ['#ff3da8', '#00e5ff', '#8b5cf6', '#22c55e', '#facc15', '#ef4444', '#ffffff'])}
      <div class="st-color-row">
        <input type="color" id="inp-neon-col" value="${esc(s.underglowColor)}">
        <span class="st-hex">${esc(s.underglowColor.toUpperCase())}</span>
      </div>
      <div class="st-slider-row">
        <div class="st-slider-head"><span>Neon Brightness</span><span>${Math.round(s.underglowIntensity * 100)}%</span></div>
        <input type="range" id="rng-neon-int" min="0.2" max="1.8" step="0.05" value="${s.underglowIntensity}">
      </div>
    </div>`;
}

function renderLiveriesTab(panel, car) {
  const modCat = app.modCats.get(car.hash);
  const {byHash} = buildSlotIndex(car.gv, modCat);
  const livSlot = byHash.get(joaat('livery')) || byHash.get('livery');
  const plateSlots = ['plate_front_rear', 'plate_base', 'plate_position'].map(n => byHash.get(joaat(n))).filter(Boolean);

  panel.innerHTML = `
    <div class="st-sec">
      <div class="st-sec-h"><h3>Liveries &amp; Decals</h3></div>
      ${livSlot ? `
        <div class="st-tile-grid">
          <button type="button" class="st-part-tile${!app.picks[livSlot.slot] ? ' is-on' : ''}" data-quick-liv="${esc(livSlot.slot)}|">
            <span class="st-part-thumb">CLEAN</span>
            <span class="st-part-nm">No Livery</span>
          </button>
          ${livSlot.options.slice(0, 24).map((p, i) => `
            <button type="button" class="st-part-tile${app.picks[livSlot.slot] === p ? ' is-on' : ''}" data-quick-liv="${esc(livSlot.slot)}|${esc(p)}">
              <span class="st-part-thumb"><img data-th-key="${esc(car.hash)}|livery|${esc(p)}" alt=""></span>
              <span class="st-part-nm">${esc(modCat?.names?.[p] || `Livery ${i + 1}`)}</span>
            </button>`).join('')}
        </div>`
        : '<p class="st-note">No factory livery slot found for this vehicle.</p>'}
    </div>

    ${plateSlots.length ? `<div class="st-sec">
      <div class="st-sec-h"><h3>License Plate Style</h3></div>
      ${plateSlots.map(sl => `
        <div class="st-slot-box">
          <div class="st-slot-top"><span>${esc(sl.label)}</span></div>
          <select class="st-select" data-slot-pick="${esc(sl.slot)}">
            <option value="">Stock</option>
            ${sl.options.map((p, i) => `<option value="${esc(p)}"${app.picks[sl.slot] === p ? ' selected' : ''}>${esc(modCat?.names?.[p] || `Style ${i + 1}`)}</option>`).join('')}
          </select>
        </div>`).join('')}
    </div>` : ''}`;
}

async function renderMergeTab(panel, car) {
  const donors = app.vehicles.filter(v => v.hash !== car.hash && (Object.keys(v.gv.mods || {}).length || donorKits(v.gv).length));
  if (!app.donorHash || app.donorHash === car.hash) app.donorHash = donors[0]?.hash || '';
  const donor = app.byHash.get(app.donorHash);

  const activeHtml = app.merges.length ? app.merges.map((m, i) => {
    const d = app.byHash.get(m.from);
    return `<div class="st-merge-row">
      <span><b>${esc(d?.name || m.from)}</b> · ${esc(m.kit != null ? `Emergency Kit ${m.kit}` : `${m.slot}`)}</span>
      <button type="button" class="st-act-btn is-small" data-drop-merge="${i}">Remove</button>
    </div>`;
  }).join('') : '<p class="st-note">No cross-car parts merged yet.</p>';

  panel.innerHTML = `
    <div class="st-sec">
      <div class="st-sec-h"><h3>Merged Donor Parts (${app.merges.length})</h3>
        ${app.merges.length ? '<button type="button" class="st-act-btn is-small" data-act="clear-merges">Clear All</button>' : ''}</div>
      ${activeHtml}
    </div>

    <div class="st-sec">
      <div class="st-sec-h"><h3>Swap Any Part From Any Donor Car</h3></div>
      <select class="st-select" id="sel-donor">
        ${donors.map(d => `<option value="${esc(d.hash)}"${d.hash === app.donorHash ? ' selected' : ''}>${esc(d.name)} (${Object.keys(d.gv.mods || {}).length} parts)</option>`).join('')}
      </select>
      <div id="merge-donor-slots"><p class="st-note">Loading donor parts…</p></div>
    </div>`;

  if (!donor) return;
  const hostBox = $('#merge-donor-slots', panel);
  if (!hostBox) return;

  const [donorModCat, swapData] = await Promise.all([
    ensureModCat(donor.hash),
    ensurePartSwap(car.hash, donor.hash).catch(() => null),
  ]);

  const gradeByPart = new Map();
  for (const p of (swapData?.parts || [])) gradeByPart.set(p.part, p);

  const dSlots = donorSlots(donor.gv);
  const kits = donorKits(donor.gv);
  const kitHtml = kits.map(k => {
    const on = app.merges.some(m => m.from === donor.hash && String(m.kit) === String(k.cfg));
    return `<div class="st-merge-row">
      <span>Emergency Kit ${esc(k.cfg)} (${k.pieces.length} pieces)</span>
      <button type="button" class="st-act-btn is-small${on ? ' is-active' : ''}" data-merge-kit="${esc(donor.hash)}|${esc(k.cfg)}">${on ? 'Fitted ✓' : 'Fit Kit'}</button>
    </div>`;
  }).join('');

  const slotHtml = dSlots.map(sl => {
    const opts = sl.parts.slice(0, 18);
    return `<div class="st-slot-box">
      <div class="st-slot-top"><span>${esc(sl.name)}</span><span class="st-tag">${sl.parts.length}</span></div>
      <div class="st-tile-grid">
        ${opts.map((p, idx) => {
          const g = gradeByPart.get(p);
          const nm = donorModCat?.names?.[p] || g?.name || `Part ${idx + 1}`;
          const on = app.merges.some(m => m.from === donor.hash && m.part === p);
          return `<button type="button" class="st-part-tile${on ? ' is-on' : ''}" data-merge-part="${esc(donor.hash)}|${esc(sl.slot)}|${esc(p)}" title="${esc(nm)}${g ? ` (${g.grade})` : ''}">
            <span class="st-part-thumb"><img data-th-key="${esc(donor.hash)}|part|${esc(p)}" alt=""></span>
            <span class="st-part-nm">${esc(nm)}</span>
          </button>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');

  hostBox.innerHTML = `${kitHtml}${slotHtml || '<p class="st-note">No 3D donor pieces available on this car.</p>'}`;
  applyPanelSearch();
  observeThumbs();
}

function renderCarGrid() {
  const grid = $('#car-picker-grid');
  if (!grid) return;
  const q = ($('#inp-car-search')?.value || '').trim().toLowerCase();
  const filt = $('#sel-car-filter')?.value || 'all';
  const list = app.vehicles.filter(v => {
    if (filt === 'mods' && v.modCount === 0) return false;
    if (filt === 'emergency' && !v.emergency) return false;
    if (filt === 'stock' && v.modCount > 0) return false;
    if (!q) return true;
    return v.name.toLowerCase().includes(q) || v.id.toLowerCase().includes(q) || v.make.toLowerCase().includes(q) || v.hash.includes(q);
  });

  grid.innerHTML = list.map(v => `
    <button type="button" class="st-car-card${app.car?.hash === v.hash ? ' is-on' : ''}" data-pick-car="${esc(v.hash)}">
      ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy">` : ''}
      <span class="st-car-card-nm">${esc(v.name)}</span>
      <span class="st-car-card-sub">${esc(v.make ? v.make + ' · ' : '')}${v.modCount} parts${v.emergency ? ' · Emergency' : ''}</span>
    </button>`).join('');
}

async function openSaveBridgeModal() {
  const dlg = $('#dlg-save');
  const body = $('#save-bridge-body');
  dlg.showModal();
  body.innerHTML = '<div class="st-inline-loading" role="status"><span class="st-loading-spinner" aria-hidden="true"></span><span>Checking loaded saves in Save Garage…</span></div>';

  const nMod = Object.keys(app.picks).length + app.merges.filter(m => m.part).length;
  if (!nMod) {
    body.innerHTML = `<p class="st-note">You haven’t changed any mod slots or donor parts yet (paint &amp; stance are live 3D studio previews; rims, mirrors, bumpers, spoilers, hoods, exhausts, and liveries write to saves).</p>`;
    return;
  }

  try {
    const st = await fetchJson('/api/state');
    const slots = st?.slots || [];
    if (!slots.length) {
      body.innerHTML = '<p class="st-note">No save is open in Save Garage right now. Open your PS5/Xbox/PC save in the main Save Garage tab first, or use <b>Export</b> to save this build JSON.</p>';
      return;
    }

    const gar = await fetchJson(`/api/garage?file=${encodeURIComponent(slots[0].file)}`);
    const matching = (gar?.vehicles || []).filter(v => v.modEdit && (!app.car || v.model === app.car.hash));
    const allEditable = (gar?.vehicles || []).filter(v => v.modEdit);
    const targets = matching.length ? matching : allEditable;

    if (!targets.length) {
      body.innerHTML = '<p class="st-note">Your open save has no parked cars with editable mod records yet.</p>';
      return;
    }

    body.innerHTML = `
      <p class="st-note">Select a parked car in <b>${esc(slots[0].label || slots[0].file)}</b> to stage your <b>${nMod}</b> part change(s):</p>
      <select class="st-select" id="sel-bridge-car">
        ${targets.map(v => `<option value="${esc(v.key)}">${esc(v.label || v.model)} (${esc(v.garage || 'Garage')})</option>`).join('')}
      </select>
      <button type="button" class="st-cta" id="btn-bridge-apply">Stage Into Save Garage Draft</button>
      <p class="st-note">Switch to Save Garage and refresh / click <b>Keep them</b> to write to your save.</p>`;

    $('#btn-bridge-apply', body)?.addEventListener('click', () => {
      const carKey = $('#sel-bridge-car', body).value;
      const dKey = slots[0].draftKey;
      const store = JSON.parse(localStorage.getItem('save-garage-drafts') || '{}');
      const rec = store[dKey] || {at: Date.now() / 1000, draft: {}};
      const d = rec.draft || (rec.draft = {});
      d.garage ||= {add: {}, give: {}, plates: {}, upgrades: {}, remove: {}, replace: {}, untag: {}, untrack: {}, moves: [], specs: {}, trunks: {}, exp: true, seq: 0, mods: {}, swaps: {}, mm: {}, sirens: {}, owners: {}, shared: {}, modsForce: {}};
      d.garage.exp = true;
      d.garage.mods ||= {};
      d.garage.swaps ||= {};
      if (Object.keys(app.picks).length) d.garage.mods[carKey] = {...(d.garage.mods[carKey] || {}), ...app.picks};
      for (const m of app.merges) {
        if (m.part) {
          d.garage.swaps[carKey] ||= {};
          d.garage.swaps[carKey][m.slot] = {part: m.part, from: m.from};
        }
      }
      rec.at = Date.now() / 1000;
      store[dKey] = rec;
      localStorage.setItem('save-garage-drafts', JSON.stringify(store));
      toast('Staged build into Save Garage draft! Refresh Save Garage tab.');
      dlg.close();
    });
  } catch (e) {
    body.innerHTML = `<p class="st-note">Could not connect to Save Garage backend (${esc(e.message)}).</p>`;
    toast(`Couldn't check Save Garage saves: ${e.message || e}`, 'error');
  }
}

function toggleHud(hide) {
  app.hudHidden = hide;
  $('.st-top').hidden = hide;
  $('.st-rail').hidden = hide;
  $('.st-cam-bar').hidden = hide;
  $('#st-dock').hidden = hide;
  $('#btn-show-hud').hidden = !hide;
}

function exportBuildJson() {
  try {
    const data = {studio: 'save-garage-car-studio/2', car: app.car?.hash, name: app.car?.name, cfg: app.cfg, picks: app.picks, merges: app.merges, visuals: app.ctl?.state};
    const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = `${(app.car?.id || 'car')}-studio-build.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Build exported as JSON.');
  } catch (e) {
    toast(`Couldn't export the build: ${e.message || e}`, 'error');
  }
}

async function importBuildJson(file) {
  const data = JSON.parse(await file.text());
  if (data.car && app.byHash.has(data.car)) await selectVehicle(data.car, true);
  if (data.cfg && app.car?.gv?.configs?.[data.cfg]) {
    app.cfg = String(data.cfg);
    $('#sel-config').value = app.cfg;
  }
  app.picks = data.picks || {};
  app.merges = Array.isArray(data.merges) ? data.merges : [];
  if (data.visuals) app.ctl.updateState(data.visuals);
  syncQuickButtons();
  renderPanel();
  await reloadCar(false);
  toast('Imported studio build.');
}

function bindGlobalEvents() {
  $('#btn-car-picker').addEventListener('click', () => {
    renderCarGrid();
    $('#dlg-cars').showModal();
    $('#inp-car-search').focus();
  });
  $('#btn-close-cars').addEventListener('click', () => $('#dlg-cars').close());
  $('#inp-car-search').addEventListener('input', renderCarGrid);
  $('#sel-car-filter').addEventListener('change', renderCarGrid);
  $('#st-control-search').addEventListener('input', e => {
    const targetTab = tabForSearch(e.target.value);
    if (targetTab && targetTab !== app.tab) {
      app.tab = targetTab;
      $$('.st-tab').forEach(button => {
        const active = button.dataset.tab === targetTab;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-selected', String(active));
      });
      renderPanel();
    } else {
      applyPanelSearch();
    }
  });
  $('#car-picker-grid').addEventListener('click', async e => {
    const b = e.target.closest('[data-pick-car]');
    if (!b) return;
    $('#dlg-cars').close();
    b.disabled = true;
    b.classList.add('is-loading');
    await selectVehicle(b.dataset.pickCar);
  });

  $('#sel-config').addEventListener('change', async e => {
    app.cfg = e.target.value;
    app.picks = {};
    renderPanel();
    await reloadCar(false);
  });
  $('#sel-quality').addEventListener('change', async e => {
    app.quality = e.target.value;
    window.Q3?.()?.set?.(app.quality);
    app.ctl.setQuality(app.quality);
    await reloadCar(true);
  });
  $('#chk-autofocus').addEventListener('change', e => { app.autoFocus = e.target.checked; });

  // Hold to compare stock vs custom
  const cmpBtn = $('#btn-compare');
  cmpBtn.addEventListener('pointerdown', () => { app.ctl.setCompareStock(true); cmpBtn.classList.add('is-active'); });
  const endCmp = () => { if (app.ctl.compareStock) { app.ctl.setCompareStock(false); cmpBtn.classList.remove('is-active'); } };
  cmpBtn.addEventListener('pointerup', endCmp);
  cmpBtn.addEventListener('pointerleave', endCmp);

  $('#btn-hide-hud').addEventListener('click', () => toggleHud(true));
  $('#btn-show-hud').addEventListener('click', () => toggleHud(false));
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      $('#st-control-search').focus();
      return;
    }
    if (e.key.toLowerCase() === 'h' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      toggleHud(!app.hudHidden);
    }
  });

  $('#btn-spin').addEventListener('click', () => {
    const next = !app.ctl.spin;
    app.ctl.setSpin(next);
    $('#btn-spin').setAttribute('aria-pressed', String(next));
  });
  $('#btn-headlights').addEventListener('click', () => {
    app.ctl.updateState({headlightsOn: !app.ctl.state.headlightsOn});
    syncQuickButtons();
    if (app.tab === 'lights') renderPanel();
  });
  $('#btn-underglow-quick').addEventListener('click', () => {
    app.ctl.updateState({underglowOn: !app.ctl.state.underglowOn});
    syncQuickButtons();
    if (app.tab === 'lights') renderPanel();
  });
  $('#btn-stage-cycle').addEventListener('click', () => {
    const i = STAGE_ORDER.indexOf(app.ctl.state.stage);
    const next = STAGE_ORDER[(i + 1) % STAGE_ORDER.length];
    app.ctl.updateState({stage: next});
    syncQuickButtons();
    toast(`Stage: ${STAGES[next].label}`);
  });
  $('#btn-sirens').addEventListener('click', () => {
    const next = !app.ctl.sirens?.on;
    app.ctl.setSirens(next);
    $('#btn-sirens').setAttribute('aria-pressed', String(next));
  });
  $('#btn-wireframe').addEventListener('click', () => {
    app.ctl.updateState({wireframe: !app.ctl.state.wireframe});
    syncQuickButtons();
  });
  $('#btn-reset-all').addEventListener('click', async () => {
    app.picks = {};
    app.merges = [];
    app.inspected = null;
    renderInspectCard();
    resetVisualState(true);
    await reloadCar(false);
    toast('Reset to factory stock.');
  });
  $('#btn-open-doors').addEventListener('click', () => { app.ctl.updateState({openDoors: !app.ctl.state.openDoors}); syncQuickButtons(); });
  $('#btn-open-hood').addEventListener('click', () => { app.ctl.updateState({openHood: !app.ctl.state.openHood}); syncQuickButtons(); });
  $('#btn-open-trunk').addEventListener('click', () => { app.ctl.updateState({openTrunk: !app.ctl.state.openTrunk}); syncQuickButtons(); });
  $('#btn-solo-foreign').addEventListener('click', () => { app.ctl.mmSolo(!app.ctl.state.soloForeign); syncQuickButtons(); });

  $('#btn-inspect-clear').addEventListener('click', () => {
    app.inspected = null;
    app.ctl._clearHighlight();
    app.ctl.viewer.render();
    renderInspectCard();
  });

  // Live direct material editor inside dock inspect card
  const icCard = $('#st-inspect-card');
  icCard.addEventListener('input', e => {
    const uuid = e.target.dataset.inspectUuid;
    if (!uuid) return;
    app.ctl.setMaterialOverride(uuid, {color: e.target.value});
    e.target.nextElementSibling.textContent = e.target.value.toUpperCase();
  });
  icCard.addEventListener('click', e => {
    const fin = e.target.closest('[data-inspect-fin]');
    if (fin) {
      app.ctl.setMaterialOverride(fin.dataset.uuid, {finish: fin.dataset.inspectFin});
      renderInspectCard();
      renderPanel();
      return;
    }
    const rst = e.target.closest('[data-act="inspect-reset"]');
    if (rst) {
      app.ctl.setMaterialOverride(rst.dataset.uuid, null);
      renderInspectCard();
      renderPanel();
    }
  });

  $$('.st-cam').forEach(b => b.addEventListener('click', () => {
    $$('.st-cam').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active');
    app.ctl.setCameraPreset(b.dataset.cam);
  }));

  $$('.st-tab').forEach(b => b.addEventListener('click', () => {
    $$('.st-tab').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active');
    $$('.st-tab').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    app.tab = b.dataset.tab;
    renderPanel();
  }));

  $('#btn-photo').addEventListener('click', () => {
    try {
      app.ctl.capturePng(`${app.car?.id || 'gta6'}-studio.png`);
      toast('Studio screenshot saved as PNG.');
    } catch (err) {
      toast(`Couldn't save the screenshot: ${err.message || err}`, 'error');
    }
  });
  $('#btn-export-build').addEventListener('click', exportBuildJson);
  $('#btn-import-build').addEventListener('click', () => $('#file-import').click());
  $('#file-import').addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (f) {
      const btn = $('#btn-import-build');
      btn.disabled = true;
      btn.classList.add('is-busy');
      toast('Importing studio build…', 'info');
      try {
        await importBuildJson(f);
      } catch (err) {
        toast(`Couldn't import that build: ${err.message || err}`, 'error');
      } finally {
        btn.disabled = false;
        btn.classList.remove('is-busy');
      }
    }
    e.target.value = '';
  });
  $('#btn-send-save').addEventListener('click', openSaveBridgeModal);
  $('#btn-close-save').addEventListener('click', () => $('#dlg-save').close());

  const panel = $('#st-panel');
  panel.addEventListener('click', async e => {
    const matRow = e.target.closest('[data-pick-mat]');
    if (matRow) {
      const m = app.materials.find(x => x.uuid === matRow.dataset.pickMat);
      if (m) {
        app.inspected = {mesh: m.meshes[0] || m.category, material: m.label, matUuid: m.uuid, matColor: m.color, slotLabel: m.category};
        renderInspectCard();
      }
      return;
    }

    const tp = e.target.closest('[data-tile-pick]');
    if (tp) {
      const [sl, part] = tp.dataset.tilePick.split('|');
      if (part) app.picks[sl] = part; else delete app.picks[sl];
      const hint = tp.closest('[data-cam-hint]')?.dataset.camHint;
      if (app.autoFocus && hint) app.ctl.setCameraPreset(hint);
      await reloadCar(true);
      renderPanel();
      return;
    }

    const sw = e.target.closest('[data-sw-bucket]');
    if (sw) {
      const b = sw.dataset.swBucket, c = sw.dataset.color;
      if (b === 'primary') app.ctl.updateState({primaryColor: c});
      else if (b === 'secondary') app.ctl.updateState({secondaryColor: c});
      else if (b === 'rim') app.ctl.updateState({rimColor: c});
      else if (b === 'underglow') app.ctl.updateState({underglowColor: c, underglowOn: true});
      syncQuickButtons();
      renderPanel();
      return;
    }

    const finP = e.target.closest('[data-finish-prim]');
    if (finP) { app.ctl.updateState({primaryFinish: finP.dataset.finishPrim}); renderPanel(); return; }
    const finR = e.target.closest('[data-finish-rim]');
    if (finR) { app.ctl.updateState({rimFinish: finR.dataset.finishRim}); renderPanel(); return; }
    const mir = e.target.closest('[data-mirror]');
    if (mir) { app.ctl.updateState({mirrorMode: mir.dataset.mirror}); if (app.autoFocus) app.ctl.setCameraPreset('mirrors'); renderPanel(); return; }
    const exh = e.target.closest('[data-exhaust]');
    if (exh) { app.ctl.updateState({exhaustMode: exh.dataset.exhaust}); if (app.autoFocus) app.ctl.setCameraPreset('rear'); renderPanel(); return; }
    const trm = e.target.closest('[data-trim]');
    if (trm) { app.ctl.updateState({trimMode: trm.dataset.trim}); renderPanel(); return; }
    const tir = e.target.closest('[data-tire]');
    if (tir) { app.ctl.updateState({tireMode: tir.dataset.tire}); renderPanel(); return; }
    const tnt = e.target.closest('[data-tint]');
    if (tnt) { app.ctl.updateState({windowTint: Number(tnt.dataset.tint), windowTintCustom: null}); renderPanel(); return; }
    const lmp = e.target.closest('[data-lamp]');
    if (lmp) { app.ctl.updateState({lampTint: lmp.dataset.lamp}); renderPanel(); return; }

    const ql = e.target.closest('[data-quick-liv]');
    if (ql) {
      const [sl, part] = ql.dataset.quickLiv.split('|');
      if (part) app.picks[sl] = part; else delete app.picks[sl];
      await reloadCar(true);
      renderPanel();
      return;
    }

    const mk = e.target.closest('[data-merge-kit]');
    if (mk) {
      const [from, kit] = mk.dataset.mergeKit.split('|');
      const idx = app.merges.findIndex(m => m.from === from && String(m.kit) === kit);
      if (idx >= 0) app.merges.splice(idx, 1); else app.merges.push({from, kit});
      renderPanel();
      await reloadCar(true);
      return;
    }

    const mp = e.target.closest('[data-merge-part]');
    if (mp) {
      const [from, slot, part] = mp.dataset.mergePart.split('|');
      const idx = app.merges.findIndex(m => m.from === from && m.part === part);
      if (idx >= 0) app.merges.splice(idx, 1);
      else {
        app.merges = app.merges.filter(m => m.slot !== slot);
        app.merges.push({from, slot, part});
      }
      renderPanel();
      await reloadCar(true);
      return;
    }

    const dm = e.target.closest('[data-drop-merge]');
    if (dm) {
      app.merges.splice(Number(dm.dataset.dropMerge), 1);
      renderPanel();
      await reloadCar(true);
      return;
    }

    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'reset-prim') { app.ctl.updateState({primaryColor: null, primaryFinish: 'gloss'}); renderPanel(); }
    else if (act === 'reset-rim') { app.ctl.updateState({rimColor: null, rimFinish: 'stock'}); renderPanel(); }
    else if (act === 'reset-stance') { app.ctl.updateState({wheelScale: 1.0, rideHeight: 0.0, trackOffset: 0.0, camber: 0.0}); renderPanel(); }
    else if (act === 'toggle-headlights') { app.ctl.updateState({headlightsOn: !app.ctl.state.headlightsOn}); syncQuickButtons(); renderPanel(); }
    else if (act === 'toggle-underglow') { app.ctl.updateState({underglowOn: !app.ctl.state.underglowOn}); syncQuickButtons(); renderPanel(); }
    else if (act === 'clear-merges') { app.merges = []; renderPanel(); await reloadCar(true); }
  });

  const handleLiveInput = e => {
    const id = e.target.id;
    const val = e.target.value;
    if (id === 'inp-prim-col') {
      app.ctl.updateState({primaryColor: val});
      e.target.nextElementSibling.textContent = val.toUpperCase();
    } else if (id === 'inp-pearl-col') {
      app.ctl.updateState({pearlColor: val});
      e.target.nextElementSibling.textContent = val.toUpperCase();
    } else if (id === 'rng-pearl-str') {
      app.ctl.updateState({pearlStrength: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `${Math.round(val * 100)}%`;
    } else if (id === 'inp-trim-col') {
      app.ctl.updateState({trimColor: val, trimMode: 'custom'});
      e.target.nextElementSibling.textContent = val.toUpperCase();
    } else if (id === 'inp-rim-col') {
      app.ctl.updateState({rimColor: val});
      e.target.nextElementSibling.textContent = val.toUpperCase();
    } else if (id === 'inp-mirror-col') {
      app.ctl.updateState({mirrorColor: val, mirrorMode: 'custom'});
      e.target.nextElementSibling.textContent = val.toUpperCase();
    } else if (id === 'inp-neon-col') {
      app.ctl.updateState({underglowColor: val, underglowOn: true});
      syncQuickButtons();
      e.target.nextElementSibling.textContent = val.toUpperCase();
    } else if (id === 'rng-neon-int') {
      app.ctl.updateState({underglowIntensity: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `${Math.round(val * 100)}%`;
    } else if (id === 'rng-tint') {
      app.ctl.updateState({windowTintCustom: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `${Math.round(val * 100)}%`;
    } else if (id === 'rng-wscale') {
      app.ctl.updateState({wheelScale: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `${Math.round(val * 100)}%`;
    } else if (id === 'rng-ride') {
      app.ctl.updateState({rideHeight: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `${(Number(val) * 100).toFixed(1)} cm`;
    } else if (id === 'rng-track') {
      app.ctl.updateState({trackOffset: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `${(Number(val) * 100).toFixed(1)} cm`;
    } else if (id === 'rng-camber') {
      app.ctl.updateState({camber: Number(val)});
      e.target.previousElementSibling.lastElementChild.textContent = `-${Number(val).toFixed(1)}°`;
    }
  };
  panel.addEventListener('input', handleLiveInput);

  panel.addEventListener('change', async e => {
    if (e.target.type === 'range' || e.target.type === 'color') {
      handleLiveInput(e);
      return;
    }
    const slPick = e.target.closest('[data-slot-pick]');
    if (slPick) {
      const slot = slPick.dataset.slotPick;
      if (slPick.value) app.picks[slot] = slPick.value;
      else delete app.picks[slot];
      const hint = slPick.closest('[data-cam-hint]')?.dataset.camHint;
      if (app.autoFocus && hint) app.ctl.setCameraPreset(hint);
      await reloadCar(true);
      renderPanel();
      return;
    }
    if (e.target.id === 'sel-wt-filter') {
      app.wtFilter = e.target.value;
      renderPanel();
    } else if (e.target.id === 'sel-donor') {
      app.donorHash = e.target.value;
      renderPanel();
    }
  });
}

window.__studio = app;
init();
