import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { NpcState } from '../core/dialogueTypes';
import { getBlockPalette } from '../core/shapeMath';

const UNIT_CUBE_GEO = new RoundedBoxGeometry(0.92, 0.92, 0.92, 4, 0.13);

function createSpeechBubbleTexture(highlighted: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 160, 160);

  // Rounded speech bubble
  ctx.fillStyle = highlighted ? '#fef08a' : '#ffffff';
  ctx.strokeStyle = highlighted ? '#f59e0b' : '#334155';
  ctx.lineWidth = 10;

  ctx.beginPath();
  ctx.roundRect(20, 22, 120, 86, 30);
  ctx.fill();
  ctx.stroke();

  // Tail triangle
  ctx.beginPath();
  ctx.moveTo(62, 106);
  ctx.lineTo(80, 138);
  ctx.lineTo(98, 106);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cover inner seam
  ctx.fillStyle = highlighted ? '#fef08a' : '#ffffff';
  ctx.fillRect(60, 96, 40, 16);

  // Three cheerful chat dots
  ctx.fillStyle = highlighted ? '#d97706' : '#0284c7';
  for (const dx of [-26, 0, 26]) {
    ctx.beginPath();
    ctx.arc(80 + dx, 65, 9.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFriendlyFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  for (const ex of [88, 168]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 106, 24, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, 108, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 5, 101, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 150, 32, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAntagonistFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Expressive cheeky cartoon eyes
  for (const ex of [88, 168]) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(ex, 114, 24, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1e1b4b';
    ctx.stroke();

    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(ex, 116, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Angled mischievous eyebrows
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(58, 78);
  ctx.lineTo(112, 98);
  ctx.moveTo(198, 78);
  ctx.lineTo(144, 98);
  ctx.stroke();

  // Cheeky villain smirk
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(86, 166);
  ctx.quadraticCurveTo(132, 186, 178, 152);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignpostTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 14;
  ctx.strokeRect(8, 8, 240, 176);

  ctx.fillStyle = '#d97706';
  ctx.font = `900 116px 'Nunito', 'Fredoka', 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 128, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const SHARED_BUBBLE_IDLE_TEX =
  typeof document !== 'undefined' ? createSpeechBubbleTexture(false) : null;
export const SHARED_BUBBLE_HOT_TEX =
  typeof document !== 'undefined' ? createSpeechBubbleTexture(true) : null;

const FRIEND_FACE_TEX = typeof document !== 'undefined' ? createFriendlyFaceTexture() : null;
const ANTAGONIST_FACE_TEX = typeof document !== 'undefined' ? createAntagonistFaceTexture() : null;
const SIGNPOST_TEX = typeof document !== 'undefined' ? createSignpostTexture() : null;

/**
 * Toy-box 3D visuals for NPCs:
 * - numberblock_friend: friendly stacked block character wearing an explorer hat
 * - antagonist: cheeky cartoon trickster with spiky crimson crown & mischievous smirk
 * - signpost: wooden hint plaque
 * - star_guide: hovering glowing guide star with friendly eyes
 */
export class NpcMesh {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly bubbleSprite: THREE.Sprite;
  private readonly bubbleMat: THREE.SpriteMaterial;
  private readonly bubbleBaseY: number;
  private readonly isHovering: boolean;
  private readonly materials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private wasNearby = false;

  constructor(state: NpcState) {
    this.root.position.set(state.position.x + 0.5, state.position.y, state.position.z + 0.5);
    this.root.add(this.bodyGroup);
    this.isHovering = state.visual === 'star_guide';

    let topY = 2.0;

    if (state.visual === 'antagonist') {
      topY = this.buildAntagonist(state.id);
    } else if (state.visual === 'signpost') {
      topY = this.buildSignpost(state.id);
    } else if (state.visual === 'star_guide') {
      topY = this.buildStarGuide(state.id);
    } else {
      topY = this.buildFriend(state.id, state.value ?? 5);
    }

    this.bubbleBaseY = topY + 0.72;
    this.bubbleMat = new THREE.SpriteMaterial({
      map: SHARED_BUBBLE_IDLE_TEX,
      transparent: true,
      depthTest: false,
    });
    this.materials.push(this.bubbleMat);
    this.bubbleSprite = new THREE.Sprite(this.bubbleMat);
    this.bubbleSprite.position.set(0, this.bubbleBaseY, 0.25);
    this.bubbleSprite.scale.set(0.85, 0.85, 1);
    this.bubbleSprite.renderOrder = 24;
    this.bubbleSprite.userData.npcId = state.id;
    this.root.add(this.bubbleSprite);
  }

  public update(time: number, isNearby: boolean): void {
    if (this.isHovering) {
      this.bodyGroup.position.y = Math.sin(time * 3.0) * 0.16;
      this.bodyGroup.rotation.y = Math.sin(time * 1.4) * 0.25;
    } else {
      const bob = Math.abs(Math.sin(time * 2.6)) * 0.04;
      this.bodyGroup.position.y = bob;
    }

    if (isNearby !== this.wasNearby) {
      this.wasNearby = isNearby;
      this.bubbleMat.map = isNearby ? SHARED_BUBBLE_HOT_TEX : SHARED_BUBBLE_IDLE_TEX;
      this.bubbleMat.needsUpdate = true;
    }

    const scale = isNearby ? 1.08 + Math.sin(time * 7) * 0.1 : 0.72;
    this.bubbleSprite.scale.set(scale, scale, 1);
    this.bubbleSprite.position.y =
      this.bubbleBaseY + (isNearby ? Math.abs(Math.sin(time * 5)) * 0.18 : Math.sin(time * 2.5) * 0.05);
    this.bubbleMat.opacity = isNearby ? 1.0 : 0.75;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }

  private tagNpc(obj: THREE.Object3D, npcId: string): void {
    obj.userData.npcId = npcId;
  }

  private buildFriend(npcId: string, value: number): number {
    const palette = getBlockPalette(value);
    const height = Math.min(3, Math.max(1, value));
    const mat = new THREE.MeshStandardMaterial({
      color: palette.main,
      roughness: 0.35,
      metalness: 0.05,
    });
    this.materials.push(mat);

    for (let y = 0; y < height; y++) {
      const cube = new THREE.Mesh(UNIT_CUBE_GEO, mat);
      cube.position.set(0, y + 0.48, 0);
      cube.castShadow = true;
      cube.receiveShadow = true;
      this.tagNpc(cube, npcId);
      this.bodyGroup.add(cube);
    }

    // Friendly eyes & smile
    const faceGeo = new THREE.PlaneGeometry(0.84, 0.84);
    const faceMat = new THREE.MeshBasicMaterial({
      map: FRIEND_FACE_TEX,
      transparent: true,
      depthWrite: false,
    });
    this.geometries.push(faceGeo);
    this.materials.push(faceMat);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, height - 0.52, 0.48);
    this.tagNpc(face, npcId);
    this.bodyGroup.add(face);

    // Cheerful golden explorer cap so kids never confuse NPCs with playable blocks
    const brimGeo = new THREE.CylinderGeometry(0.56, 0.58, 0.1, 20);
    const capGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.28, 20);
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    this.geometries.push(brimGeo, capGeo);
    this.materials.push(hatMat);

    const brim = new THREE.Mesh(brimGeo, hatMat);
    brim.position.set(0, height + 0.02, 0);
    this.tagNpc(brim, npcId);
    this.bodyGroup.add(brim);

    const cap = new THREE.Mesh(capGeo, hatMat);
    cap.position.set(0, height + 0.18, 0);
    this.tagNpc(cap, npcId);
    this.bodyGroup.add(cap);

    return height + 0.4;
  }

  private buildAntagonist(npcId: string): number {
    // Deep royal-purple mischievous villain block (2 cubes tall + cape collar + spiky crown)
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x581c87,
      roughness: 0.32,
      metalness: 0.12,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0x9f1239,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.2,
    });
    this.materials.push(bodyMat, accentMat);

    for (let y = 0; y < 2; y++) {
      const cube = new THREE.Mesh(UNIT_CUBE_GEO, bodyMat);
      cube.position.set(0, y + 0.48, 0);
      cube.castShadow = true;
      cube.receiveShadow = true;
      this.tagNpc(cube, npcId);
      this.bodyGroup.add(cube);
    }

    // Dramatic villain collar ring
    const collarGeo = new THREE.TorusGeometry(0.52, 0.1, 10, 24);
    this.geometries.push(collarGeo);
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.02, 0);
    this.tagNpc(collar, npcId);
    this.bodyGroup.add(collar);

    // Three cheeky spiky crown horns on top
    const hornGeo = new THREE.ConeGeometry(0.16, 0.44, 8);
    this.geometries.push(hornGeo);
    for (const [hx, hz, rotZ] of [
      [-0.28, 0, 0.24],
      [0, 0, 0],
      [0.28, 0, -0.24],
    ]) {
      const horn = new THREE.Mesh(hornGeo, accentMat);
      horn.position.set(hx, 2.16, hz);
      horn.rotation.z = rotZ;
      this.tagNpc(horn, npcId);
      this.bodyGroup.add(horn);
    }

    // Cheeky furrowed-eyebrow smirk face
    const faceGeo = new THREE.PlaneGeometry(0.86, 0.86);
    const faceMat = new THREE.MeshBasicMaterial({
      map: ANTAGONIST_FACE_TEX,
      transparent: true,
      depthWrite: false,
    });
    this.geometries.push(faceGeo);
    this.materials.push(faceMat);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, 1.48, 0.48);
    this.tagNpc(face, npcId);
    this.bodyGroup.add(face);

    return 2.45;
  }

  private buildSignpost(npcId: string): number {
    const postGeo = new THREE.CylinderGeometry(0.1, 0.12, 1.2, 12);
    const boardGeo = new RoundedBoxGeometry(1.05, 0.78, 0.16, 3, 0.04);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
    const boardMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 });
    const faceGeo = new THREE.PlaneGeometry(0.92, 0.66);
    const faceMat = new THREE.MeshBasicMaterial({ map: SIGNPOST_TEX });
    this.geometries.push(postGeo, boardGeo, faceGeo);
    this.materials.push(postMat, boardMat, faceMat);

    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(0, 0.6, 0);
    post.castShadow = true;
    this.tagNpc(post, npcId);
    this.bodyGroup.add(post);

    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, 1.35, 0);
    board.castShadow = true;
    this.tagNpc(board, npcId);
    this.bodyGroup.add(board);

    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, 1.35, 0.09);
    this.tagNpc(face, npcId);
    this.bodyGroup.add(face);

    return 1.85;
  }

  private buildStarGuide(npcId: string): number {
    const orbGeo = new THREE.OctahedronGeometry(0.55, 1);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.15,
    });
    const ringGeo = new THREE.TorusGeometry(0.72, 0.06, 10, 28);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
    });
    const faceGeo = new THREE.PlaneGeometry(0.66, 0.66);
    const faceMat = new THREE.MeshBasicMaterial({
      map: FRIEND_FACE_TEX,
      transparent: true,
      depthWrite: false,
    });
    this.geometries.push(orbGeo, ringGeo, faceGeo);
    this.materials.push(orbMat, ringMat, faceMat);

    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(0, 1.3, 0);
    orb.castShadow = true;
    this.tagNpc(orb, npcId);
    this.bodyGroup.add(orb);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, 1.3, 0);
    ring.rotation.x = Math.PI * 0.35;
    this.tagNpc(ring, npcId);
    this.bodyGroup.add(ring);

    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, 1.3, 0.54);
    this.tagNpc(face, npcId);
    this.bodyGroup.add(face);

    return 2.05;
  }
}
