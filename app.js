'use strict';

/* ==========================================================================
   VoxelSat — CubeSat mission designer
   No dependencies. State lives in localStorage; nothing leaves the browser.
   ========================================================================== */

const STORAGE_KEY = 'voxelsat.design.v1';
const SOLAR_W_PER_U = 2.0;
const EPS = 0.0001;
const SVG_NS = 'http://www.w3.org/2000/svg';

/* CubeSat Design Specification, Rev. 14.1 — 1U, 2U, 3U, 6U and 12U envelopes.
   Width / depth / height are in millimetres. Mass allowances in kilograms. */
const FRAMES = {
  '1U': { units: 1, w: 100, d: 100, h: 113.5, allowance: 2, dims: '100 × 100 × 113.5 mm', cols: 1, rows: 1, layers: 1 },
  '2U': { units: 2, w: 100, d: 100, h: 227, allowance: 4, dims: '100 × 100 × 227 mm', cols: 1, rows: 2, layers: 1 },
  '3U': { units: 3, w: 100, d: 100, h: 340.5, allowance: 6, dims: '100 × 100 × 340.5 mm', cols: 1, rows: 3, layers: 1 },
  '6U': { units: 6, w: 226.3, d: 100, h: 366, allowance: 12, dims: '226.3 × 100 × 366 mm', cols: 2, rows: 3, layers: 1 },
  '12U': { units: 12, w: 226.3, d: 226.3, h: 366, allowance: 24, dims: '226.3 × 226.3 × 366 mm', cols: 2, rows: 3, layers: 2 }
};

/* The preview is illustrative, not to scale. Larger frames still get more
   visual presence, while every frame fits comfortably inside the stage. */
const FRAME_DISPLAY_SCALE = { '1U': 0.68, '2U': 0.82, '3U': 0.92, '6U': 1, '12U': 1 };

const MISSION_TYPES = {
  earth: 'Earth observation',
  comms: 'Communications',
  science: 'Space science',
  tech: 'Technology demo',
  education: 'Education & outreach'
};

const ORBITS = {
  sso550: { label: 'Sun-synchronous orbit · 550 km', short: 'SSO · 550 km' },
  leo400: { label: 'Low Earth orbit · 400 km', short: 'LEO · 400 km' },
  leo700: { label: 'Low Earth orbit · 700 km', short: 'LEO · 700 km' }
};

/* Illustrative planning values, not a bill of materials. */
const PAYLOADS = {
  camera: { label: 'Earth imaging camera', mass: 0.55, power: 1.0 },
  rf: { label: 'RF spectrum sensor', mass: 0.40, power: 0.9 },
  science: { label: 'Space science instrument', mass: 0.50, power: 1.2 },
  demo: { label: 'Technology demonstrator', mass: 0.30, power: 0.7 },
  none: { label: 'No payload — bus only', mass: 0, power: 0 }
};

const SUBSYSTEMS = [
  { id: 'cdh', name: 'Command & data handling', mass: 0.20, power: 0.5 },
  { id: 'eps', name: 'Electrical power', mass: 0.25, power: 0.3 },
  { id: 'comms', name: 'Communications', mass: 0.20, power: 0.8 },
  { id: 'adcs', name: 'Attitude control', mass: 0.40, power: 0.9 },
  { id: 'structure', name: 'Structure & thermal', mass: null, power: 0.2 }
];

const DEFAULT_STATE = Object.freeze({
  frame: '3U',
  name: 'Aurora-1',
  missionType: 'earth',
  orbit: 'sso550',
  payload: 'camera',
  subsystems: Object.freeze({
    cdh: true,
    eps: true,
    comms: true,
    adcs: true,
    structure: true
  })
});

/* ---------- Small helpers ---------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round2 = (value) => Math.round(value * 100) / 100;
const percentOf = (ratio) => Math.round(ratio * 100 + 1e-9);

function freshState() {
  return {
    frame: DEFAULT_STATE.frame,
    name: DEFAULT_STATE.name,
    missionType: DEFAULT_STATE.missionType,
    orbit: DEFAULT_STATE.orbit,
    payload: DEFAULT_STATE.payload,
    subsystems: { ...DEFAULT_STATE.subsystems }
  };
}

function sanitizeState(raw) {
  const base = freshState();
  if (!raw || typeof raw !== 'object') return base;

  if (Object.prototype.hasOwnProperty.call(FRAMES, raw.frame)) base.frame = raw.frame;
  if (Object.prototype.hasOwnProperty.call(MISSION_TYPES, raw.missionType)) base.missionType = raw.missionType;
  if (Object.prototype.hasOwnProperty.call(ORBITS, raw.orbit)) base.orbit = raw.orbit;
  if (Object.prototype.hasOwnProperty.call(PAYLOADS, raw.payload)) base.payload = raw.payload;
  if (typeof raw.name === 'string') base.name = raw.name.slice(0, 32);

  if (raw.subsystems && typeof raw.subsystems === 'object') {
    for (const subsystem of SUBSYSTEMS) {
      const value = raw.subsystems[subsystem.id];
      if (typeof value === 'boolean') base.subsystems[subsystem.id] = value;
    }
  }
  return base;
}

function loadState() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return { state: freshState(), restored: false };
    const parsed = JSON.parse(stored);
    return { state: sanitizeState(parsed), restored: true };
  } catch (error) {
    return { state: freshState(), restored: false };
  }
}

function slugify(value) {
  const slug = String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return slug || 'cubesat';
}

function formatDate(date) {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  } catch (error) {
    return date.toDateString();
  }
}

function svgIcon(id, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className ? `icon ${className}` : 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

/* ---------- Model math ---------- */
function subsystemMass(id, frame) {
  if (id === 'structure') return 0.35 + frame.units * 0.10;
  return SUBSYSTEMS.find((item) => item.id === id).mass;
}

function compute(state) {
  const frame = FRAMES[state.frame];
  const payload = PAYLOADS[state.payload];
  const massLimit = frame.allowance;
  const generation = frame.units * SOLAR_W_PER_U;

  const activeSubsystems = SUBSYSTEMS.filter((item) => state.subsystems[item.id]).map((item) => ({
    ...item,
    mass: subsystemMass(item.id, frame)
  }));

  const subsystemsMass = activeSubsystems.reduce((total, item) => total + item.mass, 0);
  const subsystemsPower = activeSubsystems.reduce((total, item) => total + item.power, 0);

  const mass = subsystemsMass + payload.mass;
  const power = subsystemsPower + payload.power;
  const massRatio = mass / massLimit;
  const powerRatio = power / generation;

  const massOver = mass > massLimit + EPS;
  const powerOver = power > generation + EPS;
  const massTone = massOver ? 'bad' : massRatio >= 0.85 ? 'warn' : 'good';
  const powerTone = powerOver ? 'bad' : powerRatio >= 0.85 ? 'warn' : 'good';
  const tone = massTone === 'bad' || powerTone === 'bad' ? 'bad' : massTone === 'warn' || powerTone === 'warn' ? 'warn' : 'good';
  const empty = activeSubsystems.length === 0 && state.payload === 'none';

  return {
    frame,
    payload,
    massLimit,
    generation,
    activeSubsystems,
    mass,
    power,
    massRatio,
    powerRatio,
    massOver,
    powerOver,
    massTone,
    powerTone,
    tone,
    empty
  };
}

function budgetCopy(model, state) {
  const percent = (ratio) => `${percentOf(ratio)}%`;
  const frameName = state.frame;

  if (model.empty) {
    return {
      title: 'A blank canvas.',
      status: 'Empty build',
      tone: 'neutral',
      message: 'Nothing on board yet. Add a payload or switch on the core systems you need.',
      readout: 'No systems selected yet.'
    };
  }

  if (model.tone === 'bad') {
    const massOverBy = model.mass - model.massLimit;
    const powerOverBy = model.power - model.generation;
    let message;
    if (massOverBy > EPS && powerOverBy > EPS) {
      message = `Over on both budgets: trim ${massOverBy.toFixed(2)} kg and ${powerOverBy.toFixed(2)} W, or step up to a larger frame.`;
    } else if (massOverBy > EPS) {
      message = `${massOverBy.toFixed(2)} kg over the mass allowance. Try switching off a system, swapping the payload, or stepping up a frame.`;
    } else {
      message = `${powerOverBy.toFixed(2)} W over the solar estimate. Try switching off a system or stepping up a frame.`;
    }
    return {
      title: 'A little over budget.',
      status: 'Over budget',
      tone: 'bad',
      message,
      readout: 'One or more budgets are over the planning limit. Trim a system or step up a frame.'
    };
  }

  if (model.tone === 'warn') {
    const tightBits = [];
    if (model.massTone === 'warn') tightBits.push(`mass is at ${percent(model.massRatio)} of its allowance`);
    if (model.powerTone === 'warn') tightBits.push(`load is at ${percent(model.powerRatio)} of the solar estimate`);
    const message = `Margin is getting thin — ${tightBits.join(' and ')}. Leave room for integration and testing, or trim a system.`;
    return {
      title: 'Close to the edge.',
      status: 'Tight margin',
      tone: 'warn',
      message,
      readout: message
    };
  }

  const message = `Mass and power both fit comfortably inside the ${frameName} frame's planning limits.`;
  return {
    title: 'Room to spare.',
    status: 'On track',
    tone: 'good',
    message,
    readout: message
  };
}

/* ---------- DOM references ---------- */
const dom = {
  topbar: $('.topbar'),
  saveState: $('#saveState'),
  saveText: $('#saveText'),
  resetBtn: $('#resetBtn'),
  exportBtn: $('#exportBtn'),
  navLinks: $$('.nav-link'),
  designerSection: $('#designer'),
  basicsSection: $('#basics'),

  frameInputs: $$('input[name="frame"]'),
  specDims: $('#specDims'),
  specMass: $('#specMass'),
  specSolar: $('#specSolar'),

  missionName: $('#missionName'),
  missionType: $('#missionType'),
  orbit: $('#orbit'),

  payload: $('#payload'),
  payloadHint: $('#payloadHint'),
  subsystemInputs: $$('.toggle-input'),
  subsystemCount: $('#subsystemCount'),
  structureMass: $('#structureMass'),

  previewStage: $('#previewStage'),
  satViewport: $('#satViewport'),
  satellite: $('#satellite'),
  previewName: $('#previewName'),
  previewType: $('#previewType'),
  previewOrbit: $('#previewOrbit'),
  stageFrameTag: $('#stageFrameTag'),
  stageDims: $('#stageDims'),
  resetViewBtn: $('#resetViewBtn'),

  budgetStatus: $('#budgetStatus'),
  budgetStatusText: $('#budgetStatusText'),
  budgetTitle: $('#budgetTitle'),
  massValue: $('#massValue'),
  massLimitText: $('#massLimitText'),
  massFill: $('#massFill'),
  massMeter: $('#massMeter'),
  massMargin: $('#massMargin'),
  massPct: $('#massPct'),
  powerValue: $('#powerValue'),
  powerLimitText: $('#powerLimitText'),
  powerFill: $('#powerFill'),
  powerMeter: $('#powerMeter'),
  powerMargin: $('#powerMargin'),
  powerPct: $('#powerPct'),
  budgetCallout: $('#budgetCallout'),
  budgetMessage: $('#budgetMessage'),

  previewColumn: $('.preview-column'),

  briefDialog: $('#briefDialog'),
  briefCloseBtn: $('#briefCloseBtn'),
  briefName: $('#briefName'),
  briefMeta: $('#briefMeta'),
  briefStatus: $('#briefStatus'),
  briefStatusText: $('#briefStatusText'),
  briefFrame: $('#briefFrame'),
  briefDims: $('#briefDims'),
  briefMass: $('#briefMass'),
  briefMassCap: $('#briefMassCap'),
  briefPower: $('#briefPower'),
  briefPowerCap: $('#briefPowerCap'),
  briefSystems: $('#briefSystems'),
  briefPayload: $('#briefPayload'),
  briefReadout: $('#briefReadout'),
  briefDate: $('#briefDate'),
  downloadJsonBtn: $('#downloadJsonBtn'),
  copySummaryBtn: $('#copySummaryBtn'),
  printBriefBtn: $('#printBriefBtn'),
  briefFeedback: $('#briefFeedback'),

  resetDialog: $('#resetDialog'),
  resetCloseBtn: $('#resetCloseBtn'),
  resetCancelBtn: $('#resetCancelBtn'),
  resetConfirmBtn: $('#resetConfirmBtn'),

  toast: $('#toast'),
  toastText: $('#toastText'),

  printDate: $('#printDate'),
  printName: $('#printName'),
  printMeta: $('#printMeta'),
  printFrame: $('#printFrame'),
  printDims: $('#printDims'),
  printMass: $('#printMass'),
  printMassCap: $('#printMassCap'),
  printPower: $('#printPower'),
  printPowerCap: $('#printPowerCap'),
  printStatus: $('#printStatus'),
  printStatusText: $('#printStatusText'),
  printSystems: $('#printSystems'),
  printPayload: $('#printPayload'),
  year: $('#year')
};

/* ---------- App state ---------- */
const loaded = loadState();
let state = loaded.state;

const camera = {
  yaw: -34,
  pitch: -14,
  defaultYaw: -34,
  defaultPitch: -14,
  minPitch: -48,
  maxPitch: 26,
  dragging: false,
  pointerId: null,
  startX: 0,
  startY: 0,
  startYaw: -34,
  startPitch: -14,
  smoothTimer: null
};

let saveTimer = null;
let toastTimer = null;
let feedbackTimer = null;

/* ---------- Rendering ---------- */
function setSaveStatus(kind) {
  const labels = {
    saved: 'Saved locally',
    saving: 'Saving…',
    error: 'Not saved'
  };
  const label = labels[kind] || labels.saved;
  dom.saveState.dataset.state = kind;
  dom.saveText.textContent = label;
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, savedAt: new Date().toISOString() }));
    setSaveStatus('saved');
  } catch (error) {
    setSaveStatus('error');
  }
}

function queueSave() {
  setSaveStatus('saving');
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persist, 380);
}

function renderFrame(model) {
  for (const input of dom.frameInputs) {
    const selected = input.value === state.frame;
    input.checked = selected;
    const card = input.closest('.frame-card');
    if (card) card.classList.toggle('is-selected', selected);
  }

  dom.specDims.textContent = model.frame.dims;
  dom.specMass.textContent = `${model.frame.allowance} kg`;
  dom.specSolar.textContent = `${model.generation.toFixed(1)} W`;
}

function renderSystems(model) {
  dom.payload.value = state.payload;
  const payload = model.payload;
  dom.payloadHint.textContent = state.payload === 'none'
    ? 'No payload selected — flying as a bare bus.'
    : `Adds ${payload.mass.toFixed(2)} kg and ${payload.power.toFixed(1)} W to your totals.`;

  let selectedCount = 0;
  for (const input of dom.subsystemInputs) {
    const id = input.dataset.subsystem;
    const on = Boolean(state.subsystems[id]);
    input.checked = on;
    if (on) selectedCount += 1;
    const row = input.closest('.subsystem');
    if (row) row.classList.toggle('is-on', on);
  }

  dom.subsystemCount.textContent = `${selectedCount} of ${SUBSYSTEMS.length} selected`;
  dom.structureMass.textContent = `${subsystemMass('structure', model.frame).toFixed(2)} kg`;
}

function renderPreview(model) {
  const displayName = state.name.trim() || 'Untitled mission';
  dom.satellite.dataset.payload = state.payload;
  dom.previewName.textContent = displayName;
  dom.previewType.textContent = MISSION_TYPES[state.missionType];
  dom.previewOrbit.textContent = ORBITS[state.orbit].short;
  dom.stageFrameTag.textContent = `${state.frame} frame`;
  dom.stageDims.textContent = model.frame.dims;
  dom.satViewport.setAttribute(
    'aria-label',
    `Interactive 3D preview of ${displayName}, a ${state.frame} CubeSat. Drag or use the arrow keys to rotate the view.`
  );
}

function renderBudgets(model, copy) {
  dom.budgetStatus.dataset.tone = copy.tone;
  dom.budgetStatusText.textContent = copy.status;
  dom.budgetTitle.textContent = copy.title;
  dom.budgetCallout.dataset.tone = copy.tone;
  dom.budgetMessage.textContent = copy.message;

  const massPercent = percentOf(model.massRatio);
  const powerPercent = percentOf(model.powerRatio);

  dom.massValue.textContent = model.mass.toFixed(2);
  dom.massLimitText.textContent = `of ${model.massLimit.toFixed(2)} kg max`;
  dom.massFill.style.width = `${clamp(model.massRatio * 100, 0, 100)}%`;
  dom.massFill.dataset.tone = model.massTone;
  dom.massMeter.setAttribute('aria-valuenow', String(clamp(massPercent, 0, 100)));
  dom.massMeter.setAttribute('aria-valuetext', `${massPercent}% of the ${model.massLimit.toFixed(2)} kg mass allowance`);
  dom.massMargin.textContent = model.massOver
    ? `${(model.mass - model.massLimit).toFixed(2)} kg over`
    : `${(model.massLimit - model.mass).toFixed(2)} kg margin`;
  dom.massMargin.classList.toggle('is-negative', model.massOver);
  dom.massPct.textContent = `${massPercent}% used`;

  dom.powerValue.textContent = model.power.toFixed(2);
  dom.powerLimitText.textContent = `of ${model.generation.toFixed(2)} W solar`;
  dom.powerFill.style.width = `${clamp(model.powerRatio * 100, 0, 100)}%`;
  dom.powerFill.dataset.tone = model.powerTone;
  dom.powerMeter.setAttribute('aria-valuenow', String(clamp(powerPercent, 0, 100)));
  dom.powerMeter.setAttribute('aria-valuetext', `${powerPercent}% of the ${model.generation.toFixed(2)} W solar estimate`);
  dom.powerMargin.textContent = model.powerOver
    ? `${(model.power - model.generation).toFixed(2)} W over`
    : `${(model.generation - model.power).toFixed(2)} W margin`;
  dom.powerMargin.classList.toggle('is-negative', model.powerOver);
  dom.powerPct.textContent = `${powerPercent}% used`;
}

function appendSystemItem(list, subsystem, model, forPrint) {
  const li = document.createElement('li');
  if (!forPrint) li.append(svgIcon('i-check'));
  const name = document.createElement('span');
  name.textContent = subsystem.name;
  const meta = document.createElement('span');
  meta.className = 'sys-meta';
  const mass = subsystemMass(subsystem.id, model.frame);
  meta.textContent = `${mass.toFixed(2)} kg · ${subsystem.power.toFixed(1)} W`;
  li.append(name);
  // The print layout has a simpler list; the dialog list keeps the meta aligned.
  li.append(meta);
  list.append(li);
}

function appendEmptySystemItem(list, forPrint) {
  const li = document.createElement('li');
  li.className = 'is-empty';
  li.textContent = 'No core systems selected';
  list.append(li);
}

function renderBrief(model, copy) {
  const displayName = state.name.trim() || 'Untitled mission';
  const typeLabel = MISSION_TYPES[state.missionType];
  const orbit = ORBITS[state.orbit];
  const payload = model.payload;
  const date = formatDate(new Date());
  const payloadLine = state.payload === 'none'
    ? 'No payload — bus only'
    : `${payload.label} · +${payload.mass.toFixed(2)} kg, +${payload.power.toFixed(1)} W`;

  /* Dialog */
  dom.briefName.textContent = displayName;
  dom.briefMeta.textContent = `${typeLabel} · ${orbit.short}`;
  dom.briefStatus.dataset.tone = copy.tone;
  dom.briefStatusText.textContent = copy.status;
  dom.briefFrame.textContent = state.frame;
  dom.briefDims.textContent = model.frame.dims;
  dom.briefMass.textContent = `${model.mass.toFixed(2)} kg`;
  dom.briefMassCap.textContent = `of ${model.massLimit.toFixed(2)} kg allowance`;
  dom.briefPower.textContent = `${model.power.toFixed(2)} W`;
  dom.briefPowerCap.textContent = `of ${model.generation.toFixed(2)} W solar`;
  dom.briefPayload.textContent = payloadLine;
  dom.briefReadout.textContent = copy.readout;
  dom.briefDate.textContent = date;

  dom.briefSystems.replaceChildren();
  if (model.activeSubsystems.length === 0) {
    appendEmptySystemItem(dom.briefSystems, false);
  } else {
    for (const subsystem of model.activeSubsystems) appendSystemItem(dom.briefSystems, subsystem, model, false);
  }

  /* Print-only sheet */
  dom.printName.textContent = displayName;
  dom.printMeta.textContent = `${typeLabel} · ${orbit.label}`;
  dom.printDate.textContent = date;
  dom.printFrame.textContent = state.frame;
  dom.printDims.textContent = model.frame.dims;
  dom.printMass.textContent = `${model.mass.toFixed(2)} kg`;
  dom.printMassCap.textContent = `of ${model.massLimit.toFixed(2)} kg allowance`;
  dom.printPower.textContent = `${model.power.toFixed(2)} W`;
  dom.printPowerCap.textContent = `of ${model.generation.toFixed(2)} W solar`;
  dom.printStatus.textContent = copy.status;
  dom.printStatusText.textContent = copy.readout;
  dom.printPayload.textContent = payloadLine;

  dom.printSystems.replaceChildren();
  if (model.activeSubsystems.length === 0) {
    appendEmptySystemItem(dom.printSystems, true);
  } else {
    for (const subsystem of model.activeSubsystems) appendSystemItem(dom.printSystems, subsystem, model, true);
  }
}

function render() {
  const model = compute(state);
  const copy = budgetCopy(model, state);

  renderFrame(model);
  renderSystems(model);
  renderPreview(model);
  renderBudgets(model, copy);
  renderBrief(model, copy);

  applyModelFrame(model.frame);
  sizeSatellite();

  window.requestAnimationFrame(updateSticky);
}

function applyModelFrame(frame) {
  dom.satellite.style.setProperty('--cols', String(frame.cols));
  dom.satellite.style.setProperty('--rows', String(frame.rows));
  dom.satellite.style.setProperty('--layers', String(frame.layers));
}

/* ---------- Satellite sizing & rotation ---------- */
function sizeSatellite() {
  const frame = FRAMES[state.frame];
  const viewport = dom.satViewport;
  const viewportWidth = viewport.clientWidth;
  const viewportHeight = viewport.clientHeight;
  if (!viewportWidth || !viewportHeight) return;

  const maxHeight = Math.max(150, Math.min(viewportHeight - 16, 322));
  const maxFootprint = Math.max(140, viewportWidth - 20);
  const footprint = frame.w * 0.9 + frame.d * 0.58;
  const frameHeight = maxHeight * (FRAME_DISPLAY_SCALE[state.frame] || 1);
  const scale = Math.min(frameHeight / frame.h, maxFootprint / footprint);

  dom.satellite.style.setProperty('--w', `${(frame.w * scale).toFixed(2)}px`);
  dom.satellite.style.setProperty('--d', `${(frame.d * scale).toFixed(2)}px`);
  dom.satellite.style.setProperty('--h', `${(frame.h * scale).toFixed(2)}px`);
}

function normalizeYaw(value) {
  let yaw = ((value + 180) % 360 + 360) % 360 - 180;
  if (yaw === -180) yaw = 180;
  return yaw;
}

function applyRotation() {
  dom.satellite.style.transform = `rotateX(${camera.pitch}deg) rotateY(${camera.yaw}deg)`;
}

function resetView(animate = true) {
  camera.yaw = camera.defaultYaw;
  camera.pitch = camera.defaultPitch;
  clearTimeout(camera.smoothTimer);
  if (animate) {
    dom.satellite.classList.add('is-smooth');
    camera.smoothTimer = window.setTimeout(() => dom.satellite.classList.remove('is-smooth'), 640);
  } else {
    dom.satellite.classList.remove('is-smooth');
  }
  applyRotation();
}

function beginDrag(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  try {
    dom.satViewport.focus({ preventScroll: true });
  } catch (error) { /* focus is a nice-to-have for keyboard users */ }
  camera.dragging = true;
  camera.pointerId = event.pointerId;
  camera.startX = event.clientX;
  camera.startY = event.clientY;
  camera.startYaw = camera.yaw;
  camera.startPitch = camera.pitch;
  dom.satellite.classList.remove('is-smooth');
  clearTimeout(camera.smoothTimer);
  dom.satViewport.classList.add('is-dragging');
  try {
    dom.satViewport.setPointerCapture(event.pointerId);
  } catch (error) { /* pointer capture is a progressive enhancement */ }
  if (event.pointerType === 'mouse') event.preventDefault();
}

function moveDrag(event) {
  if (!camera.dragging || event.pointerId !== camera.pointerId) return;
  const dx = event.clientX - camera.startX;
  const dy = event.clientY - camera.startY;
  camera.yaw = normalizeYaw(camera.startYaw + dx * 0.55);
  camera.pitch = clamp(camera.startPitch - dy * 0.36, camera.minPitch, camera.maxPitch);
  applyRotation();
}

function endDrag(event) {
  if (!camera.dragging) return;
  if (event && event.pointerId !== undefined && event.pointerId !== camera.pointerId) return;
  camera.dragging = false;
  camera.pointerId = null;
  dom.satViewport.classList.remove('is-dragging');
  try {
    if (event && event.pointerId !== undefined) dom.satViewport.releasePointerCapture(event.pointerId);
  } catch (error) { /* already released */ }
}

function handleViewportKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  let handled = true;
  switch (event.key) {
    case 'ArrowLeft':
      camera.yaw = normalizeYaw(camera.yaw - 8);
      break;
    case 'ArrowRight':
      camera.yaw = normalizeYaw(camera.yaw + 8);
      break;
    case 'ArrowUp':
      camera.pitch = clamp(camera.pitch - 5, camera.minPitch, camera.maxPitch);
      break;
    case 'ArrowDown':
      camera.pitch = clamp(camera.pitch + 5, camera.minPitch, camera.maxPitch);
      break;
    case 'Home':
    case '0':
      camera.yaw = camera.defaultYaw;
      camera.pitch = camera.defaultPitch;
      break;
    default:
      handled = false;
  }
  if (!handled) return;
  event.preventDefault();
  dom.satellite.classList.remove('is-smooth');
  clearTimeout(camera.smoothTimer);
  applyRotation();
}

/* ---------- Sticky preview (only when the whole column fits) ---------- */
function updateSticky() {
  if (!dom.previewColumn) return;
  const canStick = window.innerWidth > 1100 && window.innerHeight >= dom.previewColumn.scrollHeight + 98;
  dom.previewColumn.classList.toggle('can-stick', canStick);
}

/* ---------- Primary navigation state ---------- */
function setActiveNav(sectionId) {
  for (const link of dom.navLinks) {
    const active = link.getAttribute('href') === `#${sectionId}`;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

function initNavSpy() {
  if (!('IntersectionObserver' in window)) return;
  const sections = [dom.designerSection, dom.basicsSection].filter(Boolean);
  if (!sections.length) return;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) setActiveNav(entry.target.id);
    }
  }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
  for (const section of sections) observer.observe(section);
}

/* ---------- Toast & dialogs ---------- */
function showToast(message) {
  dom.toastText.textContent = message;
  dom.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), 3400);
}

function syncModalBodyState() {
  const anyOpen = dom.briefDialog.open || dom.resetDialog.open;
  document.body.classList.toggle('modal-open', anyOpen);
}

function openBrief() {
  const model = compute(state);
  renderBrief(model, budgetCopy(model, state));
  resetBriefActions();
  dom.briefFeedback.textContent = '';
  dom.briefFeedback.removeAttribute('data-state');
  if (typeof dom.briefDialog.showModal === 'function') {
    dom.briefDialog.showModal();
  } else {
    dom.briefDialog.setAttribute('open', '');
  }
  syncModalBodyState();
}

function closeBrief() {
  if (typeof dom.briefDialog.close === 'function') dom.briefDialog.close();
  else dom.briefDialog.removeAttribute('open');
  syncModalBodyState();
}

function openReset() {
  if (typeof dom.resetDialog.showModal === 'function') {
    dom.resetDialog.showModal();
  } else {
    dom.resetDialog.setAttribute('open', '');
  }
  syncModalBodyState();
}

function closeReset() {
  if (typeof dom.resetDialog.close === 'function') dom.resetDialog.close();
  else dom.resetDialog.removeAttribute('open');
  syncModalBodyState();
}

function resetBriefActions() {
  clearTimeout(feedbackTimer);
  const labels = new Map([
    [dom.downloadJsonBtn, 'Download JSON'],
    [dom.copySummaryBtn, 'Copy summary'],
    [dom.printBriefBtn, 'Print / save PDF']
  ]);
  for (const [button, label] of labels) {
    const span = button.querySelector('span:not(.btn-orb)');
    if (span) span.textContent = label;
  }
}

function setBriefFeedback(message, stateKind = 'ok') {
  dom.briefFeedback.textContent = message;
  dom.briefFeedback.dataset.state = stateKind;
}

function setButtonLabel(button, label) {
  const span = button.querySelector('span:not(.btn-orb)');
  if (span) span.textContent = label;
}

/* ---------- Export helpers ---------- */
function buildExport(model, copy) {
  const displayName = state.name.trim() || 'Untitled mission';
  return {
    generator: 'VoxelSat',
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mission: {
      name: displayName,
      type: MISSION_TYPES[state.missionType],
      orbit: ORBITS[state.orbit].label
    },
    frame: {
      formFactor: state.frame,
      units: model.frame.units,
      dimensionsMm: { width: model.frame.w, depth: model.frame.d, height: model.frame.h },
      dimensions: model.frame.dims,
      massAllowanceKg: model.massLimit,
      solarEstimateW: model.generation
    },
    payload: {
      id: state.payload,
      name: model.payload.label,
      massKg: model.payload.mass,
      powerW: model.payload.power
    },
    subsystems: model.activeSubsystems.map((item) => ({
      id: item.id,
      name: item.name,
      massKg: round2(item.mass),
      powerW: round2(item.power)
    })),
    budgets: {
      mass: {
        estimateKg: round2(model.mass),
        allowanceKg: model.massLimit,
        marginKg: round2(model.massLimit - model.mass),
        percentUsed: percentOf(model.massRatio),
        status: model.empty ? 'empty' : model.massOver ? 'over' : model.massTone === 'warn' ? 'tight' : 'within'
      },
      power: {
        estimateW: round2(model.power),
        solarEstimateW: model.generation,
        marginW: round2(model.generation - model.power),
        percentUsed: percentOf(model.powerRatio),
        status: model.empty ? 'empty' : model.powerOver ? 'over' : model.powerTone === 'warn' ? 'tight' : 'within'
      }
    },
    status: {
      label: copy.status,
      tone: copy.tone,
      summary: copy.message
    },
    assumptions: [
      'Frame dimensions and mass allowances follow the CubeSat Design Specification (CDS Rev. 14.1) for 1U, 2U, 3U, 6U and 12U.',
      'Solar generation assumes 2 W per U orbit-average.',
      'Subsystem mass and power figures are simplified planning averages, not a bill of materials.',
      'This is a concept-stage estimate and is not flight-ready.'
    ]
  };
}

function buildSummaryText(model, copy) {
  const displayName = state.name.trim() || 'Untitled mission';
  const lines = [
    `# ${displayName} — CubeSat concept brief`,
    '',
    `- Mission type: ${MISSION_TYPES[state.missionType]}`,
    `- Target orbit: ${ORBITS[state.orbit].label}`,
    `- Frame: ${state.frame} (${model.frame.dims})`,
    `- Mass: ${model.mass.toFixed(2)} kg of ${model.massLimit.toFixed(2)} kg allowance (${percentOf(model.massRatio)}%)`,
    `- Power: ${model.power.toFixed(2)} W load against a ${model.generation.toFixed(2)} W solar estimate (${percentOf(model.powerRatio)}%)`,
    `- Budget status: ${copy.status}`,
    `- Payload: ${state.payload === 'none' ? 'No payload — bus only' : `${model.payload.label} (+${model.payload.mass.toFixed(2)} kg, +${model.payload.power.toFixed(1)} W)`}`,
    '',
    '## Core systems'
  ];

  if (model.activeSubsystems.length === 0) {
    lines.push('- None selected');
  } else {
    for (const item of model.activeSubsystems) {
      lines.push(`- ${item.name}: ${item.mass.toFixed(2)} kg, ${item.power.toFixed(1)} W`);
    }
  }

  lines.push(
    '',
    '## Budget read-out',
    copy.message,
    '',
    'Planning estimates only. Frame dimensions and mass allowances follow CDS Rev. 14.1; solar assumes 2 W per U.',
    'Generated with VoxelSat — a CubeSat concept designer.'
  );
  return lines.join('\n');
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) { /* fall through to the legacy path */ }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    document.body.append(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

function downloadJson() {
  const model = compute(state);
  const copy = budgetCopy(model, state);
  const payload = buildExport(model, copy);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const displayName = state.name.trim() || 'Untitled mission';
  link.href = url;
  link.download = `voxelsat-${slugify(displayName)}-${state.frame.toLowerCase()}.json`;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  setButtonLabel(dom.downloadJsonBtn, 'Downloaded ✓');
  setBriefFeedback('JSON downloaded — check your downloads folder.');
}

async function copySummary() {
  const model = compute(state);
  const copy = budgetCopy(model, state);
  const ok = await copyToClipboard(buildSummaryText(model, copy));
  if (ok) {
    setButtonLabel(dom.copySummaryBtn, 'Copied ✓');
    setBriefFeedback('Summary copied to your clipboard.');
  } else {
    setBriefFeedback('Clipboard unavailable here. Try Download JSON instead.', 'error');
  }
}

function printBrief() {
  const model = compute(state);
  renderBrief(model, budgetCopy(model, state));
  setBriefFeedback('Opening the print dialog — choose “Save as PDF” to keep a copy.');
  window.print();
}

/* ---------- Reset ---------- */
function resetDesign() {
  clearTimeout(saveTimer);
  saveTimer = null;
  state = freshState();
  syncControls();
  resetView(false);
  render();
  persist();
  resetBriefActions();
  closeReset();
  showToast('Design reset to the starting 3U setup.');
}

function syncControls() {
  dom.missionName.value = state.name;
  dom.missionType.value = state.missionType;
  dom.orbit.value = state.orbit;
  dom.payload.value = state.payload;
  for (const input of dom.subsystemInputs) {
    input.checked = Boolean(state.subsystems[input.dataset.subsystem]);
  }
  for (const input of dom.frameInputs) {
    input.checked = input.value === state.frame;
  }
}

/* ---------- Events ---------- */
function bindEvents() {
  const flushPendingSave = () => {
    if (saveTimer !== null) persist();
  };
  window.addEventListener('pagehide', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingSave();
  });

  for (const input of dom.frameInputs) {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      state.frame = input.value;
      render();
      queueSave();
    });
  }

  dom.missionName.addEventListener('input', () => {
    state.name = dom.missionName.value.slice(0, 32);
    render();
    queueSave();
  });

  dom.missionType.addEventListener('change', () => {
    state.missionType = dom.missionType.value;
    render();
    queueSave();
  });

  dom.orbit.addEventListener('change', () => {
    state.orbit = dom.orbit.value;
    render();
    queueSave();
  });

  dom.payload.addEventListener('change', () => {
    state.payload = dom.payload.value;
    render();
    queueSave();
  });

  for (const input of dom.subsystemInputs) {
    input.addEventListener('change', () => {
      state.subsystems[input.dataset.subsystem] = input.checked;
      render();
      queueSave();
    });
  }

  dom.resetBtn.addEventListener('click', openReset);
  dom.exportBtn.addEventListener('click', openBrief);

  dom.briefCloseBtn.addEventListener('click', closeBrief);
  dom.briefDialog.addEventListener('click', (event) => {
    if (event.target === dom.briefDialog) closeBrief();
  });
  dom.briefDialog.addEventListener('close', syncModalBodyState);

  dom.resetCloseBtn.addEventListener('click', closeReset);
  dom.resetCancelBtn.addEventListener('click', closeReset);
  dom.resetConfirmBtn.addEventListener('click', resetDesign);
  dom.resetDialog.addEventListener('click', (event) => {
    if (event.target === dom.resetDialog) closeReset();
  });
  dom.resetDialog.addEventListener('close', syncModalBodyState);

  dom.downloadJsonBtn.addEventListener('click', downloadJson);
  dom.copySummaryBtn.addEventListener('click', copySummary);
  dom.printBriefBtn.addEventListener('click', printBrief);

  window.addEventListener('beforeprint', () => {
    const model = compute(state);
    renderBrief(model, budgetCopy(model, state));
  });

  /* Satellite drag + keyboard rotation */
  dom.satViewport.addEventListener('pointerdown', beginDrag);
  dom.satViewport.addEventListener('pointermove', moveDrag);
  dom.satViewport.addEventListener('pointerup', endDrag);
  dom.satViewport.addEventListener('pointercancel', endDrag);
  dom.satViewport.addEventListener('lostpointercapture', () => {
    if (camera.dragging) endDrag();
  });
  dom.satViewport.addEventListener('keydown', handleViewportKey);
  dom.satViewport.addEventListener('dblclick', () => resetView(true));
  dom.satViewport.addEventListener('dragstart', (event) => event.preventDefault());
  dom.resetViewBtn.addEventListener('click', () => resetView(true));

  window.addEventListener('resize', () => {
    sizeSatellite();
    updateSticky();
  });

  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(() => {
      sizeSatellite();
      updateSticky();
    });
    resizeObserver.observe(dom.previewStage);
  }

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (dom.briefDialog.open) closeBrief();
    if (dom.resetDialog.open) closeReset();
  });
}

/* ---------- Init ---------- */
function init() {
  dom.year.textContent = String(new Date().getFullYear());
  syncControls();
  resetView(false);
  render();
  bindEvents();
  initNavSpy();

  if (!loaded.restored) {
    persist();
  } else {
    setSaveStatus('saved');
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      sizeSatellite();
      updateSticky();
    });
  }
  window.requestAnimationFrame(() => {
    sizeSatellite();
    updateSticky();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
