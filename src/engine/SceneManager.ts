import * as THREE from 'three';
import type { LevelMode } from '../core/blockTypes';
import type { SimEvent, Simulation } from '../game/Simulation';
import { LevelRenderer } from './LevelRenderer';
import { NpcMesh } from './NpcMesh';
import { NumberblockMesh } from './NumberblockMesh';

export type RaycastHit =
  | { kind: 'block'; id: string }
  | { kind: 'npc'; id: string };

const CAMERA_TRANSITION_DURATION = 0.9; // seconds for smooth 2D <-> 3D swing
const DEFAULT_CAMERA_YAW = Math.atan2(5.5, 17.5);
const CAMERA_ORBIT_RADIUS = Math.hypot(5.5, 17.5);
const CAMERA_ORBIT_HEIGHT = 11.2;

/**
 * Manages the Three.js WebGLRenderer, toy-box lighting, smooth 2D <-> 3D camera transitions
 * (Orthographic Flatland <-> Narrow-FOV Isometric Diorama), and entity mesh lifecycle.
 */
export class SceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly orthoCamera: THREE.OrthographicCamera;
  public readonly perspectiveCamera: THREE.PerspectiveCamera;
  public activeMode: LevelMode = 'MODE_2D';

  private readonly container: HTMLElement;
  private readonly raycaster = new THREE.Raycaster();
  private readonly blockMeshes = new Map<string, NumberblockMesh>();
  private readonly npcMeshes = new Map<string, NpcMesh>();
  private readonly sunLight: THREE.DirectionalLight;
  private levelRenderer: LevelRenderer | null = null;
  private editorOverrideCamera: THREE.Camera | null = null;

  private camTarget = new THREE.Vector3(6, 5, 0.5);
  private viewHeight = 14.5;
  private elapsed = 0;

  /** 0 = pure MODE_2D (Orthographic), 1 = pure MODE_3D (Isometric Perspective) */
  private dimBlend = 0;
  private cameraYawStep = 0;
  private cameraYaw = DEFAULT_CAMERA_YAW;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9be0ff);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xc7f0bd, 1.35);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfffef5, 1.45);
    this.sunLight.position.set(16, 28, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 100;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    const halfH = this.viewHeight * 0.5;
    const halfW = halfH * aspect;
    this.orthoCamera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 140);
    this.orthoCamera.position.set(6, 5, 22);
    this.orthoCamera.lookAt(6, 5, 0.5);

    this.perspectiveCamera = new THREE.PerspectiveCamera(32, aspect, 0.1, 180);
    this.perspectiveCamera.position.set(12, 15, 20);

    window.addEventListener('resize', this.handleResize);
  }

  public get activeCamera(): THREE.Camera {
    if (this.editorOverrideCamera) return this.editorOverrideCamera;
    return this.dimBlend <= 0.001 ? this.orthoCamera : this.perspectiveCamera;
  }

  public setEditorOverrideCamera(cam: THREE.Camera | null): void {
    this.editorOverrideCamera = cam;
  }

  public getLevelRoot(): THREE.Group | null {
    return this.levelRenderer ? this.levelRenderer.root : null;
  }

  /**
   * Orbits the 3D diorama camera in crisp 90-degree steps around the active block (Q / E).
   */
  public rotateCamera(deltaStep: 1 | -1): boolean {
    if (this.activeMode !== 'MODE_3D') return false;
    this.cameraYawStep += deltaStep;
    return true;
  }

  /**
   * Returns the current 90-degree yaw quadrant (0=front, 1=right, 2=back, 3=left)
   * so WASD / Arrow / D-pad movement always aligns with the viewer's screen.
   */
  public getCameraYawQuadrant(): 0 | 1 | 2 | 3 {
    return ((((this.cameraYawStep % 4) + 4) % 4) as 0 | 1 | 2 | 3);
  }

  public loadLevelVisuals(sim: Simulation): void {
    this.activeMode = sim.activeMode;
    this.dimBlend = sim.activeMode === 'MODE_3D' ? 1 : 0;
    this.cameraYawStep = 0;
    this.cameraYaw = DEFAULT_CAMERA_YAW;

    if (this.levelRenderer) {
      this.scene.remove(this.levelRenderer.root);
      this.levelRenderer = null;
    }

    for (const mesh of this.blockMeshes.values()) {
      this.scene.remove(mesh.root);
      mesh.dispose();
    }
    this.blockMeshes.clear();

    for (const npcMesh of this.npcMeshes.values()) {
      this.scene.remove(npcMesh.root);
      npcMesh.dispose();
    }
    this.npcMeshes.clear();

    for (const npc of sim.npcs) {
      const npcMesh = new NpcMesh(npc);
      this.npcMeshes.set(npc.id, npcMesh);
      this.scene.add(npcMesh.root);
    }

    this.levelRenderer = new LevelRenderer(sim.level, sim.world);
    this.scene.add(this.levelRenderer.root);

    const sel = sim.getSelectedBlock();
    if (sel) {
      this.camTarget.set(
        sel.position.x + sel.dimensions.x * 0.5,
        Math.max(4.8, sel.position.y + 2.2),
        sel.position.z + sel.dimensions.z * 0.5
      );
    }
    this.syncEntities(sim, [], 0);
  }

  public syncEntities(sim: Simulation, events: SimEvent[], dt: number): void {
    this.elapsed += dt;
    this.activeMode = sim.activeMode;

    // Smoothly advance 2D <-> 3D camera blend
    const targetBlend = sim.activeMode === 'MODE_3D' ? 1 : 0;
    if (sim.activeMode === 'MODE_2D' && this.cameraYawStep !== 0) {
      // Smoothly unwind back to front orientation when returning to 2D
      const nearestZero = Math.round(this.cameraYawStep / 4) * 4;
      this.cameraYawStep = nearestZero;
    }
    if (this.dimBlend !== targetBlend) {
      const step = dt / CAMERA_TRANSITION_DURATION;
      if (this.dimBlend < targetBlend) {
        this.dimBlend = Math.min(targetBlend, this.dimBlend + step);
      } else {
        this.dimBlend = Math.max(targetBlend, this.dimBlend - step);
      }
    }

    // Smoothly damp 3D camera orbit yaw toward target 90-degree step
    const targetYaw = DEFAULT_CAMERA_YAW + this.cameraYawStep * (Math.PI * 0.5);
    const yawAlpha = dt > 0 ? 1 - Math.exp(-9.0 * dt) : 1;
    this.cameraYaw += (targetYaw - this.cameraYaw) * yawAlpha;

    // Remove meshes for deleted blocks
    const liveIds = new Set(sim.blocks.map((b) => b.id));
    for (const [id, nbMesh] of this.blockMeshes.entries()) {
      if (!liveIds.has(id)) {
        this.scene.remove(nbMesh.root);
        nbMesh.dispose();
        this.blockMeshes.delete(id);
      }
    }

    // Create meshes for newly spawned blocks
    for (const block of sim.blocks) {
      if (!this.blockMeshes.has(block.id)) {
        const nbMesh = new NumberblockMesh(block);
        this.blockMeshes.set(block.id, nbMesh);
        this.scene.add(nbMesh.root);
      }
    }

    // Trigger visual feedback for events
    for (const ev of events) {
      if (ev.type === 'bonk' || ev.type === 'trackMismatch') {
        this.blockMeshes.get(ev.blockId)?.triggerBonk();
      }
    }

    const selected = sim.getSelectedBlock();
    const partner = sim.getCombinePartner();
    const nearby = sim.getNearbyInteractable();

    for (const block of sim.blocks) {
      const nbMesh = this.blockMeshes.get(block.id);
      if (nbMesh) {
        const others = sim.blocks.filter((b) => b.id !== block.id && b.ridingTrackId === null);
        const surfaceY =
          sim.activeMode === 'MODE_3D' ? sim.world.findSurfaceBelow(block, others) : null;
        const isRecruitNearby =
          nearby?.kind === 'recruitBlock' && nearby.block.id === block.id;
        nbMesh.update(
          block,
          dt,
          this.elapsed,
          partner?.id === block.id,
          sim.activeMode,
          surfaceY,
          isRecruitNearby
        );
      }
    }

    for (const npc of sim.npcs) {
      const npcMesh = this.npcMeshes.get(npc.id);
      if (npcMesh) {
        const isNearby = nearby?.kind === 'npc' && nearby.npc.id === npc.id;
        npcMesh.update(this.elapsed, isNearby);
      }
    }

    if (this.levelRenderer) {
      for (const ev of events) {
        if (ev.type === 'switchMismatch') {
          this.levelRenderer.triggerSwitchWiggle(ev.switchId);
        }
      }
      this.levelRenderer.update(
        this.elapsed,
        dt,
        sim.activeMode,
        sim.mirrors,
        sim.portals,
        sim.switches,
        sim.gates,
        sim.rayPickups,
        sim.numberTracks,
        selected,
        sim.goalReached
      );
    }

    // Smooth camera follow + 2D <-> 3D transition (paused when Editor camera has control)
    if (selected && !this.editorOverrideCamera) {
      const desiredX = selected.position.x + selected.dimensions.x * 0.5 + 1.2;
      const desiredY = Math.max(4.6, selected.position.y + selected.dimensions.y * 0.45 + 1.2);
      const desiredZ = selected.position.z + selected.dimensions.z * 0.5;
      const lerpAlpha = dt > 0 ? 1 - Math.exp(-5.5 * dt) : 1;

      this.camTarget.x += (desiredX - this.camTarget.x) * lerpAlpha;
      this.camTarget.y += (desiredY - this.camTarget.y) * lerpAlpha;
      this.camTarget.z += (desiredZ - this.camTarget.z) * lerpAlpha;

      const halfW = (this.orthoCamera.right - this.orthoCamera.left) * 0.5;
      const minCamX = sim.level.bounds.minX + Math.min(halfW - 1, 7);
      const maxCamX = Math.max(minCamX, sim.level.bounds.maxX - Math.min(halfW - 1, 7));
      const clampedX = Math.max(minCamX, Math.min(maxCamX, this.camTarget.x));

      // Keep sun shadow frustum centered near the active play area
      this.sunLight.position.set(clampedX + 10, 28, this.camTarget.z + 20);
      this.sunLight.target.position.set(clampedX, 4, this.camTarget.z);

      // Update Orthographic 2D camera
      this.orthoCamera.position.set(clampedX, this.camTarget.y, 24);
      this.orthoCamera.lookAt(clampedX, this.camTarget.y, 0.5);

      // Update Perspective camera with smooth ease-in-out cubic blend from flat 2D framing -> 3D diorama
      const t = this.dimBlend;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const fovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
      const matchDist2D = (this.viewHeight * 0.5) / Math.tan(fovRad * 0.5);

      const pos2D = new THREE.Vector3(clampedX, this.camTarget.y, 0.5 + matchDist2D);
      const look2D = new THREE.Vector3(clampedX, this.camTarget.y, 0.5);

      const pos3D = new THREE.Vector3(
        this.camTarget.x + Math.sin(this.cameraYaw) * CAMERA_ORBIT_RADIUS,
        this.camTarget.y + CAMERA_ORBIT_HEIGHT,
        this.camTarget.z + Math.cos(this.cameraYaw) * CAMERA_ORBIT_RADIUS
      );
      const look3D = new THREE.Vector3(
        this.camTarget.x,
        Math.max(2.5, this.camTarget.y - 1.2),
        this.camTarget.z
      );

      this.perspectiveCamera.position.lerpVectors(pos2D, pos3D, eased);
      const lookTarget = new THREE.Vector3().lerpVectors(look2D, look3D, eased);
      this.perspectiveCamera.lookAt(lookTarget);
    }
  }

  public render(): void {
    this.renderer.render(this.scene, this.activeCamera);
  }

  public raycastTarget(clientX: number, clientY: number): RaycastHit | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.activeCamera);
    const targets: THREE.Object3D[] = [];
    for (const nbMesh of this.blockMeshes.values()) {
      targets.push(nbMesh.root);
    }
    for (const npcMesh of this.npcMeshes.values()) {
      targets.push(npcMesh.root);
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      const npcId = hit.object.userData?.npcId;
      if (typeof npcId === 'string') {
        return { kind: 'npc', id: npcId };
      }
      const blockId = hit.object.userData?.blockId;
      if (typeof blockId === 'string') {
        return { kind: 'block', id: blockId };
      }
    }
    return null;
  }

  public raycastBlockId(clientX: number, clientY: number): string | null {
    const hit = this.raycastTarget(clientX, clientY);
    return hit?.kind === 'block' ? hit.id : null;
  }

  private handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    this.viewHeight = aspect < 1.2 ? 17.5 : 14.5;
    const halfH = this.viewHeight * 0.5;
    const halfW = halfH * aspect;

    this.orthoCamera.left = -halfW;
    this.orthoCamera.right = halfW;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.updateProjectionMatrix();

    this.perspectiveCamera.aspect = aspect;
    this.perspectiveCamera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    for (const mesh of this.blockMeshes.values()) {
      mesh.dispose();
    }
    for (const npcMesh of this.npcMeshes.values()) {
      npcMesh.dispose();
    }
    this.renderer.dispose();
  }
}
