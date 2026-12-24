import React from 'react';
import { createRoot } from 'react-dom/client';
import type { LevelDefinition } from './core/blockTypes';
import { FIXED_DT, isRayActive } from './core/rules';
import { EditorController } from './editor/EditorController';
import { EditorOverlay } from './editor/EditorOverlay';
import { EditorState } from './editor/EditorState';
import { InputController } from './engine/InputController';
import { getNextLevelId, loadLevel, type LevelId } from './engine/LevelLoader';
import { SceneManager } from './engine/SceneManager';
import { SoundFX } from './engine/SoundFX';
import { VoicePlayer } from './engine/VoicePlayer';
import { DialogueManager } from './game/DialogueManager';
import { Simulation, type SimEvent } from './game/Simulation';
import { DialogueBox } from './ui/DialogueBox';
import { HudOverlay, type HudActions, type HudSnapshot } from './ui/HudOverlay';

const canvasContainer = document.getElementById('canvas-container')!;
const hudContainer = document.getElementById('hud-root')!;

let currentLevelId: LevelId = 'level01';
let sim = new Simulation(loadLevel(currentLevelId));
const sceneManager = new SceneManager(canvasContainer);
const sfx = new SoundFX();
const voicePlayer = new VoicePlayer(sfx);
let dialogueManager = new DialogueManager(sim.level, (line) => voicePlayer.playLine(line));

let editorActive = false;
let isPlaytestingEditor = false;
const initialDraft = EditorState.loadDraftFromStorage() ?? loadLevel(currentLevelId);
const editorState = new EditorState(initialDraft);
const editorController = new EditorController(sceneManager, editorState, () => {
  refreshEditorScene();
});

sceneManager.loadLevelVisuals(sim);

let splitMenuOpen = false;
const hudRoot = createRoot(hudContainer);
let lastHudKey = '';

function loadPlayableDefinition(def: LevelDefinition, fromEditorPlaytest: boolean): void {
  splitMenuOpen = false;
  voicePlayer.stop();
  isPlaytestingEditor = fromEditorPlaytest;
  sim = new Simulation(def);
  dialogueManager = new DialogueManager(sim.level, (line) => voicePlayer.playLine(line));
  sceneManager.loadLevelVisuals(sim);
  sfx.playSelect();
  dialogueManager.triggerLevelStart();
  renderUi(true);
}

function switchLevel(levelId: LevelId): void {
  currentLevelId = levelId;
  loadPlayableDefinition(loadLevel(levelId), false);
}

function refreshEditorScene(): void {
  const def = editorState.toLevelDefinition();
  sim = new Simulation(def);
  dialogueManager = new DialogueManager(sim.level, (line) => voicePlayer.playLine(line));
  sceneManager.loadLevelVisuals(sim);
  editorController.rebuildZoneHelpers();
  renderUi(true);
}

function openEditor(loadCurrentLevelIfFresh: boolean = false): void {
  if (editorActive) return;
  editorActive = true;
  splitMenuOpen = false;
  voicePlayer.stop();
  if (loadCurrentLevelIfFresh && !isPlaytestingEditor && !EditorState.loadDraftFromStorage()) {
    editorState.loadLevel(loadLevel(currentLevelId), false);
  }
  refreshEditorScene();
  editorController.activate();
  editorController.focusOnLevel();
  renderUi(true);
}

function closeEditorToGame(): void {
  if (!editorActive) return;
  editorActive = false;
  editorController.deactivate();
  switchLevel(currentLevelId);
}

function startPlaytestFromEditor(): void {
  const def = editorState.toLevelDefinition();
  editorActive = false;
  editorController.deactivate();
  loadPlayableDefinition(def, true);
}

function triggerNearbyInteract(): void {
  if (editorActive || dialogueManager.isBlockingActive()) return;
  const target = sim.getNearbyInteractable();
  if (!target) return;

  closeSplitMenuIfNeeded();
  if (target.kind === 'npc') {
    dialogueManager.startDialogue(target.npc.dialogueId);
    renderUi(true);
    return;
  }

  const blockId = target.block.id;
  if (target.block.recruitDialogueId) {
    dialogueManager.startDialogue(target.block.recruitDialogueId, () => {
      sim.recruitBlock(blockId);
      renderUi(true);
    });
  } else {
    sim.recruitBlock(blockId);
  }
  renderUi(true);
}

function buildHudSnapshot(): HudSnapshot {
  const selected = sim.getSelectedBlock();
  return {
    levelId: currentLevelId,
    hasNextLevel: !isPlaytestingEditor && getNextLevelId(currentLevelId) !== null,
    activeMode: sim.activeMode,
    selectedValue: selected?.value ?? 1,
    selectedDimensions: selected ? { ...selected.dimensions } : { x: 1, y: 1, z: 1 },
    selectedShapeMode: selected?.shapeMode ?? 'RECTANGLE',
    hasRayAbility: selected?.hasRayAbility ?? false,
    isRayActive: selected ? isRayActive(selected) : false,
    recruitedCount: sim.getRecruitedCount(),
    allowedActions: {
      combine: sim.isActionAllowed('combine'),
      split: sim.isActionAllowed('split'),
      rearrange: sim.isActionAllowed('rearrange'),
      stepSquad: sim.isActionAllowed('stepSquad'),
      irregular: sim.isActionAllowed('irregular'),
    },
    canCombine: sim.isActionAllowed('combine') && sim.getCombinePartner() !== null,
    canInteract: !dialogueManager.isBlockingActive() && sim.getNearbyInteractable() !== null,
    blockingDialogue: dialogueManager.getBlockingView(),
    bannerDialogue: dialogueManager.getBannerLine(),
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
      case 'blockRecruited':
        sfx.playRecruit();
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
      case 'switchMismatch':
        sfx.playBonk();
        break;
      case 'switchPressed':
        sfx.playSwitchPress();
        break;
      case 'gateOpened':
        sfx.playGateOpen();
        break;
      case 'gateClosed':
        sfx.playGateClose();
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

// Hidden creator toggle: press F2 anytime to enter/exit the 2D/3D Level Designer
window.addEventListener('keydown', (e) => {
  if (e.code === 'F2') {
    e.preventDefault();
    if (editorActive) {
      startPlaytestFromEditor();
    } else {
      openEditor(true);
    }
  }
});

const input = new InputController(sceneManager.renderer.domElement, {
  getActiveMode: () => sim.activeMode,
  getCameraYawQuadrant: () => sceneManager.getCameraYawQuadrant(),
  isEditorActive: () => editorActive,
  isDialogueBlocking: () => dialogueManager.isBlockingActive(),
  onAdvanceDialogue: () => {
    dialogueManager.advance();
    renderUi(true);
  },
  onInteract: () => {
    triggerNearbyInteract();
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
  onCycleIrregular: () => {
    closeSplitMenuIfNeeded();
    sim.cycleIrregular();
  },
  onCombine: () => {
    closeSplitMenuIfNeeded();
    sim.combineWithNearest();
  },
  onToggleSplitMenu: () => {
    if (!sim.isActionAllowed('split')) return;
    const selected = sim.getSelectedBlock();
    if (!selected || selected.value < 2 || selected.ridingTrackId !== null) return;
    splitMenuOpen = !splitMenuOpen;
    renderUi(true);
  },
  onCycleSelection: () => {
    closeSplitMenuIfNeeded();
    sim.cycleSelection();
  },
  onSelectTargetAtPoint: (clientX, clientY) => {
    const hit = sceneManager.raycastTarget(clientX, clientY);
    if (!hit) return;

    const nearby = sim.getNearbyInteractable();
    if (hit.kind === 'npc') {
      if (nearby?.kind === 'npc' && nearby.npc.id === hit.id) {
        triggerNearbyInteract();
      }
      return;
    }

    const clickedBlock = sim.blocks.find((b) => b.id === hit.id);
    if (!clickedBlock) return;
    if (!clickedBlock.isRecruited) {
      if (nearby?.kind === 'recruitBlock' && nearby.block.id === hit.id) {
        triggerNearbyInteract();
      }
      return;
    }

    closeSplitMenuIfNeeded();
    sim.selectBlock(hit.id);
  },
});

const hudActions: HudActions = {
  onMoveDir: (dirX, dirZ = 0) => {
    if (dialogueManager.isBlockingActive()) return;
    if (dirX !== 0 || dirZ !== 0) closeSplitMenuIfNeeded();
    input.setTouchMove(dirX, dirZ);
  },
  onJump: (pressed) => {
    if (dialogueManager.isBlockingActive()) return;
    if (pressed) closeSplitMenuIfNeeded();
    input.setTouchJump(pressed);
  },
  onCycleRectangle: () => {
    if (dialogueManager.isBlockingActive()) return;
    closeSplitMenuIfNeeded();
    sim.cycleRectangle();
  },
  onRotateCameraLeft: () => {
    if (dialogueManager.isBlockingActive()) return;
    if (sceneManager.rotateCamera(-1)) {
      sfx.playRotate(-1);
    }
  },
  onRotateCameraRight: () => {
    if (dialogueManager.isBlockingActive()) return;
    if (sceneManager.rotateCamera(1)) {
      sfx.playRotate(1);
    }
  },
  onToggleStepSquad: () => {
    if (dialogueManager.isBlockingActive()) return;
    closeSplitMenuIfNeeded();
    sim.toggleStepSquad();
  },
  onCombine: () => {
    if (dialogueManager.isBlockingActive()) return;
    closeSplitMenuIfNeeded();
    sim.combineWithNearest();
  },
  onInteract: () => {
    triggerNearbyInteract();
  },
  onAdvanceDialogue: () => {
    dialogueManager.advance();
    renderUi(true);
  },
  onToggleSplitMenu: () => {
    if (dialogueManager.isBlockingActive() || !sim.isActionAllowed('split')) return;
    const selected = sim.getSelectedBlock();
    if (!selected || selected.value < 2 || selected.ridingTrackId !== null) return;
    splitMenuOpen = !splitMenuOpen;
    renderUi(true);
  },
  onChooseSplit: (left, right) => {
    splitMenuOpen = false;
    sim.splitSelected(left, right);
    renderUi(true);
  },
  onCloseSplitMenu: () => {
    splitMenuOpen = false;
    renderUi(true);
  },
  onCycleSelection: () => {
    if (dialogueManager.isBlockingActive()) return;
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
    voicePlayer.stop();
    sim.reset();
    dialogueManager.reset();
    sceneManager.loadLevelVisuals(sim);
    sfx.playSelect();
    dialogueManager.triggerLevelStart();
    renderUi(true);
  },
  onToggleMute: () => {
    const muted = sfx.toggleMute();
    voicePlayer.setMuted(muted);
    renderUi(true);
  },
};

function renderUi(force: boolean = false): void {
  if (editorActive) {
    const hover = editorController.getHoverCell();
    const blocking = dialogueManager.getBlockingView();
    const banner = dialogueManager.getBannerLine();
    const key = `edit:${editorState.version}:${editorState.viewMode}:${editorState.placementMode3D}:${editorState.activeZ}:${editorState.activeY}:${editorState.tool}:${hover ? `${hover.x},${hover.y},${hover.z}` : 'none'}:${blocking ? `${blocking.scriptId}:${blocking.lineIndex}` : ''}:${banner?.id ?? ''}`;
    if (!force && key === lastHudKey) return;
    lastHudKey = key;

    hudRoot.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(EditorOverlay, {
          state: editorState,
          hoverCell: hover,
          onRefresh: () => refreshEditorScene(),
          onLoadBuiltIn: (id) => {
            editorState.loadLevel(loadLevel(id), true);
            refreshEditorScene();
            editorController.focusOnLevel();
          },
          onPlaytest: () => startPlaytestFromEditor(),
          onPreviewDialogue: (scriptId) => {
            dialogueManager.startDialogue(scriptId);
            renderUi(true);
          },
          onCloseEditor: () => closeEditorToGame(),
        }),
        React.createElement(DialogueBox, {
          blocking,
          banner,
          onAdvance: () => {
            dialogueManager.advance();
            renderUi(true);
          },
        })
      )
    );
    return;
  }

  const snap = buildHudSnapshot();
  const key = `play:${isPlaytestingEditor}:${JSON.stringify(snap)}`;
  if (!force && key === lastHudKey) return;
  lastHudKey = key;

  hudRoot.render(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(HudOverlay, { state: snap, actions: hudActions }),
      isPlaytestingEditor
        ? React.createElement(
            'button',
            {
              type: 'button',
              className: 'playtest-return-pill',
              onClick: () => openEditor(false),
            },
            '✎ Back to Editor (F2)'
          )
        : null
    )
  );
}

// Check hidden `?editor=1` URL parameter at boot
const params = new URLSearchParams(window.location.search);
if (params.get('editor') === '1') {
  openEditor(true);
} else {
  dialogueManager.triggerLevelStart();
  renderUi(true);
}

let lastTime = performance.now();
let accumulator = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);

  const frameDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  dialogueManager.updateBanner(frameDt);

  if (editorActive) {
    editorController.update(frameDt);
    sceneManager.syncEntities(sim, [], frameDt);
    sceneManager.render();
    renderUi(false);
    return;
  }

  const pausedByDialogue = dialogueManager.isBlockingActive();
  const allEvents: SimEvent[] = [];
  allEvents.push(...sim.consumeEvents());

  if (!pausedByDialogue) {
    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      const simInput = input.pollSimInput();
      sim.step(simInput, FIXED_DT);
      allEvents.push(...sim.consumeEvents());
      accumulator -= FIXED_DT;
      if (dialogueManager.isBlockingActive()) {
        accumulator = 0;
        break;
      }
    }

    const sel = sim.getSelectedBlock();
    if (sel) {
      dialogueManager.checkZoneTriggers(sel, sim.activeMode);
    }
  } else {
    accumulator = 0;
  }

  if (allEvents.length > 0) {
    handleEvents(allEvents);
    dialogueManager.processSimEvents(allEvents);
  }

  sceneManager.syncEntities(sim, allEvents, frameDt);
  sceneManager.render();
  renderUi(false);
}

requestAnimationFrame(tick);
