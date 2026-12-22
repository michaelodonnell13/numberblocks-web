import type { LevelMode } from '../core/blockTypes';
import type { SimInput } from '../game/Simulation';

export interface InputCallbacks {
  getActiveMode: () => LevelMode;
  getCameraYawQuadrant: () => 0 | 1 | 2 | 3;
  isEditorActive: () => boolean;
  isDialogueBlocking: () => boolean;
  onAdvanceDialogue: () => void;
  onInteract: () => void;
  onCycleRectangle: () => void;
  onRotateCameraLeft: () => void;
  onRotateCameraRight: () => void;
  onToggleStepSquad: () => void;
  onCycleIrregular: () => void;
  onCombine: () => void;
  onToggleSplitMenu: () => void;
  onCycleSelection: () => void;
  onSelectTargetAtPoint: (clientX: number, clientY: number) => void;
}

/**
 * Unifies keyboard controls (WASD/Arrows, Space, R, Q/E camera orbit, T, F, C, X, Tab)
 * with adaptive 2D/3D touch HUD buttons and camera-relative 3D movement.
 */
export class InputController {
  private readonly keysDown = new Set<string>();
  private touchMoveX: -1 | 0 | 1 = 0;
  private touchMoveZ: -1 | 0 | 1 = 0;
  private touchJumpHeld = false;
  private jumpEdgeQueued = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  public setTouchMove(dirX: -1 | 0 | 1, dirZ: -1 | 0 | 1 = 0): void {
    this.touchMoveX = dirX;
    this.touchMoveZ = dirZ;
  }

  public setTouchJump(pressed: boolean): void {
    if (pressed && !this.touchJumpHeld) {
      this.jumpEdgeQueued = true;
    }
    this.touchJumpHeld = pressed;
  }

  /**
   * Consumes one-shot edge triggers (like jumpPressed) for the fixed simulation tick
   * and maps screen-relative directions into world X/Z using the 3D camera yaw quadrant.
   */
  public pollSimInput(): SimInput {
    const mode = this.callbacks.getActiveMode();

    const left = this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA');
    const right = this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD');
    let screenX: -1 | 0 | 1 = 0;
    if (left && !right) screenX = -1;
    else if (right && !left) screenX = 1;
    else if (this.touchMoveX !== 0) screenX = this.touchMoveX;

    let screenZ: -1 | 0 | 1 = 0;
    if (mode === 'MODE_3D') {
      const up = this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW');
      const down = this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS');
      if (up && !down) screenZ = -1;
      else if (down && !up) screenZ = 1;
      else if (this.touchMoveZ !== 0) screenZ = this.touchMoveZ;
    }

    let moveX: -1 | 0 | 1 = screenX;
    let moveZ: -1 | 0 | 1 = screenZ;

    if (mode === 'MODE_3D') {
      const quadrant = this.callbacks.getCameraYawQuadrant();
      switch (quadrant) {
        case 0:
          moveX = screenX;
          moveZ = screenZ;
          break;
        case 1:
          moveX = screenZ;
          moveZ = (screenX === 0 ? 0 : -screenX) as -1 | 0 | 1;
          break;
        case 2:
          moveX = (screenX === 0 ? 0 : -screenX) as -1 | 0 | 1;
          moveZ = (screenZ === 0 ? 0 : -screenZ) as -1 | 0 | 1;
          break;
        case 3:
          moveX = (screenZ === 0 ? 0 : -screenZ) as -1 | 0 | 1;
          moveZ = screenX;
          break;
      }
    }

    const jumpHeld =
      this.touchJumpHeld ||
      this.keysDown.has('Space') ||
      (mode === 'MODE_2D' && (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW')));

    const jumpPressed = this.jumpEdgeQueued;
    this.jumpEdgeQueued = false;

    return { moveX, moveZ, jumpPressed, jumpHeld };
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.callbacks.isEditorActive()) return;

    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(e.code)
    ) {
      e.preventDefault();
    }

    const firstPress = !this.keysDown.has(e.code);
    this.keysDown.add(e.code);
    if (!firstPress) return;

    if (this.callbacks.isDialogueBlocking()) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.callbacks.onAdvanceDialogue();
      }
      return;
    }

    const mode = this.callbacks.getActiveMode();

    switch (e.code) {
      case 'Space':
        this.jumpEdgeQueued = true;
        break;
      case 'Enter':
      case 'KeyV':
        this.callbacks.onInteract();
        break;
      case 'ArrowUp':
      case 'KeyW':
        if (mode === 'MODE_2D') {
          this.jumpEdgeQueued = true;
        }
        break;
      case 'KeyR':
        this.callbacks.onCycleRectangle();
        break;
      case 'KeyQ':
        this.callbacks.onRotateCameraLeft();
        break;
      case 'KeyE':
        this.callbacks.onRotateCameraRight();
        break;
      case 'KeyT':
        this.callbacks.onToggleStepSquad();
        break;
      case 'KeyF':
        this.callbacks.onCycleIrregular();
        break;
      case 'KeyC':
        this.callbacks.onCombine();
        break;
      case 'KeyX':
        this.callbacks.onToggleSplitMenu();
        break;
      case 'Tab':
        this.callbacks.onCycleSelection();
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysDown.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchJumpHeld = false;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.callbacks.isEditorActive() || this.callbacks.isDialogueBlocking()) return;
    this.callbacks.onSelectTargetAtPoint(e.clientX, e.clientY);
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }
}
