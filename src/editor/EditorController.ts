import * as THREE from 'three';
import type { TileStyle, Vec3i } from '../core/blockTypes';
import type { SceneManager } from '../engine/SceneManager';
import type { EditorState } from './EditorState';

const PAINT_STYLES: Partial<Record<string, TileStyle>> = {
  paint_grass: 'grass',
  paint_wood: 'wood',
  paint_stone: 'stone',
  paint_bridge: 'bridge',
};

/**
 * Interactive 2D & 3D Three.js viewport controller for the Level Designer.
 * - 2D View: Orthographic +Z camera panning/zooming over an active Z-slice grid.
 * - 3D View: Free-orbiting perspective camera with both Floor Slice Plane (activeY)
 *   and Minecraft-style Voxel-Face Snapping!
 * - Supports click/drag terrain painting, box-fill drag preview, right-drag orbit/pan,
 *   trigger-zone wireframe overlays, and Ctrl+Z / Ctrl+Y / [ / ] / Delete shortcuts.
 */
export class EditorController {
  private readonly sceneManager: SceneManager;
  private readonly state: EditorState;
  private readonly onChanged: () => void;

  private readonly editorGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly editorOrtho: THREE.OrthographicCamera;
  private readonly editorPersp: THREE.PerspectiveCamera;

  private grid2D: THREE.GridHelper;
  private grid3D: THREE.GridHelper;
  private ghostMesh: THREE.Mesh;
  private ghostMat: THREE.MeshBasicMaterial;
  private ghostWire: THREE.LineSegments;
  private zoneGroup = new THREE.Group();

  // Camera state
  private panTarget = new THREE.Vector3(10, 4, 0.5);
  private orthoViewHeight = 16;
  private orbitYaw = 0.48;
  private orbitPitch = 0.55;
  private orbitDist = 24;

  // Pointer & keyboard state
  private readonly keysDown = new Set<string>();
  private hoverCell: Vec3i | null = null;
  private isPainting = false;
  private paintStrokeRecorded = false;
  private boxStartCell: Vec3i | null = null;
  private isOrbiting = false;
  private isPanning = false;
  private lastPointer = { x: 0, y: 0 };
  private active = false;

  constructor(sceneManager: SceneManager, state: EditorState, onChanged: () => void) {
    this.sceneManager = sceneManager;
    this.state = state;
    this.onChanged = onChanged;

    const el = sceneManager.renderer.domElement;
    const aspect = Math.max(1, el.clientWidth) / Math.max(1, el.clientHeight);
    const halfH = this.orthoViewHeight * 0.5;
    this.editorOrtho = new THREE.OrthographicCamera(
      -halfH * aspect,
      halfH * aspect,
      halfH,
      -halfH,
      0.1,
      200
    );
    this.editorPersp = new THREE.PerspectiveCamera(38, aspect, 0.1, 260);

    // 2D XY slice grid (rotated into XY plane)
    this.grid2D = new THREE.GridHelper(80, 80, 0x0284c7, 0x38bdf8);
    this.grid2D.rotation.x = Math.PI / 2;
    (this.grid2D.material as THREE.Material).transparent = true;
    (this.grid2D.material as THREE.Material).opacity = 0.28;
    this.editorGroup.add(this.grid2D);

    // 3D XZ floor slice grid at activeY
    this.grid3D = new THREE.GridHelper(80, 80, 0x0284c7, 0x38bdf8);
    (this.grid3D.material as THREE.Material).transparent = true;
    (this.grid3D.material as THREE.Material).opacity = 0.32;
    this.editorGroup.add(this.grid3D);

    // Ghost placement preview box
    const boxGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(boxGeo, this.ghostMat);
    this.ghostMesh.visible = false;

    this.ghostWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    );
    this.ghostMesh.add(this.ghostWire);
    this.editorGroup.add(this.ghostMesh);

    this.editorGroup.add(this.zoneGroup);
  }

  public activate(): void {
    if (this.active) return;
    this.active = true;
    this.sceneManager.scene.add(this.editorGroup);
    this.syncCameraToView();
    this.rebuildZoneHelpers();

    const dom = this.sceneManager.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.onResize();
  }

  public deactivate(): void {
    if (!this.active) return;
    this.active = false;
    this.sceneManager.scene.remove(this.editorGroup);
    this.sceneManager.setEditorOverrideCamera(null);
    this.keysDown.clear();
    this.isPainting = false;
    this.boxStartCell = null;
    this.isOrbiting = false;
    this.isPanning = false;

    const dom = this.sceneManager.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
  }

  public focusOnLevel(): void {
    const first = this.state.blocks[0];
    if (first) {
      this.panTarget.set(first.x + 4, Math.max(3, first.y + 1), (first.z ?? 0) + 0.5);
    } else {
      this.panTarget.set(8, 3, 0.5);
    }
    this.rebuildZoneHelpers();
    this.syncCameraToView();
  }

  public rebuildZoneHelpers(): void {
    while (this.zoneGroup.children.length > 0) {
      const child = this.zoneGroup.children[0];
      this.zoneGroup.remove(child);
    }

    // Translucent emerald wireframes for onEnterZone story triggers
    for (const trig of this.state.triggers) {
      if (trig.type !== 'onEnterZone' || !trig.zone) continue;
      const z = trig.zone;
      const depth = z.depth ?? 1;
      const geo = new THREE.BoxGeometry(z.width, z.height, depth);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, fillMat);
      mesh.position.set(z.x + z.width * 0.5, z.y + z.height * 0.5, (z.z ?? 0) + depth * 0.5);
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0x34d399 })
      );
      mesh.add(wire);
      this.zoneGroup.add(mesh);
    }
  }

  public update(dt: number): void {
    if (!this.active) return;

    // Smooth WASD / Arrow camera panning (disabled while typing in inspector inputs)
    if (!this.isTypingInInput()) {
      const panSpeed = (this.state.viewMode === '2D' ? this.orthoViewHeight : this.orbitDist) * 0.75 * dt;
      const forward = new THREE.Vector3(-Math.sin(this.orbitYaw), 0, -Math.cos(this.orbitYaw));
      const right = new THREE.Vector3(Math.cos(this.orbitYaw), 0, -Math.sin(this.orbitYaw));

      if (this.state.viewMode === '2D') {
        if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) this.panTarget.x -= panSpeed;
        if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) this.panTarget.x += panSpeed;
        if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) this.panTarget.y += panSpeed;
        if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) this.panTarget.y -= panSpeed;
      } else {
        if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) {
          this.panTarget.addScaledVector(right, -panSpeed);
        }
        if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) {
          this.panTarget.addScaledVector(right, panSpeed);
        }
        if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) {
          this.panTarget.addScaledVector(forward, panSpeed);
        }
        if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) {
          this.panTarget.addScaledVector(forward, -panSpeed);
        }
        if (this.keysDown.has('KeyQ')) this.orbitYaw -= 1.8 * dt;
        if (this.keysDown.has('KeyE')) this.orbitYaw += 1.8 * dt;
      }
    }

    this.syncCameraToView();
  }

  public getHoverCell(): Vec3i | null {
    return this.hoverCell;
  }

  private syncCameraToView(): void {
    const is2D = this.state.viewMode === '2D';
    this.grid2D.visible = is2D;
    this.grid3D.visible = !is2D;

    if (is2D) {
      const zPlane = this.state.activeZ + 0.5;
      this.grid2D.position.set(Math.round(this.panTarget.x), Math.round(this.panTarget.y), zPlane);
      this.editorOrtho.position.set(this.panTarget.x, this.panTarget.y, zPlane + 35);
      this.editorOrtho.lookAt(this.panTarget.x, this.panTarget.y, zPlane);
      this.sceneManager.setEditorOverrideCamera(this.editorOrtho);
    } else {
      this.grid3D.position.set(Math.round(this.panTarget.x), this.state.activeY + 0.01, Math.round(this.panTarget.z));
      const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
      const vert = Math.sin(this.orbitPitch) * this.orbitDist;
      this.editorPersp.position.set(
        this.panTarget.x + Math.sin(this.orbitYaw) * horiz,
        this.panTarget.y + vert,
        this.panTarget.z + Math.cos(this.orbitYaw) * horiz
      );
      this.editorPersp.lookAt(this.panTarget);
      this.sceneManager.setEditorOverrideCamera(this.editorPersp);
    }
  }

  private updateGhostVisual(): void {
    if (!this.hoverCell) {
      this.ghostMesh.visible = false;
      return;
    }

    this.ghostMesh.visible = true;

    if (this.state.tool === 'box_fill' && this.boxStartCell) {
      const a = this.boxStartCell;
      const b = this.hoverCell;
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      const minZ = Math.min(a.z, b.z);
      const maxZ = Math.max(a.z, b.z);

      const sx = maxX - minX + 1;
      const sy = maxY - minY + 1;
      const sz = maxZ - minZ + 1;
      this.ghostMesh.scale.set(sx, sy, sz);
      this.ghostMesh.position.set(minX + sx * 0.5, minY + sy * 0.5, minZ + sz * 0.5);
      this.ghostMat.color.setHex(0x38bdf8);
      return;
    }

    this.ghostMesh.scale.set(1, 1, 1);
    this.ghostMesh.position.set(
      this.hoverCell.x + 0.5,
      this.hoverCell.y + 0.5,
      this.hoverCell.z + 0.5
    );

    if (this.state.tool === 'erase') {
      this.ghostMat.color.setHex(0xef4444);
    } else if (this.state.tool === 'select') {
      this.ghostMat.color.setHex(0xfacc15);
    } else {
      this.ghostMat.color.setHex(0x22c55e);
    }
  }

  private raycastCell(clientX: number, clientY: number): Vec3i | null {
    const dom = this.sceneManager.renderer.domElement;
    const rect = dom.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const cam = this.state.viewMode === '2D' ? this.editorOrtho : this.editorPersp;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);

    // 2D mode: always intersect the active Z slice plane
    if (this.state.viewMode === '2D') {
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(this.state.activeZ + 0.5));
      const hit = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(plane, hit)) return null;
      return {
        x: Math.floor(hit.x),
        y: Math.floor(hit.y),
        z: this.state.activeZ,
      };
    }

    // 3D mode with Voxel-Face Snapping (or Eraser/Select hitting existing voxels)
    if (this.state.placementMode3D === 'voxel' || this.state.tool === 'erase') {
      const levelRoot = this.sceneManager.getLevelRoot();
      if (levelRoot) {
        const hits = this.raycaster.intersectObjects(levelRoot.children, true);
        for (const h of hits) {
          const coord = h.object.userData?.voxelCoord as Vec3i | undefined;
          if (!coord) continue;
          if (this.state.tool === 'erase' || this.state.tool === 'select') {
            return { ...coord };
          }
          if (h.face) {
            const n = h.face.normal;
            return {
              x: coord.x + Math.round(n.x),
              y: coord.y + Math.round(n.y),
              z: coord.z + Math.round(n.z),
            };
          }
        }
      }
    }

    // 3D Floor Slice Plane fallback at y = activeY
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.state.activeY);
    const hitPt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(floorPlane, hitPt)) return null;
    return {
      x: Math.floor(hitPt.x),
      y: this.state.activeY,
      z: Math.floor(hitPt.z),
    };
  }

  private onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };

    if (this.isOrbiting && this.state.viewMode === '3D') {
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = Math.max(0.18, Math.min(1.38, this.orbitPitch + dy * 0.008));
      return;
    }

    if (this.isPanning) {
      if (this.state.viewMode === '2D') {
        const scale = this.orthoViewHeight / Math.max(1, this.sceneManager.renderer.domElement.clientHeight);
        this.panTarget.x -= dx * scale;
        this.panTarget.y += dy * scale;
      } else {
        const scale = this.orbitDist * 0.0014;
        const right = new THREE.Vector3(Math.cos(this.orbitYaw), 0, -Math.sin(this.orbitYaw));
        const forward = new THREE.Vector3(-Math.sin(this.orbitYaw), 0, -Math.cos(this.orbitYaw));
        this.panTarget.addScaledVector(right, -dx * scale);
        this.panTarget.addScaledVector(forward, dy * scale);
      }
      return;
    }

    this.hoverCell = this.raycastCell(e.clientX, e.clientY);
    this.updateGhostVisual();

    // Continuous brush painting / erasing while left button held
    if (this.isPainting && this.hoverCell) {
      const style = PAINT_STYLES[this.state.tool];
      if (style) {
        if (this.state.setVoxel(this.hoverCell, style, !this.paintStrokeRecorded)) {
          this.paintStrokeRecorded = true;
          this.onChanged();
        }
      } else if (this.state.tool === 'erase') {
        if (this.state.setVoxel(this.hoverCell, null, !this.paintStrokeRecorded)) {
          this.paintStrokeRecorded = true;
          this.onChanged();
        }
      }
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.lastPointer = { x: e.clientX, y: e.clientY };

    // Middle mouse or Alt+Left -> pan; Right mouse -> orbit in 3D or pan in 2D
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      this.isPanning = true;
      return;
    }
    if (e.button === 2) {
      if (this.state.viewMode === '3D') this.isOrbiting = true;
      else this.isPanning = true;
      return;
    }
    if (e.button !== 0) return;

    this.hoverCell = this.raycastCell(e.clientX, e.clientY);
    this.updateGhostVisual();
    if (!this.hoverCell) return;

    if (this.state.tool === 'select') {
      this.state.selectEntityAt(this.hoverCell);
      this.onChanged();
      return;
    }

    if (this.state.tool === 'box_fill') {
      this.boxStartCell = { ...this.hoverCell };
      this.updateGhostVisual();
      return;
    }

    const paintStyle = PAINT_STYLES[this.state.tool];
    if (paintStyle) {
      this.isPainting = true;
      this.paintStrokeRecorded = false;
      if (this.state.setVoxel(this.hoverCell, paintStyle, true)) {
        this.paintStrokeRecorded = true;
        this.onChanged();
      }
      return;
    }

    if (this.state.tool === 'erase') {
      this.isPainting = true;
      this.paintStrokeRecorded = false;
      if (this.state.setVoxel(this.hoverCell, null, true)) {
        this.paintStrokeRecorded = true;
        this.onChanged();
      }
      return;
    }

    // Entity placement tools
    this.state.placeEntityAt(this.hoverCell);
    this.rebuildZoneHelpers();
    this.onChanged();
  };

  private onPointerUp = (): void => {
    if (this.boxStartCell && this.hoverCell && this.state.tool === 'box_fill') {
      this.state.fillBox(this.boxStartCell, this.hoverCell, this.state.boxStyle);
      this.boxStartCell = null;
      this.updateGhostVisual();
      this.onChanged();
    }
    this.isPainting = false;
    this.paintStrokeRecorded = false;
    this.isOrbiting = false;
    this.isPanning = false;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.state.viewMode === '2D') {
      this.orthoViewHeight = Math.max(8, Math.min(36, this.orthoViewHeight + e.deltaY * 0.015));
      this.onResize();
    } else {
      this.orbitDist = Math.max(10, Math.min(55, this.orbitDist + e.deltaY * 0.025));
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keysDown.add(e.code);
    if (this.isTypingInInput()) return;

    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey ? this.state.redo() : this.state.undo()) {
        this.rebuildZoneHelpers();
        this.onChanged();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
      e.preventDefault();
      if (this.state.redo()) {
        this.rebuildZoneHelpers();
        this.onChanged();
      }
      return;
    }
    if (e.code === 'BracketLeft') {
      if (this.state.viewMode === '2D') this.state.activeZ -= 1;
      else this.state.activeY = Math.max(0, this.state.activeY - 1);
      this.onChanged();
    } else if (e.code === 'BracketRight') {
      if (this.state.viewMode === '2D') this.state.activeZ += 1;
      else this.state.activeY += 1;
      this.onChanged();
    } else if (e.code === 'Delete' || e.code === 'Backspace') {
      if (this.state.deleteSelected()) {
        this.rebuildZoneHelpers();
        this.onChanged();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onResize = (): void => {
    const el = this.sceneManager.renderer.domElement;
    const aspect = Math.max(1, el.clientWidth) / Math.max(1, el.clientHeight);
    const halfH = this.orthoViewHeight * 0.5;
    this.editorOrtho.left = -halfH * aspect;
    this.editorOrtho.right = halfH * aspect;
    this.editorOrtho.top = halfH;
    this.editorOrtho.bottom = -halfH;
    this.editorOrtho.updateProjectionMatrix();

    this.editorPersp.aspect = aspect;
    this.editorPersp.updateProjectionMatrix();
  };

  private isTypingInInput(): boolean {
    const tag = document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }
}
