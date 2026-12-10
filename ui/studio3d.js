// Save Garage Car Studio v2 - Modern AAA 3D Vehicle Configurator Engine
// Features:
// - Custom PMREM studio softbox lightboxes (clean automotive reflections on gloss/metallic/chrome)
// - Reflective turntable plinth with glowing perimeter LED ring & contact shadows
// - 4 Cinematic Stages: Showroom Dark (default), Vice Sunset, Midnight Neon, GTA VI Garage
// - Smooth eased camera preset transitions (Hero, Front, Side, Rear, Wheels, Mirrors, Low, Top)
// - Multi-zone paint & finishes (Gloss, Metallic, Pearlescent, Chameleon, Satin, Matte, Chrome)
// - Click-any-mesh direct material inspector & customizer (recolor/refinish ANY material on any car)
// - Live Stance/Fitment (wheel scale, ride height, track offset, camber), Bone Openings, Underglow, 4K PNG

import * as THREE from 'three';
import {Showroom, Thumbs, setBackdrops} from './viewer3d.js';

export {Thumbs};

export const PAINT_FINISHES = {
  stock: {label: 'Factory', metalness: null, roughness: null, clearcoat: null, clearcoatRoughness: null, env: null},
  gloss: {label: 'Gloss', metalness: 0.12, roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.02, env: 1.15},
  metallic: {label: 'Metallic', metalness: 0.72, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.03, env: 1.25},
  pearlescent: {label: 'Pearlescent', metalness: 0.58, roughness: 0.2, clearcoat: 1.0, clearcoatRoughness: 0.02, env: 1.3, sheen: 0.9, iridescence: 0.35},
  chameleon: {label: 'Chameleon', metalness: 0.78, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.02, env: 1.4, sheen: 1.0, iridescence: 1.0},
  satin: {label: 'Satin', metalness: 0.36, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.38, env: 0.9},
  matte: {label: 'Matte', metalness: 0.02, roughness: 0.88, clearcoat: 0.0, clearcoatRoughness: 0.85, env: 0.48},
  chrome: {label: 'Chrome', metalness: 1.0, roughness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.01, env: 1.55},
};

export const LAMP_TINTS = {
  stock: {label: 'Stock', color: null, opacityMul: 1, emissiveBoost: 0},
  smoke: {label: 'Light Smoke', color: 0x3b4048, opacityMul: 1.35, emissiveBoost: 0},
  dark: {label: 'Dark Smoke', color: 0x16191e, opacityMul: 1.75, emissiveBoost: 0},
  yellow: {label: 'GT Yellow', color: 0xffd028, opacityMul: 1.25, emissiveBoost: 0.35},
  xenon: {label: 'Ice Blue', color: 0x56b8ff, opacityMul: 1.2, emissiveBoost: 0.45},
  crimson: {label: 'Demon Red', color: 0xff2842, opacityMul: 1.3, emissiveBoost: 0.5},
};

export const STAGES = {
  dark: {
    label: 'Dark Showroom',
    bgTop: '#161a2e',
    bgBot: '#06070c',
    keyCol: 0xfff7ef, keyInt: 1.65,
    fillCol: 0x9ec4ff, fillInt: 0.55,
    rimCol: 0xd9e6ff, rimInt: 1.1,
    env: 1.15,
    ringCol: '#38bdf8',
    plinthCol: '#0d0f18',
    stripCols: ['#ffffff', '#dce8ff', '#a5c8ff'],
    garageRoom: false,
  },
  sunset: {
    label: 'Vice Sunset',
    bgTop: '#311438',
    bgBot: '#0a0712',
    keyCol: 0xffb36b, keyInt: 1.85,
    fillCol: 0xf472b6, fillInt: 0.65,
    rimCol: 0x38bdf8, rimInt: 1.25,
    env: 1.1,
    ringCol: '#ff4da6',
    plinthCol: '#140b18',
    stripCols: ['#ffbe7b', '#ff6ec7', '#67e8f9'],
    garageRoom: false,
  },
  neon: {
    label: 'Midnight Neon',
    bgTop: '#0b1026',
    bgBot: '#030409',
    keyCol: 0xdbeafe, keyInt: 1.2,
    fillCol: 0xff2e93, fillInt: 0.85,
    rimCol: 0x00f0ff, rimInt: 1.45,
    env: 1.05,
    ringCol: '#00f0ff',
    plinthCol: '#070912',
    stripCols: ['#00f0ff', '#ff2e93', '#a855f7'],
    garageRoom: false,
  },
  garage: {
    label: 'GTA VI Garage',
    bgTop: '#141622',
    bgBot: '#0a0b12',
    keyCol: 0xfff4e8, keyInt: 1.15,
    fillCol: 0xdfe8ff, fillInt: 0.35,
    rimCol: 0xc8d6ff, rimInt: 0.65,
    env: 0.95,
    ringCol: '#38bdf8',
    plinthCol: '#0d0f18',
    stripCols: ['#ffffff', '#e2e8f0', '#cbd5e1'],
    garageRoom: true,
  },
};

const RX_MIRROR = /mirror|wing_mirror/i;
const RX_CALIPER = /caliper|brakecal/i;
const RX_ROTOR = /disc|rotor|drum/i;
const RX_BRAKE = /brake|caliper/i;
const RX_TIRE = /tyre|tire|rubber|sidewall|tread/i;
const RX_EXHAUST = /exhaust|muffler|tailpipe|exh/i;
const RX_INTERIOR = /interior|seat|stitch|dash|carpet|leather|steering|cabin|console|doorcard|headliner/i;
const RX_LAMP = /#lamp|headlight|taillight|brake_light|reverse_light|foglight|indicator|drl/i;
const RX_GLASS = /glass|window|windscreen|screen_[fr]/i;
const RX_SIREN = /#siren|siren|lightbar|light_bar|beacon/i;
const RX_TRIM = /trim|grille|grill|badge|emblem|chrome|moulding|bezel|handle/i;

function matNameOf(m) {
  return String(m?.name || '');
}

function makeNeonTexture(hex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const col = new THREE.Color(hex);
  const r = Math.round(col.r * 255);
  const gr = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  const grad = g.createRadialGradient(128, 256, 12, 128, 256, 126);
  grad.addColorStop(0.0, `rgba(${r},${gr},${b},0.94)`);
  grad.addColorStop(0.38, `rgba(${r},${gr},${b},0.56)`);
  grad.addColorStop(0.72, `rgba(${r},${gr},${b},0.16)`);
  grad.addColorStop(1.0, `rgba(${r},${gr},${b},0.0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBackdropTexture(topHex, botHex) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, botHex);
  grad.addColorStop(0.45, topHex);
  grad.addColorStop(0.72, topHex);
  grad.addColorStop(1.0, botHex);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTurntableTexture(ringHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  // Subtle concentric dark slate disc fading smoothly
  const base = g.createRadialGradient(256, 256, 20, 256, 256, 250);
  base.addColorStop(0.0, 'rgba(28, 33, 52, 0.92)');
  base.addColorStop(0.72, 'rgba(13, 16, 28, 0.88)');
  base.addColorStop(0.86, 'rgba(10, 12, 20, 0.35)');
  base.addColorStop(1.0, 'rgba(8, 10, 16, 0.0)');
  g.fillStyle = base;
  g.beginPath();
  g.arc(256, 256, 252, 0, Math.PI * 2);
  g.fill();

  // Thin crisp LED ring at r = 206
  const col = new THREE.Color(ringHex || '#38bdf8');
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  g.strokeStyle = `rgba(${rgb}, 0.85)`;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(256, 256, 204, 0, Math.PI * 2);
  g.stroke();

  g.strokeStyle = `rgba(${rgb}, 0.22)`;
  g.lineWidth = 14;
  g.beginPath();
  g.arc(256, 256, 204, 0, Math.PI * 2);
  g.stroke();

  // Inner subtle tick circle
  g.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(256, 256, 174, 0, Math.PI * 2);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Build a clean automotive softbox studio reflection environment for PMREM
function buildStudioEnvMap(renderer, stripCols = ['#ffffff', '#dce8ff', '#a5c8ff']) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c0e18);

  const addPanel = (col, x, y, z, w, h, rx = 0, ry = 0, rz = 0, intensity = 3.5) => {
    const mat = new THREE.MeshBasicMaterial({color: new THREE.Color(col).multiplyScalar(intensity), side: THREE.DoubleSide});
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    envScene.add(mesh);
  };

  // Overhead long lightboxes (produce crisp automotive roof/hood specular lines)
  addPanel(stripCols[0], 0, 8, 0, 14, 2.2, Math.PI / 2, 0, 0, 4.2);
  addPanel(stripCols[1], -4.8, 6.2, 0, 12, 1.4, Math.PI / 2, 0.42, 0, 3.4);
  addPanel(stripCols[2], 4.8, 6.2, 0, 12, 1.4, Math.PI / 2, -0.42, 0, 3.4);
  // Side horizon light strips (sculpt door creases & fenders)
  addPanel(stripCols[1], -10, 2.0, 0, 16, 1.1, 0, Math.PI / 2, 0, 2.6);
  addPanel(stripCols[2], 10, 2.0, 0, 16, 1.1, 0, -Math.PI / 2, 0, 2.6);
  // Front/rear soft fill panels
  addPanel(stripCols[0], 0, 3.0, -10, 10, 2.5, 0, 0, 0, 2.4);
  addPanel(stripCols[1], 0, 2.8, 10, 10, 2.0, 0, Math.PI, 0, 2.0);

  const tex = pmrem.fromScene(envScene, 0.03).texture;
  envScene.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
  pmrem.dispose();
  return tex;
}

function upgradeToPhysical(m) {
  if (!m || m.isMeshPhysicalMaterial) return m;
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  p.userData = {...(m.userData || {})};
  m.dispose();
  return p;
}

function saveBaseProps(m) {
  if (!m.userData.stOrig) {
    m.userData.stOrig = {
      color: (m.userData.sgBase || m.color || new THREE.Color(1, 1, 1)).clone(),
      metalness: Number.isFinite(m.metalness) ? m.metalness : 0,
      roughness: Number.isFinite(m.roughness) ? m.roughness : 0.5,
      clearcoat: Number.isFinite(m.clearcoat) ? m.clearcoat : 0,
      clearcoatRoughness: Number.isFinite(m.clearcoatRoughness) ? m.clearcoatRoughness : 0.1,
      envMapIntensity: Number.isFinite(m.envMapIntensity) ? m.envMapIntensity : 0.9,
      opacity: Number.isFinite(m.opacity) ? m.opacity : 1,
      transparent: !!m.transparent,
      emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0, 0, 0),
      emissiveIntensity: Number.isFinite(m.emissiveIntensity) ? m.emissiveIntensity : 1,
      sheen: Number.isFinite(m.sheen) ? m.sheen : 0,
      iridescence: Number.isFinite(m.iridescence) ? m.iridescence : 0,
    };
  }
  return m.userData.stOrig;
}

export class CarStudioController {
  constructor(host, {quality = 'web', onInspect, onSpin, onLost, onReady} = {}) {
    this.host = host;
    this.onInspect = onInspect || (() => {});
    this.onSpin = onSpin || (() => {});
    this.onLost = onLost || (() => {});
    this.onReady = onReady || (() => {});

    this.viewer = new Showroom(host, {quality});
    // Upgrade studio exposure & environment reflection map
    this.viewer.renderer.toneMappingExposure = 1.08;
    this.studioEnvs = new Map();

    this.zones = null;
    this.allMaterials = new Map(); // uuid -> {mat, label, category, meshes}
    this.materialOverrides = new Map(); // uuid -> {color, finish, emissive, emissiveIntensity}
    this.bones = {};
    this.wheelGroups = [];
    this.bodyObjects = [];
    this.meta = [];
    this.bounds = null;
    this.compareStock = false;

    this.stageGroup = new THREE.Group();
    this.stageGroup.name = 'studioStage';
    this.viewer.scene.add(this.stageGroup);

    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'studioFx';
    this.viewer.scene.add(this.fxGroup);

    this.camAnim = null;
    this.highlightObj = null;

    this.state = {
      stage: 'dark',
      primaryColor: null,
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
    };

    this._onPointerDown = e => { this._downPos = {x: e.clientX, y: e.clientY}; };
    this._onPointerUp = e => this._pointerUp(e);
    this._downPos = null;
    this.viewer.renderer.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.viewer.renderer.domElement.addEventListener('pointerup', this._onPointerUp);
    this._onSgSpin = e => this.onSpin(!!e.detail);
    this._onSgLost = e => this.onLost(e.detail?.quality);
    host.addEventListener('sg-spin', this._onSgSpin);
    host.addEventListener('sg-3d-lost', this._onSgLost);
  }

  setBackdropsManifest(backdrops) {
    setBackdrops(() => backdrops || null);
  }

  get spin() { return !!this.viewer?.spin; }
  get hasSirens() { return !!this.viewer?.hasSirens; }
  get sirens() { return this.viewer?.sirens; }
  get quality() { return this.viewer?.quality || 'web'; }

  setQuality(q) {
    this.viewer.setQuality(q);
    this.applyStage();
    this.applyAllVisuals();
  }

  setSpin(on) { this.viewer.setSpin(on); }
  setSirens(on) { return this.viewer.setSirens(on); }
  setSirenPattern(p) { return this.viewer.setSirenPattern(p); }
  setSirenAudio(m) { return this.viewer.setSirenAudio(m); }
  mmSolo(on) { this.state.soloForeign = !!on; this.viewer.mmSolo(on); }

  setCompareStock(on) {
    this.compareStock = !!on;
    this.applyAllVisuals();
  }

  async loadAssembly(asm, meta = [], opts = {}) {
    this.meta = meta;
    this.materialOverrides.clear();
    this._clearHighlight();
    await this.viewer.loadAssembly(asm, opts);
    this._indexVehicle();
    this.applyStage();
    this.applyAllVisuals();
    this.onReady({
      bones: this.getAvailableOpenings(),
      zones: this.getZoneCounts(),
      materials: this.getMaterialsList(),
    });
  }

  _indexVehicle() {
    const car = this.viewer.vehicle?.root;
    this.zones = {
      primary: [],
      secondary: [],
      mirrors: [],
      rims: [],
      tires: [],
      calipers: [],
      trim: [],
      exhaust: [],
      interior: [],
      lamps: [],
      glass: [],
    };
    this.allMaterials.clear();
    this.bones = {doorL: [], doorR: [], hood: [], trunk: [], mirrors: [], wheels: []};
    this.wheelGroups = [];
    this.bodyObjects = [];

    if (!car) return;
    car.updateMatrixWorld(true);
    this.bounds = new THREE.Box3().setFromObject(car, true);

    const trackMat = (mat, category, meshLabel) => {
      if (!mat) return;
      if (!this.allMaterials.has(mat.uuid)) {
        const pretty = matNameOf(mat).replace(/#.*$/, '') || category;
        this.allMaterials.set(mat.uuid, {
          uuid: mat.uuid,
          mat,
          category,
          label: `${category}: ${pretty}`,
          meshes: new Set(),
        });
      }
      if (meshLabel) this.allMaterials.get(mat.uuid).meshes.add(meshLabel);
    };

    const regMat = (bucket, m, upgrade = true, meshLabel = '') => {
      if (!m) return m;
      const mat = upgrade ? upgradeToPhysical(m) : m;
      saveBaseProps(mat);
      if (!this.zones[bucket].includes(mat)) this.zones[bucket].push(mat);
      trackMat(mat, bucket, meshLabel);
      return mat;
    };

    car.children.forEach((child, idx) => {
      const mInfo = this.meta[idx] || {};
      child.userData.studio = mInfo;
      const slot = String(mInfo.slot || mInfo.mm?.slot || '');
      const key = String(mInfo.key || '');
      const role = child.userData.sgRole || mInfo.role || 'part';
      const origRole = String(mInfo.origRole || role);
      if (role === 'wheel') this.wheelGroups.push(child);
      else if (role !== 'decal' && !child.userData.sgRef) this.bodyObjects.push(child);

      child.traverse(o => {
        if (o.isBone && o.name) {
          o.userData.stRestPos ||= o.position.clone();
          o.userData.stRestQuat ||= o.quaternion.clone();
          o.userData.stRestScale ||= o.scale.clone();
          const bn = o.name.toLowerCase();
          if (/^wheel_[lr][fmr]\d*$/.test(bn)) {
            this.bones.wheels.push({bone: o, name: bn});
          } else if (bn === 'door_dside_f' || bn === 'door_dside_r') {
            this.bones.doorL.push(o);
          } else if (bn === 'door_pside_f' || bn === 'door_pside_r') {
            this.bones.doorR.push(o);
          } else if (bn === 'bonnet') {
            this.bones.hood.push(o);
          } else if (bn === 'boot' || bn === 'trunk') {
            this.bones.trunk.push(o);
          } else if (RX_MIRROR.test(bn)) {
            this.bones.mirrors.push(o);
          }
        }

        if (!o.isMesh) return;
        o.userData.stSlot = slot;
        o.userData.stKey = key;
        const anc = [];
        for (let p = o; p && p !== child; p = p.parent) if (p.name) anc.push(p.name);
        const oname = anc.join(' ');
        const meshTag = mInfo.slotLabel || o.name || role;
        const mats = Array.isArray(o.material) ? o.material : [o.material];

        const nextMats = mats.map(m => {
          if (!m || !m.isMeshStandardMaterial) return m;
          const mn = matNameOf(m);
          saveBaseProps(m);

          if (m.userData.sgGlass) {
            this.zones.glass.push(m);
            trackMat(m, 'glass', meshTag);
            return m;
          }
          if (role === 'decal') return m;

          const ctxStr = `${slot} ${key} ${oname} ${mn}`;
          const isMirror = slot === 'wing_mirrors' || slot === 'b32aea33' || RX_MIRROR.test(ctxStr);
          const isExhaust = slot === 'exhaust' || slot === 'respray_eng_exh_tips' || RX_EXHAUST.test(ctxStr);

          if (m.userData.sgPaint) {
            if (isMirror) regMat('mirrors', m, false, meshTag);
            return regMat('primary', m, true, meshTag);
          }

          if (mn.endsWith('#paint')) {
            if (isMirror) {
              const up = upgradeToPhysical(m);
              regMat('mirrors', up, false, meshTag);
              return regMat('secondary', up, false, meshTag);
            }
            return regMat('secondary', m, true, meshTag);
          }

          if ((RX_LAMP.test(ctxStr) || (m.transparent && !m.userData.sgGlass)) && !RX_SIREN.test(ctxStr)) {
            return regMat('lamps', m, false, meshTag);
          }

          if (origRole === 'brake' || RX_CALIPER.test(ctxStr)) {
            if (!RX_ROTOR.test(ctxStr)) return regMat('calipers', m, true, meshTag);
            trackMat(m, 'rotor', meshTag);
            return m;
          }

          if (role === 'wheel' || /rim|wheel/i.test(slot)) {
            if (RX_BRAKE.test(ctxStr) && !RX_ROTOR.test(ctxStr)) {
              return regMat('calipers', m, true, meshTag);
            }
            if (RX_TIRE.test(ctxStr) || (m.roughness >= 0.72 && !RX_ROTOR.test(ctxStr))) {
              return regMat('tires', m, false, meshTag);
            }
            if (!RX_ROTOR.test(ctxStr)) {
              return regMat('rims', m, true, meshTag);
            }
          }

          if (isMirror && !RX_GLASS.test(oname)) {
            return regMat('mirrors', m, true, meshTag);
          }
          if (isExhaust) {
            return regMat('exhaust', m, true, meshTag);
          }
          if (RX_INTERIOR.test(ctxStr)) {
            return regMat('interior', m, false, meshTag);
          }
          if (m.metalness >= 0.68 || RX_TRIM.test(ctxStr)) {
            return regMat('trim', m, true, meshTag);
          }

          // Track remaining exterior/interior shader materials so click-to-edit can customize ANY mesh!
          const up = upgradeToPhysical(m);
          trackMat(up, role === 'body' ? 'body/trim' : role, meshTag);
          return up;
        });
        o.material = Array.isArray(o.material) ? nextMats : nextMats[0];
      });
    });

    for (const wg of this.wheelGroups) {
      wg.userData.stRestPos ||= wg.position.clone();
      wg.userData.stRestScale ||= wg.scale.clone();
    }
    for (const bo of this.bodyObjects) {
      bo.userData.stRestPos ||= bo.position.clone();
    }
  }

  getMaterialsList() {
    return [...this.allMaterials.values()].map(x => ({
      uuid: x.uuid,
      category: x.category,
      label: x.label,
      color: '#' + (x.mat.color?.getHexString() || '888888'),
      meshes: [...x.meshes].slice(0, 3),
    }));
  }

  setMaterialOverride(uuid, patch) {
    if (!uuid || !this.allMaterials.has(uuid)) return;
    const prev = this.materialOverrides.get(uuid) || {};
    if (patch === null) this.materialOverrides.delete(uuid);
    else this.materialOverrides.set(uuid, {...prev, ...patch});
    this.applyAllVisuals();
  }

  getAvailableOpenings() {
    return {
      doors: this.bones.doorL.length > 0 || this.bones.doorR.length > 0,
      hood: this.bones.hood.length > 0,
      trunk: this.bones.trunk.length > 0,
      wheels: this.bones.wheels.length > 0 || this.wheelGroups.length > 0,
    };
  }

  getZoneCounts() {
    const out = {};
    for (const [k, arr] of Object.entries(this.zones || {})) out[k] = arr.length;
    return out;
  }

  updateState(patch) {
    Object.assign(this.state, patch);
    if ('stage' in patch || 'underglowColor' in patch || 'underglowOn' in patch) {
      this.applyStage();
    }
    this.applyAllVisuals();
  }

  _getEnv(stageKey) {
    const st = STAGES[stageKey] || STAGES.dark;
    if (!this.studioEnvs.has(stageKey)) {
      this.studioEnvs.set(stageKey, buildStudioEnvMap(this.viewer.renderer, st.stripCols));
    }
    return this.studioEnvs.get(stageKey);
  }

  applyStage() {
    const st = STAGES[this.state.stage] || STAGES.dark;
    const v = this.viewer;
    if (!v) return;

    // Clear old procedural turntable stage
    while (this.stageGroup.children.length) {
      const c = this.stageGroup.children[0];
      this.stageGroup.remove(c);
      c.geometry?.dispose();
      if (c.material) { c.material.map?.dispose(); c.material.dispose?.(); }
    }

    if (st.garageRoom && v.bd?.root) {
      v.scene.environment = v.envMap;
      if (!v.bd.on) v.bdShow(true);
      v.render();
      return;
    }

    if (v.bd?.on) v.bdShow(false);
    v.scene.environment = this._getEnv(this.state.stage);
    v.scene.environmentIntensity = st.env;

    if (v.scene.background?.isTexture) v.scene.background.dispose();
    v.scene.background = makeBackdropTexture(st.bgTop, st.bgBot);

    v.key.color.setHex(st.keyCol);
    v.key.intensity = st.keyInt;
    v.fill.color.setHex(st.fillCol);
    v.fill.intensity = st.fillInt;
    v.fill.visible = true;
    v.rim.color.setHex(st.rimCol);
    v.rim.intensity = st.rimInt;
    v.rim.visible = true;

    // Build modern illuminated showroom turntable plinth directly under the car
    const b = this.bounds;
    if (b && !b.isEmpty()) {
      const size = b.getSize(new THREE.Vector3());
      const c = b.getCenter(new THREE.Vector3());
      const radius = Math.max(size.x, size.z) * 0.72 + 0.35;
      const ringCol = this.state.underglowOn ? this.state.underglowColor : st.ringCol;

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 96),
        new THREE.MeshBasicMaterial({
          map: makeTurntableTexture(ringCol),
          transparent: true,
          depthWrite: false,
        }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(c.x, b.min.y + 0.001, c.z);
      disc.renderOrder = 0;
      this.stageGroup.add(disc);
    }
    v.render();
  }

  _applyFinishMaterial(m, colorHex, finishKey, pearlHex = '#ffffff', pearlStrength = 0.75) {
    const base = saveBaseProps(m);
    const fin = PAINT_FINISHES[finishKey] || PAINT_FINISHES.stock;
    if (colorHex) m.color.set(colorHex);
    else m.color.copy(base.color);

    if (fin.metalness != null) {
      m.metalness = fin.metalness;
      m.roughness = fin.roughness;
      m.clearcoat = fin.clearcoat;
      m.clearcoatRoughness = fin.clearcoatRoughness;
      m.envMapIntensity = fin.env;
    } else {
      m.metalness = base.metalness;
      m.roughness = base.roughness;
      m.clearcoat = base.clearcoat;
      m.clearcoatRoughness = base.clearcoatRoughness;
      m.envMapIntensity = base.envMapIntensity;
    }

    if (finishKey === 'pearlescent' || finishKey === 'chameleon') {
      m.sheen = (fin.sheen || 0.8) * pearlStrength;
      m.sheenRoughness = finishKey === 'chameleon' ? 0.16 : 0.25;
      m.sheenColor = new THREE.Color(pearlHex || '#ffffff');
      m.iridescence = (fin.iridescence || 0.35) * pearlStrength;
      m.iridescenceIOR = finishKey === 'chameleon' ? 1.85 : 1.42;
      m.iridescenceThicknessRange = finishKey === 'chameleon' ? [180, 620] : [120, 320];
    } else {
      m.sheen = 0;
      m.iridescence = 0;
    }
    m.needsUpdate = true;
  }

  applyAllVisuals() {
    const Z = this.zones;
    const S = this.state;
    const car = this.viewer.vehicle?.root;
    if (!Z || !car) return;

    if (this.compareStock) {
      for (const entry of this.allMaterials.values()) {
        this._applyFinishMaterial(entry.mat, null, 'stock');
      }
      this.viewer.setWindowTint(0, false);
      this._applyStanceAndOpenings(true);
      this._applyStudioLightsAndUnderglow(true);
      this.viewer.render();
      return;
    }

    for (const m of Z.primary) {
      this._applyFinishMaterial(m, S.primaryColor, S.primaryFinish, S.pearlColor, S.pearlStrength);
    }
    for (const m of Z.secondary) {
      this._applyFinishMaterial(m, S.secondaryColor, S.secondaryFinish, S.pearlColor, 0.45);
    }

    if (S.mirrorMode !== 'stock') {
      for (const m of Z.mirrors) {
        if (S.mirrorMode === 'match') {
          this._applyFinishMaterial(m, S.primaryColor, S.primaryFinish, S.pearlColor, S.pearlStrength);
        } else if (S.mirrorMode === 'carbon') {
          this._applyFinishMaterial(m, '#1b1d22', 'satin');
          m.roughness = 0.26; m.clearcoat = 0.92; m.clearcoatRoughness = 0.07;
        } else if (S.mirrorMode === 'black') {
          this._applyFinishMaterial(m, '#0b0c10', 'gloss');
        } else if (S.mirrorMode === 'chrome') {
          this._applyFinishMaterial(m, '#eef3f9', 'chrome');
        } else if (S.mirrorMode === 'custom') {
          this._applyFinishMaterial(m, S.mirrorColor, 'gloss');
        }
      }
    }

    for (const m of Z.rims) {
      this._applyFinishMaterial(m, S.rimColor, S.rimFinish);
    }

    for (const m of Z.tires) {
      const b = saveBaseProps(m);
      if (S.tireMode === 'matte') {
        m.color.set(0x16171a); m.roughness = 0.96; m.metalness = 0;
      } else if (S.tireMode === 'wet') {
        m.color.set(0x101114); m.roughness = 0.34; m.metalness = 0.08;
      } else {
        m.color.copy(b.color); m.roughness = b.roughness; m.metalness = b.metalness;
      }
    }

    for (const m of Z.calipers) {
      if (S.caliperColor) this._applyFinishMaterial(m, S.caliperColor, 'gloss');
      else this._applyFinishMaterial(m, null, 'stock');
    }

    for (const m of Z.trim) {
      if (S.trimMode === 'blackout') this._applyFinishMaterial(m, '#0f1014', 'gloss');
      else if (S.trimMode === 'satin') this._applyFinishMaterial(m, '#1b1d23', 'satin');
      else if (S.trimMode === 'gold') this._applyFinishMaterial(m, '#d8a642', 'chrome');
      else if (S.trimMode === 'custom') this._applyFinishMaterial(m, S.trimColor, 'metallic');
      else this._applyFinishMaterial(m, null, 'stock');
    }

    for (const m of Z.exhaust) {
      if (S.exhaustMode === 'chrome') this._applyFinishMaterial(m, '#e6ebf2', 'chrome');
      else if (S.exhaustMode === 'burnt') this._applyFinishMaterial(m, '#5974cf', 'chrome');
      else if (S.exhaustMode === 'black') this._applyFinishMaterial(m, '#14151a', 'satin');
      else if (S.exhaustMode === 'gold') this._applyFinishMaterial(m, '#d9ab4c', 'chrome');
      else this._applyFinishMaterial(m, null, 'stock');
    }

    for (const m of Z.interior) {
      const b = saveBaseProps(m);
      m.color.set(S.interiorColor || b.color);
    }

    if (S.windowTintCustom != null) {
      const k = Math.max(0, Math.min(0.98, S.windowTintCustom));
      for (const m of Z.glass) {
        const g = m.userData.sgGlass;
        if (!g) continue;
        m.opacity = g.opacity + (0.97 - g.opacity) * k;
        m.color.copy(g.colour).lerp(new THREE.Color(0x050608), k);
      }
    } else {
      this.viewer.setWindowTint(S.windowTint, false);
    }

    const lt = LAMP_TINTS[S.lampTint] || LAMP_TINTS.stock;
    for (const m of Z.lamps) {
      const b = saveBaseProps(m);
      if (lt.color != null) {
        m.color.copy(b.color).lerp(new THREE.Color(lt.color), 0.7);
        m.opacity = Math.min(0.95, b.opacity * lt.opacityMul);
      } else {
        m.color.copy(b.color);
        m.opacity = b.opacity;
      }
      if (m.emissive) {
        if (S.headlightsOn) {
          m.emissive.set(lt.color || 0xfff3dc);
          m.emissiveIntensity = 3.5 + (lt.emissiveBoost || 0);
        } else {
          m.emissive.copy(b.emissive);
          m.emissiveIntensity = b.emissiveIntensity;
        }
      }
    }

    // Apply per-material direct overrides from click-to-edit inspector (always wins!)
    for (const [uuid, ov] of this.materialOverrides.entries()) {
      const rec = this.allMaterials.get(uuid);
      if (!rec) continue;
      this._applyFinishMaterial(rec.mat, ov.color || null, ov.finish || 'gloss', ov.pearlColor || '#ffffff', ov.pearlStrength ?? 0.6);
      if (ov.emissive != null && rec.mat.emissive) {
        rec.mat.emissive.set(ov.color || '#ffffff');
        rec.mat.emissiveIntensity = ov.emissive;
      }
    }

    car.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (m && 'wireframe' in m) m.wireframe = !!S.wireframe;
      }
    });

    this._applyStanceAndOpenings(false);
    this._applyStudioLightsAndUnderglow(false);
    this.viewer.render();
  }

  _applyStanceAndOpenings(forceStock = false) {
    const S = this.state;
    const car = this.viewer.vehicle?.root;
    if (!car) return;

    const wheelScale = forceStock ? 1.0 : S.wheelScale;
    const rideHeight = forceStock ? 0.0 : S.rideHeight;
    const trackOffset = forceStock ? 0.0 : S.trackOffset;
    const camber = forceStock ? 0.0 : S.camber;

    car.updateMatrixWorld(true);
    const carInv = new THREE.Matrix4().copy(car.matrixWorld).invert();
    const cx = this.bounds ? this.bounds.getCenter(new THREE.Vector3()).x : 0;
    const invParent = new THREE.Matrix4();
    const wp = new THREE.Vector3();

    for (const w of this.bones.wheels) {
      const b = w.bone;
      const rp = b.userData.stRestPos;
      const rq = b.userData.stRestQuat;
      const rs = b.userData.stRestScale;
      if (!rp || !rq || !rs || !b.parent) continue;
      b.position.copy(rp);
      b.quaternion.copy(rq);
      b.scale.copy(rs);
      b.parent.updateMatrixWorld(true);
      wp.copy(rp).applyMatrix4(b.parent.matrixWorld).applyMatrix4(carInv);
      const side = wp.x < cx ? -1 : 1;
      const dy = (wheelScale - 1.0) * 0.30 - rideHeight;
      const desiredWorld = wp.clone().add(new THREE.Vector3(side * trackOffset, dy, 0)).applyMatrix4(car.matrixWorld);
      invParent.copy(b.parent.matrixWorld).invert();
      b.position.copy(desiredWorld.applyMatrix4(invParent));
      b.scale.copy(rs).multiplyScalar(wheelScale);
      const rad = THREE.MathUtils.degToRad((camber || 0) * side);
      const qWorld = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rad);
      const pQuat = new THREE.Quaternion();
      b.parent.getWorldQuaternion(pQuat);
      const pInv = pQuat.clone().invert();
      const localCamber = pInv.multiply(qWorld).multiply(pQuat);
      b.quaternion.copy(rq).premultiply(localCamber);
      b.updateMatrixWorld(true);
    }

    car.position.y = rideHeight;

    if (!this.bones.wheels.length) {
      for (const wg of this.wheelGroups) {
        const rp = wg.userData.stRestPos;
        const rs = wg.userData.stRestScale;
        if (!rp || !rs) continue;
        wg.scale.copy(rs).multiplyScalar(wheelScale);
        wg.position.set(rp.x, rp.y - rideHeight + (wheelScale - 1.0) * 0.30, rp.z);
      }
    }

    const rotateBones = (list, euler) => {
      const q = new THREE.Quaternion().setFromEuler(euler);
      for (const b of list) {
        if (!b.userData.stRestQuat) continue;
        b.quaternion.copy(b.userData.stRestQuat).multiply(q);
        b.updateMatrixWorld(true);
      }
    };
    const openDoors = !forceStock && S.openDoors;
    const openHood = !forceStock && S.openHood;
    const openTrunk = !forceStock && S.openTrunk;
    rotateBones(this.bones.doorL, new THREE.Euler(0, openDoors ? THREE.MathUtils.degToRad(-58) : 0, 0));
    rotateBones(this.bones.doorR, new THREE.Euler(0, openDoors ? THREE.MathUtils.degToRad(58) : 0, 0));
    rotateBones(this.bones.hood, new THREE.Euler(openHood ? THREE.MathUtils.degToRad(48) : 0, 0, 0));
    rotateBones(this.bones.trunk, new THREE.Euler(openTrunk ? THREE.MathUtils.degToRad(-52) : 0, 0, 0));
  }

  _applyStudioLightsAndUnderglow(forceStock = false) {
    while (this.fxGroup.children.length) {
      const c = this.fxGroup.children[0];
      this.fxGroup.remove(c);
      c.geometry?.dispose();
      if (c.material) { c.material.map?.dispose(); c.material.dispose?.(); }
      c.dispose?.();
    }

    if (forceStock) return;
    const b = this.bounds;
    if (!b || b.isEmpty()) return;
    const size = b.getSize(new THREE.Vector3());
    const c = b.getCenter(new THREE.Vector3());
    const y = b.min.y + 0.006;

    if (this.state.underglowOn) {
      const tex = makeNeonTexture(this.state.underglowColor);
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 1.48, size.z * 1.24),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.92 * (this.state.underglowIntensity || 1),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(c.x, y, c.z);
      plane.renderOrder = 3;
      this.fxGroup.add(plane);

      const pl = new THREE.PointLight(new THREE.Color(this.state.underglowColor), 4.0 * (this.state.underglowIntensity || 1), Math.max(size.x, size.z) * 1.7, 1.5);
      pl.position.set(c.x, y + 0.14, c.z);
      this.fxGroup.add(pl);
    }

    if (this.state.headlightsOn) {
      for (const side of [-1, 1]) {
        const sp = new THREE.SpotLight(0xfff5e4, 7.5, size.z * 5.5, Math.PI / 5, 0.55, 1.3);
        sp.position.set(c.x + side * size.x * 0.32, y + size.y * 0.42, b.min.z + 0.2);
        sp.target.position.set(c.x + side * size.x * 0.35, y, b.min.z - size.z * 2.5);
        this.fxGroup.add(sp, sp.target);
      }
    }
  }

  setCameraPreset(preset) {
    const car = this.viewer.vehicle?.root;
    if (!car) return;
    car.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(car, true);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const maxD = Math.max(size.x, size.y, size.z);
    const fov = THREE.MathUtils.degToRad(this.viewer.camera.fov);
    const fitDist = (maxD / 2) / Math.tan(fov / 2) * 1.48;

    let dir = new THREE.Vector3(-0.62, 0.26, -1);
    let target = c.clone();
    let dist = fitDist;

    if (preset === 'front') {
      dir.set(0.08, 0.14, -1);
      dist = fitDist * 0.86;
    } else if (preset === 'rear') {
      dir.set(0.24, 0.2, 1);
      dist = fitDist * 0.88;
    } else if (preset === 'side') {
      dir.set(-1, 0.1, 0);
      dist = fitDist * 1.02;
    } else if (preset === 'wheels') {
      dir.set(-0.92, 0.08, -0.35);
      target.set(box.min.x + size.x * 0.16, box.min.y + size.y * 0.26, box.min.z + size.z * 0.26);
      dist = fitDist * 0.45;
    } else if (preset === 'mirrors') {
      dir.set(-0.78, 0.34, -0.58);
      target.set(box.min.x + size.x * 0.18, box.min.y + size.y * 0.62, c.z - size.z * 0.1);
      dist = fitDist * 0.44;
    } else if (preset === 'cabin') {
      dir.set(-0.55, 0.48, -0.35);
      target.set(c.x, box.min.y + size.y * 0.58, c.z);
      dist = fitDist * 0.42;
    } else if (preset === 'top') {
      dir.set(0.05, 1.0, -0.35);
      dist = fitDist * 1.12;
    } else if (preset === 'low') {
      dir.set(-0.72, 0.05, -0.82);
      dist = fitDist * 0.85;
    }

    dir.normalize();
    this.viewer.setSpin(false);

    const endTarget = target;
    const endPos = target.clone().addScaledVector(dir, dist);
    const startTarget = this.viewer.controls.target.clone();
    const startPos = this.viewer.camera.position.clone();

    if (this.camAnim) cancelAnimationFrame(this.camAnim);
    const t0 = performance.now();
    const dur = 380;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      this.viewer.controls.target.lerpVectors(startTarget, endTarget, ease);
      this.viewer.camera.position.lerpVectors(startPos, endPos, ease);
      this.viewer.controls.update();
      this.viewer.render();
      if (p < 1) this.camAnim = requestAnimationFrame(step);
      else this.camAnim = null;
    };
    this.camAnim = requestAnimationFrame(step);
  }

  capturePng(filename = 'gta6-car-studio.png') {
    this.viewer.render();
    const url = this.viewer.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
  }

  _clearHighlight() {
    if (!this.highlightObj) return;
    this.highlightObj.traverse(m => {
      if (!m.isMesh) return;
      for (const mt of [].concat(m.material || [])) {
        if (mt?.userData?.stHovE) {
          mt.emissive.copy(mt.userData.stHovE);
          mt.emissiveIntensity = mt.userData.stHovI;
          delete mt.userData.stHovE;
        }
      }
    });
    this.highlightObj = null;
  }

  _pointerUp(e) {
    if (!this._downPos) return;
    const dx = e.clientX - this._downPos.x;
    const dy = e.clientY - this._downPos.y;
    this._downPos = null;
    if (Math.hypot(dx, dy) > 5) return;
    const car = this.viewer.vehicle?.root;
    if (!car) return;

    const r = this.viewer.renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1),
      this.viewer.camera,
    );

    const hits = ray.intersectObjects(car.children, true).filter(h => {
      for (let p = h.object; p; p = p.parent) if (!p.visible) return false;
      return h.object.isMesh;
    });
    if (!hits.length) {
      this._clearHighlight();
      this.onInspect(null);
      this.viewer.render();
      return;
    }

    const hitMesh = hits[0].object;
    const hitMat = [].concat(hitMesh.material)[0];
    let groupRoot = hitMesh;
    while (groupRoot && groupRoot.parent !== car) groupRoot = groupRoot.parent;

    this._clearHighlight();
    this.highlightObj = hitMesh;
    for (const mt of [].concat(hitMesh.material || [])) {
      if (mt?.emissive && !mt.userData.stHovE) {
        mt.userData.stHovE = mt.emissive.clone();
        mt.userData.stHovI = mt.emissiveIntensity;
        mt.emissive.set(0x38bdf8);
        mt.emissiveIntensity = 0.5;
      }
    }
    this.viewer.render();

    const st = groupRoot?.userData?.studio || {};
    const mm = groupRoot?.userData?.mm || null;
    this.onInspect({
      mesh: hitMesh.name || '(mesh)',
      material: matNameOf(hitMat) || '',
      matUuid: hitMat?.uuid || '',
      matColor: hitMat?.color ? '#' + hitMat.color.getHexString() : '#888888',
      role: groupRoot?.userData?.sgRole || st.role || 'body',
      slot: st.slot || mm?.slot || '',
      slotLabel: st.slotLabel || '',
      part: st.part || mm?.w || '',
      foreign: !!groupRoot?.userData?.sgForeign,
      mm,
    });
  }

  dispose() {
    if (this.camAnim) cancelAnimationFrame(this.camAnim);
    for (const t of this.studioEnvs.values()) t?.dispose?.();
    this.studioEnvs.clear();
    this.viewer?.renderer?.domElement?.removeEventListener('pointerdown', this._onPointerDown);
    this.viewer?.renderer?.domElement?.removeEventListener('pointerup', this._onPointerUp);
    this.host?.removeEventListener('sg-spin', this._onSgSpin);
    this.host?.removeEventListener('sg-3d-lost', this._onSgLost);
    while (this.stageGroup.children.length) {
      const c = this.stageGroup.children[0];
      this.stageGroup.remove(c);
      c.geometry?.dispose();
      c.material?.dispose?.();
    }
    while (this.fxGroup.children.length) {
      const c = this.fxGroup.children[0];
      this.fxGroup.remove(c);
      c.geometry?.dispose();
      c.material?.dispose?.();
    }
    this.viewer?.dispose();
  }
}
