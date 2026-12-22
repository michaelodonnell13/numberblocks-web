import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { LevelMode, NumberblockState, Vec3i } from '../core/blockTypes';
import { isRayActive } from '../core/rules';
import { getBlockPalette } from '../core/shapeMath';
import { SHARED_BUBBLE_HOT_TEX, SHARED_BUBBLE_IDLE_TEX } from './NpcMesh';

const SHARED_CUBE_GEO = new RoundedBoxGeometry(0.95, 0.95, 0.95, 4, 0.13);
const SHARED_TRIM_GEO = new RoundedBoxGeometry(0.99, 0.99, 0.91, 3, 0.12);
const RESHAPE_DURATION = 0.15; // seconds (~150ms per spec)
const BONK_DURATION = 0.24;

interface CubeSlot {
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
}

function createFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const eyeY = 108;
  const leftEyeX = 88;
  const rightEyeX = 168;

  for (const ex of [leftEyeX, rightEyeX]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 26, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex + 3, eyeY + 2, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 7, eyeY - 5, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 152, 34, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 110, 150, 0.32)';
  ctx.beginPath();
  ctx.ellipse(54, 150, 16, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(202, 150, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNumberlingTexture(value: number, accentHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const label = String(value);
  const fontSize = label.length >= 2 ? 132 : 164;
  ctx.font = `900 ${fontSize}px 'Nunito', 'Fredoka', 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.lineJoin = 'round';
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(label, 128, 134);

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#1e293b';
  ctx.strokeText(label, 128, 134);

  const color = new THREE.Color(accentHex);
  ctx.fillStyle = `#${color.getHexString()}`;
  ctx.fillText(label, 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRayBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.save();
  ctx.translate(64, 64);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 52 : 24;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#fde047';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#f59e0b';
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArrowBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.beginPath();
  ctx.moveTo(64, 108);
  ctx.lineTo(18, 28);
  ctx.lineTo(110, 28);
  ctx.closePath();
  ctx.fillStyle = '#fde047';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SHARED_FACE_TEX = typeof document !== 'undefined' ? createFaceTexture() : null;
const SHARED_RAY_TEX = typeof document !== 'undefined' ? createRayBadgeTexture() : null;
const SHARED_ARROW_TEX = typeof document !== 'undefined' ? createArrowBadgeTexture() : null;

/**
 * Three.js visual representation of a Numberblock in both MODE_2D and MODE_3D
 * with smooth ~150ms cube tweening, expressive face, Numberling badge,
 * full-footprint selection glow + pointer arrow, Ray aura, bonk wobble, and
 * projected 3D landing shadow.
 */
export class NumberblockMesh {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly cubes: CubeSlot[] = [];

  private readonly faceMesh: THREE.Mesh;
  private readonly numberlingSprite: THREE.Sprite;
  private readonly numberlingMat: THREE.SpriteMaterial;
  private readonly selectionBar: THREE.Mesh;
  private readonly selectionArrow: THREE.Sprite;
  private readonly partnerBar: THREE.Mesh;
  private readonly landingShadow: THREE.Mesh;
  private readonly landingShadowMat: THREE.MeshBasicMaterial;
  private readonly raySprite: THREE.Sprite;
  private readonly rayMat: THREE.SpriteMaterial;
  private readonly recruitBubble: THREE.Sprite;
  private readonly recruitBubbleMat: THREE.SpriteMaterial;
  private wasRecruitNearby = false;

  private lastCellsKey = '';
  private tweenElapsed = RESHAPE_DURATION;
  private bonkElapsed = BONK_DURATION;
  private materialsToDispose: THREE.Material[] = [];
  private texturesToDispose: THREE.Texture[] = [];

  constructor(state: NumberblockState) {
    this.root.add(this.bodyGroup);

    const palette = getBlockPalette(state.value);

    for (let i = 0; i < state.value; i++) {
      const hex = palette.cellColors
        ? palette.cellColors[i % palette.cellColors.length]
        : palette.main;

      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.35,
        metalness: 0.05,
      });
      this.materialsToDispose.push(mat);

      const mesh = new THREE.Mesh(SHARED_CUBE_GEO, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.blockId = state.id;

      if (palette.trim !== undefined) {
        const trimMat = new THREE.MeshStandardMaterial({
          color: palette.trim,
          roughness: 0.35,
          metalness: 0.05,
        });
        this.materialsToDispose.push(trimMat);
        const trimMesh = new THREE.Mesh(SHARED_TRIM_GEO, trimMat);
        trimMesh.position.z = -0.025;
        trimMesh.userData.blockId = state.id;
        mesh.add(trimMesh);
      }

      const cell = state.occupiedCells[i] ?? { x: 0, y: 0, z: 0 };
      const pos = this.cellToLocal(cell);
      mesh.position.copy(pos);

      this.bodyGroup.add(mesh);
      this.cubes.push({
        mesh,
        startPos: pos.clone(),
        targetPos: pos.clone(),
      });
    }

    const faceMat = new THREE.MeshBasicMaterial({
      map: SHARED_FACE_TEX,
      transparent: true,
      depthWrite: false,
    });
    this.materialsToDispose.push(faceMat);
    this.faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), faceMat);
    this.faceMesh.userData.blockId = state.id;
    this.bodyGroup.add(this.faceMesh);

    const numTex = createNumberlingTexture(state.value, palette.trim ?? palette.main);
    this.texturesToDispose.push(numTex);
    this.numberlingMat = new THREE.SpriteMaterial({
      map: numTex,
      transparent: true,
      depthTest: false,
    });
    this.materialsToDispose.push(this.numberlingMat);
    this.numberlingSprite = new THREE.Sprite(this.numberlingMat);
    this.numberlingSprite.scale.set(0.95, 0.95, 1);
    this.numberlingSprite.renderOrder = 20;
    this.bodyGroup.add(this.numberlingSprite);

    this.rayMat = new THREE.SpriteMaterial({
      map: SHARED_RAY_TEX,
      transparent: true,
      depthTest: false,
    });
    this.materialsToDispose.push(this.rayMat);
    this.raySprite = new THREE.Sprite(this.rayMat);
    this.raySprite.scale.set(0.7, 0.7, 1);
    this.raySprite.renderOrder = 21;
    this.raySprite.visible = false;
    this.bodyGroup.add(this.raySprite);

    // Floating 💬 speech bubble shown above unrecruited Numberblocks until spoken to
    this.recruitBubbleMat = new THREE.SpriteMaterial({
      map: SHARED_BUBBLE_IDLE_TEX,
      transparent: true,
      depthTest: false,
    });
    this.materialsToDispose.push(this.recruitBubbleMat);
    this.recruitBubble = new THREE.Sprite(this.recruitBubbleMat);
    this.recruitBubble.scale.set(0.85, 0.85, 1);
    this.recruitBubble.renderOrder = 23;
    this.recruitBubble.visible = false;
    this.recruitBubble.userData.blockId = state.id;
    this.bodyGroup.add(this.recruitBubble);

    // Active selection glowing pedestal bar (visible in both MODE_2D and MODE_3D)
    const barGeo = new RoundedBoxGeometry(1.16, 0.14, 1.16, 3, 0.05);
    const barMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
    });
    this.materialsToDispose.push(barMat);
    this.selectionBar = new THREE.Mesh(barGeo, barMat);
    this.root.add(this.selectionBar);

    // Bouncing golden pointer arrow sprite above selected block (always faces camera from any 3D angle!)
    const arrowMat = new THREE.SpriteMaterial({
      map: SHARED_ARROW_TEX,
      transparent: true,
      depthTest: false,
    });
    this.materialsToDispose.push(arrowMat);
    this.selectionArrow = new THREE.Sprite(arrowMat);
    this.selectionArrow.scale.set(0.62, 0.62, 1);
    this.selectionArrow.renderOrder = 22;
    this.bodyGroup.add(this.selectionArrow);

    // Combine-partner pulsing cyan glow bar beneath partner block
    const partnerGeo = new RoundedBoxGeometry(1.22, 0.16, 1.22, 3, 0.06);
    const partnerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });
    this.materialsToDispose.push(partnerMat);
    this.partnerBar = new THREE.Mesh(partnerGeo, partnerMat);
    this.partnerBar.visible = false;
    this.root.add(this.partnerBar);

    // Projected 3D landing shadow directly on the surface below the block
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    this.landingShadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.materialsToDispose.push(this.landingShadowMat);
    this.landingShadow = new THREE.Mesh(shadowGeo, this.landingShadowMat);
    this.landingShadow.rotation.x = -Math.PI / 2;
    this.landingShadow.visible = false;
    this.root.add(this.landingShadow);

    this.lastCellsKey = this.cellsKey(state.occupiedCells);
    this.syncImmediate(state);
  }

  public triggerBonk(): void {
    this.bonkElapsed = 0;
  }

  public update(
    state: NumberblockState,
    dt: number,
    time: number,
    isCombinePartner: boolean,
    activeMode: LevelMode,
    surfaceBelowY: number | null,
    isRecruitNearby: boolean = false
  ): void {
    const key = this.cellsKey(state.occupiedCells);
    if (key !== this.lastCellsKey) {
      this.lastCellsKey = key;
      this.tweenElapsed = 0;
      for (let i = 0; i < this.cubes.length; i++) {
        const slot = this.cubes[i];
        slot.startPos.copy(slot.mesh.position);
        const targetCell = state.occupiedCells[i] ?? { x: 0, y: 0, z: 0 };
        slot.targetPos.copy(this.cellToLocal(targetCell));
      }
    }

    if (this.tweenElapsed < RESHAPE_DURATION) {
      this.tweenElapsed = Math.min(RESHAPE_DURATION, this.tweenElapsed + dt);
      const t = this.tweenElapsed / RESHAPE_DURATION;
      const eased = 1 - Math.pow(1 - t, 3);
      for (const slot of this.cubes) {
        slot.mesh.position.lerpVectors(slot.startPos, slot.targetPos, eased);
      }
    } else {
      for (const slot of this.cubes) {
        slot.mesh.position.copy(slot.targetPos);
      }
    }

    this.root.position.set(state.position.x, state.position.y, state.position.z);

    let wobbleX = 0;
    if (this.bonkElapsed < BONK_DURATION) {
      this.bonkElapsed = Math.min(BONK_DURATION, this.bonkElapsed + dt);
      const progress = this.bonkElapsed / BONK_DURATION;
      wobbleX = Math.sin(progress * Math.PI * 5) * (1 - progress) * 0.24;
    }

    if (state.isSelected && state.isGrounded && state.ridingTrackId === null) {
      const bounce = Math.abs(Math.sin(time * 4.5));
      this.bodyGroup.position.set(wobbleX, bounce * 0.06, 0);
      this.bodyGroup.scale.set(1 + bounce * 0.015, 1 - bounce * 0.015, 1);
    } else {
      this.bodyGroup.position.set(wobbleX, 0, 0);
      this.bodyGroup.scale.set(1, 1, 1);
    }

    // Place cartoon face on the highest front-most cube
    const faceCell = this.pickFaceCell(state.occupiedCells, state.dimensions);
    const faceSlot = this.cubes[faceCell];
    if (faceSlot) {
      this.faceMesh.position.set(
        faceSlot.mesh.position.x + state.facing * 0.02,
        faceSlot.mesh.position.y,
        faceSlot.mesh.position.z + 0.49
      );
    }

    const centerX = state.dimensions.x * 0.5;
    const centerZ = state.dimensions.z * 0.5;
    const topY = state.dimensions.y + 0.58 + Math.sin(time * 3.5) * 0.05;
    this.numberlingSprite.position.set(centerX, topY, centerZ + 0.15);

    if (state.hasRayAbility) {
      const rayActive = isRayActive(state);
      this.raySprite.visible = true;
      this.raySprite.position.set(centerX + 0.62, topY + 0.05, centerZ + 0.2);
      const pulse = rayActive ? 0.72 + Math.sin(time * 7) * 0.1 : 0.45;
      this.raySprite.scale.set(pulse, pulse, 1);
      this.rayMat.opacity = rayActive ? 1.0 : 0.35;
    } else {
      this.raySprite.visible = false;
    }

    // Selection glow pedestal & bouncing pointer arrow
    const scaleX = Math.max(0.95, state.dimensions.x * 0.96);
    const scaleZ = Math.max(0.95, state.dimensions.z * 0.96);

    this.selectionBar.visible = state.isSelected;
    this.selectionArrow.visible = state.isSelected;
    if (state.isSelected) {
      const pulse = 1 + Math.sin(time * 6) * 0.05;
      this.selectionBar.position.set(centerX, 0.04, centerZ);
      this.selectionBar.scale.set(scaleX * pulse, 1, scaleZ * pulse);

      this.selectionArrow.position.set(
        centerX,
        topY + 0.65 + Math.abs(Math.sin(time * 5.5)) * 0.18,
        centerZ + 0.2
      );
    }

    this.partnerBar.visible = isCombinePartner;
    if (isCombinePartner) {
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      this.partnerBar.position.set(centerX, 0.06, centerZ);
      this.partnerBar.scale.set(scaleX * pulse, 1, scaleZ * pulse);
    }

    // Show floating 💬 bubble above unrecruited Numberblocks
    this.recruitBubble.visible = !state.isRecruited;
    if (!state.isRecruited) {
      if (isRecruitNearby !== this.wasRecruitNearby) {
        this.wasRecruitNearby = isRecruitNearby;
        this.recruitBubbleMat.map = isRecruitNearby
          ? SHARED_BUBBLE_HOT_TEX
          : SHARED_BUBBLE_IDLE_TEX;
        this.recruitBubbleMat.needsUpdate = true;
      }
      const bScale = isRecruitNearby ? 1.08 + Math.sin(time * 7) * 0.1 : 0.78;
      this.recruitBubble.scale.set(bScale, bScale, 1);
      this.recruitBubble.position.set(
        centerX,
        topY + 0.75 + (isRecruitNearby ? Math.abs(Math.sin(time * 5)) * 0.16 : 0),
        centerZ + 0.25
      );
    }

    // Projected 3D landing shadow on the ground/platform below
    if (activeMode === 'MODE_3D' && surfaceBelowY !== null) {
      const dropDist = Math.max(0, state.position.y - surfaceBelowY);
      this.landingShadow.visible = true;
      this.landingShadow.position.set(centerX, surfaceBelowY - state.position.y + 0.03, centerZ);
      const shrink = Math.max(0.55, 1 - dropDist * 0.08);
      this.landingShadow.scale.set(state.dimensions.x * shrink, state.dimensions.z * shrink, 1);
      this.landingShadowMat.opacity = Math.max(0.12, 0.32 - dropDist * 0.035);
    } else {
      this.landingShadow.visible = false;
    }
  }

  public dispose(): void {
    this.faceMesh.geometry.dispose();
    this.selectionBar.geometry.dispose();
    this.partnerBar.geometry.dispose();
    this.landingShadow.geometry.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    for (const t of this.texturesToDispose) t.dispose();
  }

  private syncImmediate(state: NumberblockState): void {
    this.root.position.set(state.position.x, state.position.y, state.position.z);
    const faceIdx = this.pickFaceCell(state.occupiedCells, state.dimensions);
    const slot = this.cubes[faceIdx];
    if (slot) {
      this.faceMesh.position.set(
        slot.mesh.position.x,
        slot.mesh.position.y,
        slot.mesh.position.z + 0.49
      );
    }
  }

  private cellToLocal(cell: Vec3i): THREE.Vector3 {
    return new THREE.Vector3(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
  }

  private cellsKey(cells: Vec3i[]): string {
    return cells.map((c) => `${c.x},${c.y},${c.z}`).join('|');
  }

  private pickFaceCell(cells: Vec3i[], dims: Vec3i): number {
    if (cells.length === 0) return 0;
    const midX = (dims.x - 1) * 0.5;
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      // Prefer highest cube, then front-most (+Z), then horizontal center
      const score = c.y * 100 + c.z * 10 - Math.abs(c.x - midX);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
}
