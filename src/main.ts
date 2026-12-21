import React from 'react';
import { createRoot } from 'react-dom/client';
import { FIXED_DT, isRayActive } from './core/rules';
import { InputController } from './engine/InputController';
import { getNextLevelId, loadLevel, type LevelId } from './engine/LevelLoader';
import { SceneManager } from './engine/SceneManager';
import { SoundFX } from './engine/SoundFX';
import { Simulation, type SimEvent } from './game/Simulation';
import { HudOverlay, type HudActions, type HudSnapshot } from './ui/HudOverlay';

const canvasContainer = document.getElementById('canvas-container')!;
const hudContainer = document.getElementById('hud-root')!;

let currentLevelId: LevelId = 'level01';
let sim = new Simulation(loadLevel(currentLevelId));
const sceneManager = new SceneManager(canvasContainer);
const sfx = new SoundFX();

sceneManager.loadLevelVisuals(sim);

let splitMenuOpen = false;
const hudRoot = createRoot(hudContainer);
let lastHudKey = '';

function switchLevel(levelId: LevelId): void {
  currentLevelId = levelId;
  splitMenuOpen = false;
  sim = new Simulation(loadLevel(levelId));
  sceneManager.loadLevelVisuals(sim);
  sfx.playSelect();
  renderHud(true);
}

function buildHudSnapshot(): HudSnapshot {
  const selected = sim.getSelectedBlock();
  return {
    levelId: currentLevelId,
    hasNextLevel: getNextLevelId(currentLevelId) !== null,
    activeMode: sim.activeMode,
    selectedValue: selected?.value ?? 1,
    selectedDimensions: selected ? { ...selected.dimensions } : { x: 1, y: 1, z: 1 },
    selectedShapeMode: selected?.shapeMode ?? 'RECTANGLE',
    hasRayAbility: selected?.hasRayAbility ?? false,
    isRayActive: selected ? isRayActive(selected) : false,
    blockCount: sim.blocks.length,
    canCombine: sim.getCombinePartner() !== null,
    splitMenuOpen,
    muted: sfx.muted,
    goalReached: sim.goalReached,
  };
}

function handleEvents(events: SimEvent[]): void {
  for (const ev of events) {
    switch (ev.type) {
      case 'select':
        sfx.playSelect();
        break;
      case 'jump':
        sfx.playJump(ev.height);
        break;
      case 'land':
        sfx.playLand();
        break;
      case 'reshape':
        sfx.playReshape();
        break;
      case 'rotate':
        sfx.playRotate(ev.direction);
        break;
      case 'dimensionShift':
        sfx.playDimensionShift(ev.toMode === 'MODE_3D');
        break;
      case 'bonk':
      case 'trackMismatch':
        sfx.playBonk();
        break;
      case 'combine':
        sfx.playCombine(ev.value);
        break;
      case 'split':
        sfx.playSplit();
        break;
      case 'mirrorClone':
        sfx.playMirror();
        break;
      case 'rayPickup':
        sfx.playRayPickup();
        break;
      case 'trackStart':
        sfx.playTrackStart();
        break;
      case 'trackEnd':
        sfx.playTrackEnd();
        break;
      case 'respawn':
        sfx.playRespawn();
        break;
      case 'goalReached':
        sfx.playGoal();
        break;
    }
  }
}

function closeSplitMenuIfNeeded(): void {
  if (splitMenuOpen) {
    splitMenuOpen = false;
  }
}

const input = new InputController(sceneManager.renderer.domElement, {
  getActiveMode: () => sim.activeMode,
  getCameraYawQuadrant: () => sceneManager.getCameraYawQuadrant(),
  onCycleRectangle: () => {
    closeSplitMenuIfNeeded();
    sim.cycleRectangle();
  },
  onRotateCameraLeft: () => {
    if (sceneManager.rotateCamera(-1)) {
      sfx.playRotate(-1);
    }
  },
  onRotateCameraRight: () => {
    if (sceneManager.rotateCamera(1)) {
      sfx.playRotate(1);
    }
  },
  onToggleStepSquad: () => {
    closeSplitMenuIfNeeded();
    sim.toggleStepSquad();
  },
  onCycleIrregular: () => {
    closeSplitMenuIfNeeded();
    sim.cycleIrregular();
  },
  onCombine: () => {
    closeSplitMenuIfNeeded();
    sim.combineWithNearest();
  },
  onToggleSplitMenu: () => {
    const selected = sim.getSelectedBlock();
    if (!selected || selected.value < 2 || selected.ridingTrackId !== null) return;
    splitMenuOpen = !splitMenuOpen;
    renderHud(true);
  },
  onCycleSelection: () => {
    closeSplitMenuIfNeeded();
    sim.cycleSelection();
  },
  onSelectBlockAtPoint: (clientX, clientY) => {
    const hitId = sceneManager.raycastBlockId(clientX, clientY);
    if (hitId) {
      closeSplitMenuIfNeeded();
      sim.selectBlock(hitId);
    }
  },
});

const hudActions: HudActions = {
  onMoveDir: (dirX, dirZ = 0) => {
    if (dirX !== 0 || dirZ !== 0) closeSplitMenuIfNeeded();
    input.setTouchMove(dirX, dirZ);
  },
  onJump: (pressed) => {
    if (pressed) closeSplitMenuIfNeeded();
    input.setTouchJump(pressed);
  },
  onCycleRectangle: () => {
    closeSplitMenuIfNeeded();
    sim.cycleRectangle();
  },
  onRotateCameraLeft: () => {
    if (sceneManager.rotateCamera(-1)) {
      sfx.playRotate(-1);
    }
  },
  onRotateCameraRight: () => {
    if (sceneManager.rotateCamera(1)) {
      sfx.playRotate(1);
    }
  },
  onToggleStepSquad: () => {
    closeSplitMenuIfNeeded();
    sim.toggleStepSquad();
  },
  onCombine: () => {
    closeSplitMenuIfNeeded();
    sim.combineWithNearest();
  },
  onToggleSplitMenu: () => {
    const selected = sim.getSelectedBlock();
    if (!selected || selected.value < 2 || selected.ridingTrackId !== null) return;
    splitMenuOpen = !splitMenuOpen;
    renderHud(true);
  },
  onChooseSplit: (left, right) => {
    splitMenuOpen = false;
    sim.splitSelected(left, right);
    renderHud(true);
  },
  onCloseSplitMenu: () => {
    splitMenuOpen = false;
    renderHud(true);
  },
  onCycleSelection: () => {
    closeSplitMenuIfNeeded();
    sim.cycleSelection();
  },
  onSelectLevel: (levelId) => {
    switchLevel(levelId);
  },
  onNextLevel: () => {
    const next = getNextLevelId(currentLevelId);
    if (next) switchLevel(next);
  },
  onReset: () => {
    splitMenuOpen = false;
    sim.reset();
    sceneManager.loadLevelVisuals(sim);
    sfx.playSelect();
    renderHud(true);
  },
  onToggleMute: () => {
    sfx.toggleMute();
    renderHud(true);
  },
};

function renderHud(force: boolean = false): void {
  const snap = buildHudSnapshot();
  const key = JSON.stringify(snap);
  if (!force && key === lastHudKey) return;
  lastHudKey = key;
  hudRoot.render(React.createElement(HudOverlay, { state: snap, actions: hudActions }));
}

renderHud(true);

let lastTime = performance.now();
let accumulator = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);

  const frameDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += frameDt;

  const allEvents: SimEvent[] = [];
  allEvents.push(...sim.consumeEvents());

  while (accumulator >= FIXED_DT) {
    const simInput = input.pollSimInput();
    sim.step(simInput, FIXED_DT);
    allEvents.push(...sim.consumeEvents());
    accumulator -= FIXED_DT;
  }

  if (allEvents.length > 0) {
    handleEvents(allEvents);
  }

  sceneManager.syncEntities(sim, allEvents, frameDt);
  sceneManager.render();
  renderHud(false);
}

requestAnimationFrame(tick);
