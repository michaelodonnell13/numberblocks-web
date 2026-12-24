import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {
  DimensionPortalState,
  GateState,
  LevelDefinition,
  LevelMode,
  MagicMirrorState,
  NumberTrackState,
  NumberblockState,
  RayPickupState,
  SwitchState,
  TileStyle,
} from '../core/blockTypes';
import { canRideNumberTrack } from '../core/rules';
import { WorldGrid } from '../game/WorldGrid';

const TILE_GEO = new RoundedBoxGeometry(0.98, 0.98, 0.98, 3, 0.1);
const GRASS_CAP_GEO = new RoundedBoxGeometry(1.01, 0.22, 1.01, 2, 0.07);

function createFactorBadgeTexture(factor: number, active: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.fillStyle = active ? '#22c55e' : '#f59e0b';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.font = `900 132px 'Nunito', 'Fredoka', 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(factor), 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface MirrorVisual {
  id: string;
  glassMat: THREE.MeshStandardMaterial;
  frameMat: THREE.MeshStandardMaterial;
  orbs: THREE.Mesh[];
}

interface PortalVisual {
  id: string;
  vortexMat: THREE.MeshStandardMaterial;
  cube3D: THREE.Group;
  square2D: THREE.Mesh;
}

interface PickupVisual {
  id: string;
  group: THREE.Group;
  crystal: THREE.Mesh;
}

interface TrackVisual {
  id: string;
  factor: number;
  tubeMat: THREE.MeshStandardMaterial;
  badgeSprite: THREE.Sprite;
  activeTex: THREE.CanvasTexture;
  idleTex: THREE.CanvasTexture;
  wasEligible: boolean;
}

interface SwitchVisual {
  id: string;
  group: THREE.Group;
  baseX: number;
  padMesh: THREE.Mesh;
  padMat: THREE.MeshStandardMaterial;
  idleColor: number;
  badgeSprite?: THREE.Sprite;
  activeTex?: THREE.CanvasTexture;
  idleTex?: THREE.CanvasTexture;
  wasPressed: boolean;
  wiggleTimer: number;
}

interface GateVisual {
  id: string;
  group: THREE.Group;
}

interface ConfettiPiece {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
}

/**
 * Renders 2D & 3D level tiles (with subtle checkerboard depth cues),
 * DimensionPortals, MagicMirrors, Ray pickups, NumberTracks, and the Goal Star.
 */
export class LevelRenderer {
  public readonly root = new THREE.Group();

  private mirrorVisuals: MirrorVisual[] = [];
  private portalVisuals: PortalVisual[] = [];
  private pickupVisuals: PickupVisual[] = [];
  private trackVisuals: TrackVisual[] = [];
  private switchVisuals: SwitchVisual[] = [];
  private gateVisuals: GateVisual[] = [];
  private goalStar: THREE.Group | null = null;
  private confetti: ConfettiPiece[] = [];
  private confettiTriggered = false;

  constructor(level: LevelDefinition, world: WorldGrid) {
    this.buildBackdrop(level, world);
    this.buildTiles(level, world);
    this.buildMirrors(level);
    this.buildPortals(level);
    this.buildSwitches(level);
    this.buildGates(level);
    this.buildRayPickups(level);
    this.buildNumberTracks(level);
    this.buildGoal(level);
  }

  public triggerSwitchWiggle(switchId: string): void {
    const sv = this.switchVisuals.find((s) => s.id === switchId);
    if (sv) {
      sv.wiggleTimer = 0.35;
    }
  }

  public update(
    time: number,
    dt: number,
    activeMode: LevelMode,
    mirrors: MagicMirrorState[],
    portals: DimensionPortalState[],
    switches: SwitchState[],
    gates: GateState[],
    pickups: RayPickupState[],
    tracks: NumberTrackState[],
    selectedBlock: NumberblockState | null,
    goalReached: boolean
  ): void {
    // Update MagicMirrors
    for (const mv of this.mirrorVisuals) {
      const state = mirrors.find((m) => m.id === mv.id);
      if (!state) continue;
      const active = state.usesRemaining > 0;
      mv.glassMat.opacity = active ? 0.65 + Math.sin(time * 4) * 0.12 : 0.18;
      mv.glassMat.emissiveIntensity = active ? 0.55 + Math.sin(time * 3) * 0.2 : 0.05;
      mv.frameMat.emissiveIntensity = active ? 0.25 : 0;
      mv.orbs.forEach((orb, idx) => {
        orb.visible = idx < state.usesRemaining;
        orb.position.y = 2.55 + Math.sin(time * 4 + idx) * 0.08;
      });
    }

    // Update DimensionPortals (shows spinning 3D cube in 2D, glowing 2D square in 3D!)
    for (const pv of this.portalVisuals) {
      const state = portals.find((p) => p.id === pv.id);
      if (!state) continue;
      const ready = state.cooldown <= 0 && !state.awaitingExit;
      pv.vortexMat.opacity = ready ? 0.55 + Math.sin(time * 5) * 0.14 : 0.25;
      pv.vortexMat.emissiveIntensity = ready ? 0.7 + Math.sin(time * 4) * 0.2 : 0.2;

      const leadsTo3D = activeMode === 'MODE_2D';
      pv.cube3D.visible = leadsTo3D;
      pv.square2D.visible = !leadsTo3D;

      if (leadsTo3D) {
        pv.cube3D.rotation.y = time * 1.6;
        pv.cube3D.rotation.x = time * 0.9;
        pv.cube3D.position.y = 1.2 + Math.sin(time * 3) * 0.12;
      } else {
        pv.square2D.rotation.z = Math.sin(time * 2.5) * 0.15;
        pv.square2D.position.y = 1.2 + Math.sin(time * 3) * 0.12;
      }
    }

    // Update Ray pickups
    for (const pv of this.pickupVisuals) {
      const state = pickups.find((p) => p.id === pv.id);
      if (!state) continue;
      pv.group.visible = !state.collected;
      if (!state.collected) {
        pv.crystal.rotation.y = time * 2.2;
        pv.crystal.rotation.z = Math.sin(time * 2) * 0.25;
        pv.crystal.position.y = 0.78 + Math.sin(time * 3.5) * 0.15;
      }
    }

    // Update NumberTracks
    for (const tv of this.trackVisuals) {
      const state = tracks.find((t) => t.id === tv.id);
      if (!state) continue;
      const eligible =
        selectedBlock !== null &&
        canRideNumberTrack(selectedBlock, state.trackFactor, activeMode, state.rayAxis);
      if (eligible !== tv.wasEligible) {
        tv.wasEligible = eligible;
        (tv.badgeSprite.material as THREE.SpriteMaterial).map = eligible ? tv.activeTex : tv.idleTex;
        (tv.badgeSprite.material as THREE.SpriteMaterial).needsUpdate = true;
      }
      tv.tubeMat.color.setHex(eligible ? 0x4ade80 : 0xfbbf24);
      tv.tubeMat.emissive.setHex(eligible ? 0x16a34a : 0xd97706);
      tv.tubeMat.emissiveIntensity = eligible ? 0.65 + Math.sin(time * 6) * 0.2 : 0.25;
      const badgeScale = eligible ? 1.45 + Math.sin(time * 6) * 0.1 : 1.3;
      tv.badgeSprite.scale.set(badgeScale, badgeScale, 1);
    }

    // Update Floor Switches (depress pad, swap badge to green, & wiggle on mismatch!)
    for (const sv of this.switchVisuals) {
      const state = switches.find((s) => s.id === sv.id);
      if (!state) continue;
      const targetY = state.isPressed ? 0.06 : 0.16;
      sv.padMesh.position.y += (targetY - sv.padMesh.position.y) * Math.min(1, dt * 16);
      sv.padMat.color.setHex(state.isPressed ? 0x22c55e : sv.idleColor);
      sv.padMat.emissive.setHex(state.isPressed ? 0x16a34a : sv.idleColor);
      sv.padMat.emissiveIntensity = state.isPressed ? 0.55 : 0.2;

      if (sv.badgeSprite && sv.activeTex && sv.idleTex && state.isPressed !== sv.wasPressed) {
        (sv.badgeSprite.material as THREE.SpriteMaterial).map = state.isPressed
          ? sv.activeTex
          : sv.idleTex;
        (sv.badgeSprite.material as THREE.SpriteMaterial).needsUpdate = true;
      }
      sv.wasPressed = state.isPressed;

      if (sv.wiggleTimer > 0) {
        sv.wiggleTimer = Math.max(0, sv.wiggleTimer - dt);
        sv.group.position.x = sv.baseX + Math.sin(sv.wiggleTimer * 48) * 0.11;
      } else {
        sv.group.position.x = sv.baseX;
      }
    }

    // Update Linked Gates (smoothly retract upward into the gate header when opened!)
    for (const gv of this.gateVisuals) {
      const state = gates.find((g) => g.id === gv.id);
      if (!state) continue;
      const targetScaleY = state.isOpen ? 0.08 : 1;
      gv.group.scale.y += (targetScaleY - gv.group.scale.y) * Math.min(1, dt * 10);
    }

    // Update Goal Star
    if (this.goalStar) {
      this.goalStar.rotation.y = time * 1.8;
      this.goalStar.position.y = this.goalStar.userData.baseY + Math.sin(time * 3.2) * 0.18;
    }

    if (goalReached && !this.confettiTriggered && this.goalStar) {
      this.confettiTriggered = true;
      this.spawnConfetti(this.goalStar.position);
    }

    if (this.confetti.length > 0) {
      for (const piece of this.confetti) {
        piece.vel.y -= 14 * dt;
        piece.mesh.position.addScaledVector(piece.vel, dt);
        piece.mesh.rotation.x += piece.rotSpeed.x * dt;
        piece.mesh.rotation.y += piece.rotSpeed.y * dt;
        piece.mesh.rotation.z += piece.rotSpeed.z * dt;
      }
    }
  }

  private buildBackdrop(level: LevelDefinition, world: WorldGrid): void {
    const backZ = Math.min(-6, world.bounds.minZ - 9);

    const hillMat1 = new THREE.MeshBasicMaterial({ color: 0x86efac });
    const hillMat2 = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const hillConfigs = [
      { x: 8, y: -1, z: backZ, r: 9, mat: hillMat1 },
      { x: 24, y: 0, z: backZ - 1, r: 12, mat: hillMat2 },
      { x: 40, y: -1, z: backZ - 0.5, r: 11, mat: hillMat1 },
      { x: 56, y: 0, z: backZ - 1.5, r: 11, mat: hillMat2 },
    ];
    for (const h of hillConfigs) {
      const hill = new THREE.Mesh(new THREE.CircleGeometry(h.r, 32), h.mat);
      hill.position.set(h.x, h.y, h.z);
      this.root.add(hill);
    }

    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cloudCount = Math.ceil((level.bounds.maxX - level.bounds.minX) / 9);
    for (let i = 0; i < cloudCount; i++) {
      const cloud = new THREE.Group();
      const baseX = i * 9.5 + 3;
      const baseY = 12.5 + (i % 3) * 2.2;
      for (const [ox, oy, rad] of [
        [-0.9, 0, 0.75],
        [0, 0.35, 1.0],
        [0.95, 0.05, 0.78],
      ]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 12), cloudMat);
        puff.position.set(ox, oy, 0);
        cloud.add(puff);
      }
      cloud.position.set(baseX, baseY, backZ + 1 - (i % 2));
      this.root.add(cloud);
    }
  }

  private buildTiles(level: LevelDefinition, world: WorldGrid): void {
    // Subtle light/dark checkerboard pairs so X/Z grid steps are crystal-clear in 3D
    const matPairs: Record<TileStyle, [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]> = {
      grass: [
        new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.65, metalness: 0.02 }),
        new THREE.MeshStandardMaterial({ color: 0xce8e58, roughness: 0.65, metalness: 0.02 }),
      ],
      wood: [
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.05 }),
        new THREE.MeshStandardMaterial({ color: 0xe68e08, roughness: 0.45, metalness: 0.05 }),
      ],
      stone: [
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.05 }),
        new THREE.MeshStandardMaterial({ color: 0x8393aa, roughness: 0.55, metalness: 0.05 }),
      ],
      bridge: [
        new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.45, metalness: 0.05 }),
        new THREE.MeshStandardMaterial({ color: 0xf45d74, roughness: 0.45, metalness: 0.05 }),
      ],
    };

    const grassTopLight = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      roughness: 0.45,
      metalness: 0.02,
    });
    const grassTopDark = new THREE.MeshStandardMaterial({
      color: 0x3bd271,
      roughness: 0.45,
      metalness: 0.02,
    });

    for (const rect of level.solids) {
      const style: TileStyle = rect.style ?? 'stone';
      const [matA, matB] = matPairs[style];
      const baseZ = rect.z ?? 0;
      const depth = rect.depth ?? 1;

      for (let dz = 0; dz < depth; dz++) {
        for (let dy = 0; dy < rect.height; dy++) {
          for (let dx = 0; dx < rect.width; dx++) {
            const tx = rect.x + dx;
            const ty = rect.y + dy;
            const tz = baseZ + dz;
            const checker = Math.abs(tx + tz) % 2 === 0;

            const tile = new THREE.Mesh(TILE_GEO, checker ? matA : matB);
            tile.position.set(tx + 0.5, ty + 0.5, tz + 0.5);
            tile.receiveShadow = true;
            tile.castShadow = true;
            tile.userData.voxelCoord = { x: tx, y: ty, z: tz };
            this.root.add(tile);

            if (style === 'grass' && !world.isStaticSolidTile(tx, ty + 1, tz)) {
              const cap = new THREE.Mesh(GRASS_CAP_GEO, checker ? grassTopLight : grassTopDark);
              cap.position.set(tx + 0.5, ty + 0.92, tz + 0.5);
              cap.receiveShadow = true;
              cap.userData.voxelCoord = { x: tx, y: ty, z: tz };
              this.root.add(cap);
            }
          }
        }
      }
    }
  }

  private buildMirrors(level: LevelDefinition): void {
    for (const m of level.mirrors) {
      const group = new THREE.Group();
      group.position.set(m.position.x + 0.5, m.position.y, m.position.z + 0.5);

      const frameMat = new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.2,
      });

      const pillarGeo = new RoundedBoxGeometry(0.24, 2.2, 0.32, 3, 0.06);
      const leftPillar = new THREE.Mesh(pillarGeo, frameMat);
      leftPillar.position.set(-0.52, 1.1, -0.35);
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(pillarGeo, frameMat);
      rightPillar.position.set(0.52, 1.1, -0.35);
      group.add(rightPillar);

      const topBar = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.28, 0.36, 3, 0.07), frameMat);
      topBar.position.set(0, 2.2, -0.35);
      group.add(topBar);

      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.55,
        roughness: 0.1,
        metalness: 0.4,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.0), glassMat);
      glass.position.set(0, 1.05, -0.35);
      group.add(glass);

      const maxCopies = m.maxCopies ?? 1;
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.6,
        roughness: 0.2,
      });
      const orbs: THREE.Mesh[] = [];
      for (let i = 0; i < maxCopies; i++) {
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), orbMat);
        const offset = (i - (maxCopies - 1) * 0.5) * 0.42;
        orb.position.set(offset, 2.55, -0.2);
        group.add(orb);
        orbs.push(orb);
      }

      this.root.add(group);
      this.mirrorVisuals.push({ id: m.id, glassMat, frameMat, orbs });
    }
  }

  private buildPortals(level: LevelDefinition): void {
    for (const p of level.portals ?? []) {
      const group = new THREE.Group();
      group.position.set(p.position.x + 0.5, p.position.y, p.position.z + 0.5);

      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.4,
        roughness: 0.2,
        metalness: 0.3,
      });

      const pillarGeo = new RoundedBoxGeometry(0.26, 2.5, 0.36, 3, 0.08);
      const leftPillar = new THREE.Mesh(pillarGeo, frameMat);
      leftPillar.position.set(-0.62, 1.25, 0);
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(pillarGeo, frameMat);
      rightPillar.position.set(0.62, 1.25, 0);
      group.add(rightPillar);

      const archTop = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.32, 0.4, 3, 0.09), frameMat);
      archTop.position.set(0, 2.5, 0);
      group.add(archTop);

      // Shimmering translucent portal doorway
      const vortexMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x6366f1,
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      });
      const vortex = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.25), vortexMat);
      vortex.position.set(0, 1.18, 0);
      group.add(vortex);

      // Floating rotating 3D cube signifier (shown when portal leads to 3D!)
      const cube3D = new THREE.Group();
      const innerCube = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.55, 0.55),
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.85,
        })
      );
      const wireCube = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 0.6, 0.6)),
        new THREE.LineBasicMaterial({ color: 0xffffff })
      );
      cube3D.add(innerCube, wireCube);
      cube3D.position.set(0, 1.2, 0.15);
      group.add(cube3D);

      // Floating glowing 2D square signifier (shown when portal returns to 2D!)
      const square2D = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.62),
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          side: THREE.DoubleSide,
        })
      );
      square2D.position.set(0, 1.2, 0.15);
      square2D.visible = false;
      group.add(square2D);

      this.root.add(group);
      this.portalVisuals.push({ id: p.id, vortexMat, cube3D, square2D });
    }
  }

  private buildSwitches(level: LevelDefinition): void {
    for (const s of level.switches ?? []) {
      const group = new THREE.Group();
      group.position.set(s.position.x + 0.5, s.position.y, s.position.z + 0.5);

      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.5,
        metalness: 0.25,
      });
      const base = new THREE.Mesh(
        new RoundedBoxGeometry(0.96, 0.1, 0.96, 2, 0.03),
        baseMat
      );
      base.position.y = 0.04;
      base.receiveShadow = true;
      group.add(base);

      const idleColor = s.color ?? 0xf97316;
      const padMat = new THREE.MeshStandardMaterial({
        color: idleColor,
        emissive: idleColor,
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.1,
      });
      const padMesh = new THREE.Mesh(
        new RoundedBoxGeometry(0.82, 0.16, 0.82, 3, 0.05),
        padMat
      );
      padMesh.position.y = 0.16;
      padMesh.castShadow = true;
      padMesh.receiveShadow = true;
      group.add(padMesh);

      let badgeSprite: THREE.Sprite | undefined;
      let activeTex: THREE.CanvasTexture | undefined;
      let idleTex: THREE.CanvasTexture | undefined;
      if (s.requiredValue !== undefined) {
        idleTex = createFactorBadgeTexture(s.requiredValue, false);
        activeTex = createFactorBadgeTexture(s.requiredValue, true);
        badgeSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: idleTex, transparent: true, depthTest: false })
        );
        badgeSprite.position.set(0, 0.95, 0.25);
        badgeSprite.scale.set(0.95, 0.95, 1);
        badgeSprite.renderOrder = 19;
        group.add(badgeSprite);
      }

      this.root.add(group);
      this.switchVisuals.push({
        id: s.id,
        group,
        baseX: s.position.x + 0.5,
        padMesh,
        padMat,
        idleColor,
        badgeSprite,
        activeTex,
        idleTex,
        wasPressed: false,
        wiggleTimer: 0,
      });
    }
  }

  private buildGates(level: LevelDefinition): void {
    for (const g of level.gates ?? []) {
      const w = g.width ?? 1;
      const h = g.height;
      const d = g.depth ?? 1;

      // Anchor gate at its top header (y + h) so scaling Y retracts cleanly upward without clipping into stone above
      const group = new THREE.Group();
      group.position.set(g.position.x + w * 0.5, g.position.y + h, g.position.z + d * 0.5);

      const frameMat = new THREE.MeshStandardMaterial({
        color: g.color ?? 0xf59e0b,
        roughness: 0.35,
        metalness: 0.25,
      });
      const barMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.4,
        metalness: 0.35,
      });

      // Sturdy top & bottom gate beams (in local top-anchored coordinates [-h .. 0])
      const beamGeo = new RoundedBoxGeometry(w * 0.94, 0.28, d * 0.82, 2, 0.06);
      const bottomBeam = new THREE.Mesh(beamGeo, frameMat);
      bottomBeam.position.y = -h + 0.16;
      bottomBeam.castShadow = true;
      group.add(bottomBeam);

      const topBeam = new THREE.Mesh(beamGeo, frameMat);
      topBeam.position.y = -0.16;
      topBeam.castShadow = true;
      group.add(topBeam);

      // Vertical gate bars
      const barCount = Math.max(2, Math.round(w * 3));
      const barGeo = new THREE.CylinderGeometry(0.08, 0.08, h - 0.3, 10);
      for (let i = 0; i < barCount; i++) {
        const bx = ((i + 0.5) / barCount - 0.5) * w * 0.82;
        const bar = new THREE.Mesh(barGeo, barMat);
        bar.position.set(bx, -h * 0.5, 0);
        bar.castShadow = true;
        group.add(bar);
      }

      // Glowing lock emblem in center of gate
      const lockMesh = new THREE.Mesh(
        new RoundedBoxGeometry(0.44, 0.44, d * 0.86, 3, 0.08),
        frameMat
      );
      lockMesh.position.set(0, -h * 0.5, 0);
      group.add(lockMesh);

      this.root.add(group);
      this.gateVisuals.push({ id: g.id, group });
    }
  }

  private buildRayPickups(level: LevelDefinition): void {
    for (const p of level.rayPickups) {
      const group = new THREE.Group();
      group.position.set(p.position.x + 0.5, p.position.y, p.position.z + 0.5);

      const pedMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        roughness: 0.3,
        metalness: 0.1,
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.18, 20), pedMat);
      ped.position.y = 0.09;
      group.add(ped);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.3,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
      crystal.position.y = 0.78;
      crystal.castShadow = true;
      group.add(crystal);

      this.root.add(group);
      this.pickupVisuals.push({ id: p.id, group, crystal });
    }
  }

  private buildNumberTracks(level: LevelDefinition): void {
    for (const t of level.numberTracks) {
      if (t.waypoints.length < 2) continue;

      const rayCount = Math.max(1, Math.floor(t.trackFactor));
      const rayAxis = t.rayAxis ?? 'y';
      const baseSpacing = rayAxis === 'y' ? 0.36 : 0.55;
      const maxSpan = rayAxis === 'y' ? 1.8 : 2.6;
      const spacing = rayCount > 1 ? Math.min(baseSpacing, maxSpan / (rayCount - 1)) : 0;
      const halfSpan = ((rayCount - 1) * spacing) * 0.5;
      const tubeRadius = rayCount === 1 ? 0.14 : 0.075;

      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.3,
        roughness: 0.25,
        metalness: 0.2,
      });

      const tickMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 0.4,
      });
      const dotGeo = new THREE.SphereGeometry(tubeRadius * 1.25, 10, 8);

      // Render one distinct parallel glowing ray line per required ray along the track's orientation axis
      for (let rayIdx = 0; rayIdx < rayCount; rayIdx++) {
        const offset = rayIdx * spacing - halfSpan;
        const ox = rayAxis === 'x' ? offset : 0;
        const oy = rayAxis === 'y' ? offset : 0;
        const oz = rayAxis === 'z' ? offset : 0;
        const points = t.waypoints.map(
          (w) => new THREE.Vector3(w.x + ox, w.y + oy, w.z + 0.5 + oz)
        );
        const curve = new THREE.CatmullRomCurve3(points);
        const tubeGeo = new THREE.TubeGeometry(curve, 40, tubeRadius, 10, false);
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        this.root.add(tube);

        for (let i = 1; i <= 5; i++) {
          const pt = curve.getPoint(i / 6);
          const dot = new THREE.Mesh(dotGeo, tickMat);
          dot.position.copy(pt);
          this.root.add(dot);
        }
      }

      const activeTex = createFactorBadgeTexture(t.trackFactor, true);
      const idleTex = createFactorBadgeTexture(t.trackFactor, false);
      const badgeMat = new THREE.SpriteMaterial({
        map: idleTex,
        transparent: true,
        depthTest: false,
      });
      const badgeSprite = new THREE.Sprite(badgeMat);
      badgeSprite.position.set(
        t.waypoints[0].x,
        t.waypoints[0].y + (rayAxis === 'y' ? halfSpan + 1.05 : 1.15),
        t.waypoints[0].z + 0.5
      );
      badgeSprite.scale.set(1.3, 1.3, 1);
      badgeSprite.renderOrder = 18;
      this.root.add(badgeSprite);

      this.trackVisuals.push({
        id: t.id,
        factor: t.trackFactor,
        tubeMat,
        badgeSprite,
        activeTex,
        idleTex,
        wasEligible: false,
      });
    }
  }

  private buildGoal(level: LevelDefinition): void {
    const g = new THREE.Group();
    const baseY = level.goal.position.y + 1.15;
    g.position.set(level.goal.position.x + 0.5, baseY, level.goal.position.z + 0.5);
    g.userData.baseY = baseY;

    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.72 : 0.34;
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    starGeo.center();

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.25,
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.castShadow = true;
    g.add(starMesh);

    this.root.add(g);
    this.goalStar = g;
  }

  private spawnConfetti(origin: THREE.Vector3): void {
    const colors = [0xef4444, 0xfb923c, 0xfacc15, 0x4ade80, 0x38bdf8, 0x818cf8, 0xec4899];
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.08);
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.3,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 6;
      this.root.add(mesh);
      this.confetti.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          4 + Math.random() * 7,
          (Math.random() - 0.5) * 5
        ),
        rotSpeed: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
      });
    }
  }
}
