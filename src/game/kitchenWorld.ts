import * as THREE from 'three';
import { GAME_CONFIG, KITCHEN_ZONES } from './config';
import type { KitchenTextures } from './textures';

interface SteamPuff {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  speed: number;
}

/**
 * Endless chunk-recycled 3D kitchen counter world with STRICT figure-ground separation:
 *  - Active lane (Z ∈ [-0.74, +0.74], Y = 0): bright crisp marble strip w/ dark trim edges
 *  - Atmospheric depth veil (Z = -1.65): subtle aerial perspective mist separating fg/bg
 *  - Recessed background (Z ∈ [-3.45, -2.35]): muted pastel appliances & wall (no cast shadows)
 *  - 4 smoothly morphing Kitchen Zones (Morning Prep, Stovetop Sizzle, Dish-Sink, Midnight Fridge)
 *  - InstancedMesh batching for repeated cabinet doors & brass handles
 */
export class KitchenWorld {
  public readonly group = new THREE.Group();
  private readonly chunks: THREE.Group[] = [];
  private readonly steamPuffs: SteamPuff[] = [];
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly depthVeil: THREE.Mesh;
  private readonly depthVeilMat: THREE.MeshBasicMaterial;
  private readonly dustPoints: THREE.Points;
  private readonly dustBaseX: Float32Array;
  private readonly scene: THREE.Scene;

  private readonly chunkLength = GAME_CONFIG.chunkLength;
  private readonly chunkCount = GAME_CONFIG.chunkCount;

  private readonly matCounterBg: THREE.MeshStandardMaterial;
  private readonly matRunnerLane: THREE.MeshStandardMaterial;
  private readonly matLaneTrim: THREE.MeshStandardMaterial;
  private readonly matCounterLip: THREE.MeshStandardMaterial;
  private readonly matBacksplash: THREE.MeshStandardMaterial;
  private readonly matWoodMuted: THREE.MeshStandardMaterial;
  private readonly matCabinet: THREE.MeshStandardMaterial;
  private readonly matBrass: THREE.MeshStandardMaterial;
  private readonly matSteel: THREE.MeshStandardMaterial;
  private readonly matCopper: THREE.MeshStandardMaterial;
  private readonly matMintMuted: THREE.MeshStandardMaterial;
  private readonly matFloor: THREE.MeshStandardMaterial;
  private readonly matSky: THREE.MeshBasicMaterial;
  private readonly matBeam: THREE.MeshBasicMaterial;
  private readonly matCeramicMuted: THREE.MeshStandardMaterial;
  private readonly matTerracottaMuted: THREE.MeshStandardMaterial;
  private readonly matLeafMuted: THREE.MeshStandardMaterial;
  private readonly matRedMuted: THREE.MeshStandardMaterial;
  private readonly matSteam: THREE.MeshBasicMaterial;

  private readonly curBg = new THREE.Color(KITCHEN_ZONES[0].bgHex);
  private readonly curFog = new THREE.Color(KITCHEN_ZONES[0].fogHex);
  private readonly curVeil = new THREE.Color(KITCHEN_ZONES[0].veilHex);
  private readonly curHemiSky = new THREE.Color(KITCHEN_ZONES[0].hemiSky);
  private readonly curHemiGround = new THREE.Color(KITCHEN_ZONES[0].hemiGround);
  private readonly curSun = new THREE.Color(KITCHEN_ZONES[0].sunColor);
  private readonly targetColor = new THREE.Color();

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    this.scene = scene;
    scene.add(this.group);

    scene.background = this.curBg.clone();
    scene.fog = new THREE.Fog(this.curFog.clone(), 28, 72);

    this.hemiLight = new THREE.HemisphereLight(
      KITCHEN_ZONES[0].hemiSky,
      KITCHEN_ZONES[0].hemiGround,
      KITCHEN_ZONES[0].hemiInt
    );
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(KITCHEN_ZONES[0].sunColor, KITCHEN_ZONES[0].sunInt);
    this.sunLight.position.set(12, 16, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 24;
    this.sunLight.shadow.camera.top = 12;
    this.sunLight.shadow.camera.bottom = -8;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight('#A6D8FF', 0.65);
    rim.position.set(-8, 6, -9);
    scene.add(rim);

    // Active runner lane materials (bright, crisp, high-contrast!)
    this.matRunnerLane = new THREE.MeshStandardMaterial({
      map: textures.runnerLane,
      roughness: 0.28,
      metalness: 0.04,
    });
    this.matLaneTrim = new THREE.MeshStandardMaterial({
      color: '#B5A287',
      roughness: 0.48,
      metalness: 0.08,
    });

    // Recessed background materials (soft, desaturated, matte so foreground pops!)
    this.matCounterBg = new THREE.MeshStandardMaterial({
      map: textures.counterTop,
      roughness: 0.58,
      metalness: 0.02,
    });
    this.matCounterLip = new THREE.MeshStandardMaterial({
      color: '#D5C6B0',
      roughness: 0.48,
      metalness: 0.04,
    });
    this.matBacksplash = new THREE.MeshStandardMaterial({
      map: textures.subwayTile,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.matWoodMuted = new THREE.MeshStandardMaterial({
      map: textures.woodGrain,
      color: '#D8C2A8',
      roughness: 0.80,
      metalness: 0.0,
    });
    this.matCabinet = new THREE.MeshStandardMaterial({
      map: textures.cabinetCream,
      roughness: 0.72,
      metalness: 0.0,
    });
    // Real RoomEnvironment IBL makes these metals gleam nicely!
    this.matBrass = new THREE.MeshStandardMaterial({
      color: '#DFB664',
      roughness: 0.32,
      metalness: 0.62,
    });
    this.matSteel = new THREE.MeshStandardMaterial({
      color: '#C8CFD8',
      roughness: 0.28,
      metalness: 0.65,
    });
    this.matCopper = new THREE.MeshStandardMaterial({
      color: '#C98A69',
      roughness: 0.32,
      metalness: 0.58,
    });
    this.matMintMuted = new THREE.MeshStandardMaterial({
      color: '#A5C8C0',
      roughness: 0.58,
      metalness: 0.06,
    });
    this.matFloor = new THREE.MeshStandardMaterial({
      map: textures.floorTile,
      roughness: 0.72,
    });
    this.matSky = new THREE.MeshBasicMaterial({ color: '#AEDCF5' });
    this.matBeam = new THREE.MeshBasicMaterial({
      color: '#FFF5D0',
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.matCeramicMuted = new THREE.MeshStandardMaterial({ color: '#EAE5DC', roughness: 0.60 });
    this.matTerracottaMuted = new THREE.MeshStandardMaterial({ color: '#C28A72', roughness: 0.85 });
    this.matLeafMuted = new THREE.MeshStandardMaterial({ color: '#78A376', roughness: 0.78 });
    this.matRedMuted = new THREE.MeshStandardMaterial({ color: '#C4756B', roughness: 0.68 });
    this.matSteam = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    // Seamless atmospheric depth veil sitting strictly BETWEEN active lane (Z=0) and background (Z<=-2.35)!
    this.depthVeilMat = new THREE.MeshBasicMaterial({
      color: KITCHEN_ZONES[0].veilHex,
      transparent: true,
      opacity: KITCHEN_ZONES[0].veilOpacity,
      depthWrite: false,
    });
    this.depthVeil = new THREE.Mesh(new THREE.PlaneGeometry(96, 14), this.depthVeilMat);
    this.depthVeil.position.set(0, 5.2, GAME_CONFIG.depthVeilZ);
    this.depthVeil.renderOrder = -1;
    scene.add(this.depthVeil);

    for (let i = 0; i < this.chunkCount; i++) {
      const chunk = this.buildChunk(i);
      chunk.position.x = (i - 1) * this.chunkLength;
      this.chunks.push(chunk);
      this.group.add(chunk);
    }

    const moteCount = 80;
    const pos = new Float32Array(moteCount * 3);
    this.dustBaseX = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const dx = (Math.random() - 0.35) * 34;
      this.dustBaseX[i] = dx;
      pos[i * 3] = dx;
      pos[i * 3 + 1] = 0.7 + Math.random() * 4.2;
      pos[i * 3 + 2] = -2.2 + Math.random() * 3.4;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: '#FFF4C8',
        size: 0.075,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    scene.add(this.dustPoints);
  }

  private buildChunk(variant: number): THREE.Group {
    const g = new THREE.Group();
    const L = this.chunkLength;
    const counterDepth = GAME_CONFIG.counterMaxZ - GAME_CONFIG.counterMinZ;
    const counterMidZ = (GAME_CONFIG.counterMaxZ + GAME_CONFIG.counterMinZ) * 0.5;

    // 1. Main recessed granite counter slab (top at Y = -0.008 so active marble track sits proud at Y = 0!)
    const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(L, 0.28, counterDepth), this.matCounterBg);
    baseSlab.position.set(L * 0.5, -0.148, counterMidZ);
    baseSlab.receiveShadow = true;
    g.add(baseSlab);

    // 2. DEDICATED BRIGHT RUNNER LANE (Z ∈ [-0.74, +0.74], top at Y = 0.0!)
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(L, GAME_CONFIG.runnerLaneHalfZ * 2),
      this.matRunnerLane
    );
    lane.rotation.x = -Math.PI * 0.5;
    lane.position.set(L * 0.5, 0.0, 0);
    lane.receiveShadow = true;
    g.add(lane);

    // Crisp subtle lane guide trim bars separating active lane from rear background!
    for (const tz of [-GAME_CONFIG.runnerLaneHalfZ - 0.04, GAME_CONFIG.runnerLaneHalfZ + 0.04]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(L, 0.016, 0.08), this.matLaneTrim);
      trim.position.set(L * 0.5, 0.002, tz);
      trim.receiveShadow = true;
      g.add(trim);
    }

    // Bullnose front edge lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(L, 0.22, 0.14), this.matCounterLip);
    lip.position.set(L * 0.5, -0.15, GAME_CONFIG.counterMaxZ + 0.03);
    g.add(lip);

    // 3. Under-counter base cabinet body + INSTANCED doors & brass handles (fewer draw calls!)
    const baseBody = new THREE.Mesh(new THREE.BoxGeometry(L, 2.95, counterDepth - 0.35), this.matCabinet);
    baseBody.position.set(L * 0.5, -1.75, counterMidZ - 0.16);
    g.add(baseBody);

    const doorGeo = new THREE.BoxGeometry(L / 4 - 0.18, 2.25, 0.1);
    const doorInst = new THREE.InstancedMesh(doorGeo, this.matCabinet, 4);
    const handleGeo = new THREE.BoxGeometry(0.1, 0.44, 0.1);
    const handleInst = new THREE.InstancedMesh(handleGeo, this.matBrass, 4);
    const tmp = new THREE.Object3D();
    for (let i = 0; i < 4; i++) {
      const cx = i * (L / 4) + L / 8;
      tmp.position.set(cx, -1.62, GAME_CONFIG.counterMaxZ - 0.22);
      tmp.updateMatrix();
      doorInst.setMatrixAt(i, tmp.matrix);
      tmp.position.set(cx + (i % 2 === 0 ? 1.15 : -1.15), -1.12, GAME_CONFIG.counterMaxZ - 0.12);
      tmp.updateMatrix();
      handleInst.setMatrixAt(i, tmp.matrix);
    }
    doorInst.instanceMatrix.needsUpdate = true;
    handleInst.instanceMatrix.needsUpdate = true;
    g.add(doorInst, handleInst);

    // 4. Kitchen checker floor below
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, 14), this.matFloor);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(L * 0.5, -3.2, 2.0);
    g.add(floor);

    // 5. Recessed subway-tile backsplash wall (Z = -3.45!)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(L, 5.2, 0.25), this.matBacksplash);
    wall.position.set(L * 0.5, 2.6, GAME_CONFIG.bgWallZ - 0.12);
    g.add(wall);

    const curb = new THREE.Mesh(new THREE.BoxGeometry(L, 0.24, 0.14), this.matCounterLip);
    curb.position.set(L * 0.5, 0.12, GAME_CONFIG.bgWallZ + 0.04);
    g.add(curb);

    const header = new THREE.Mesh(
      new THREE.BoxGeometry(L, 4.5, 0.3),
      new THREE.MeshStandardMaterial({ color: '#EAE2D3', roughness: 0.90 })
    );
    header.position.set(L * 0.5, 7.1, GAME_CONFIG.bgWallZ - 0.12);
    g.add(header);

    // 6. Alternating Sunlit Windows vs Upper Cabinets & Copper Pans (strictly at Z ≈ -2.95..-3.35)
    if (variant % 2 === 0) {
      this.addSunlitWindow(g, L * 0.5, 3.25);
      this.addUpperShelf(g, 2.2, 2.8);
      this.addUpperShelf(g, L - 2.2, 2.8);
    } else {
      this.addUpperCabinet(g, 6.2, 3.95);
      this.addUpperCabinet(g, 12.8, 3.95);
      this.addHangingPots(g, 9.5, 3.65);
    }

    // 7. Recessed Background Appliances (Z ∈ [-2.95, -2.55], castShadow = false for calm depth!)
    if (variant % 3 === 0) {
      this.addStovetopWithPot(g, 4.2);
      this.addBasilPot(g, 9.6);
      this.addFruitBowl(g, 13.2);
    } else if (variant % 3 === 1) {
      this.addRetroFridge(g, 2.0);
      this.addMicrowave(g, 7.8);
      this.addKettle(g, 11.4);
      this.addPlateStack(g, 14.2);
    } else {
      this.addBreadBox(g, 3.6);
      this.addCoffeeMachine(g, 8.6);
      this.addBasilPot(g, 12.0);
      this.addKettle(g, 14.4);
    }

    return g;
  }

  private addSunlitWindow(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.bgWallZ + 0.03;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.2), this.matSky);
    sky.position.set(x, y, z);
    g.add(sky);

    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 22), new THREE.MeshBasicMaterial({ color: '#FFF6C8' }));
    sunDisc.position.set(x + 1.4, y + 0.65, z + 0.02);
    g.add(sunDisc);

    const bars: Array<[number, number, number, number]> = [
      [0, 1.65, 5.9, 0.22], [0, -1.65, 6.1, 0.28],
      [-2.85, 0, 0.22, 3.4], [2.85, 0, 0.22, 3.4],
      [0, 0, 0.14, 3.2], [0, 0.1, 5.6, 0.14],
    ];
    for (const [ox, oy, w, h] of bars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), this.matWoodMuted);
      bar.position.set(x + ox, y + oy, z + 0.08);
      g.add(bar);
    }

    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.8), this.matBeam);
    shaft.position.set(x - 0.5, 2.0, -2.2);
    shaft.rotation.z = -0.32;
    shaft.rotation.x = 0.18;
    g.add(shaft);
  }

  private addUpperShelf(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.bgWallZ + 0.42;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.72), this.matWoodMuted);
    plank.position.set(x, y, z);
    g.add(plank);
    const jarGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.44, 12);
    const lidGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12);
    for (let i = -1; i <= 1; i++) {
      const jar = new THREE.Mesh(
        jarGeo,
        i === 0 ? this.matRedMuted : i === -1 ? this.matMintMuted : this.matCeramicMuted
      );
      jar.position.set(x + i * 0.72, y + 0.29, z + 0.04);
      g.add(jar);
      const lid = new THREE.Mesh(lidGeo, this.matBrass);
      lid.position.set(x + i * 0.72, y + 0.54, z + 0.04);
      g.add(lid);
    }
  }

  private addUpperCabinet(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.bgWallZ + 0.55;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 1.1), this.matCabinet);
    cab.position.set(x, y, z);
    g.add(cab);
    const led = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.05, 0.14), new THREE.MeshBasicMaterial({ color: '#FFF0C2' }));
    led.position.set(x, y - 1.12, z + 0.26);
    g.add(led);
    for (const dx of [-0.35, 0.35]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), this.matBrass);
      knob.position.set(x + dx, y - 0.72, z + 0.58);
      g.add(knob);
    }
  }

  private addHangingPots(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.bgWallZ + 0.32;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 10), this.matBrass);
    rail.rotation.z = Math.PI * 0.5;
    rail.position.set(x, y, z);
    g.add(rail);
    [-1.1, 0, 1.1].forEach((dx, idx) => {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.38 + idx * 0.05, 0.36 + idx * 0.05, 0.14, 18), this.matCopper);
      pan.rotation.x = Math.PI * 0.5;
      pan.position.set(x + dx, y - 0.78 - (idx % 2) * 0.15, z + 0.04);
      g.add(pan);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.05), this.matBrass);
      handle.position.set(x + dx, y - 0.32, z + 0.04);
      g.add(handle);
    });
  }

  private addStovetopWithPot(g: THREE.Group, x: number): void {
    const z = -2.72;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 1.25), this.matSteel);
    base.position.set(x, 0.08, z);
    g.add(base);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.65, 1.4, 4), this.matSteel);
    hood.rotation.y = Math.PI * 0.25;
    hood.position.set(x, 4.25, z - 0.05);
    g.add(hood);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.58, 18), this.matRedMuted);
    pot.position.set(x - 0.45, 0.45, z);
    g.add(pot);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.12, 18), this.matRedMuted);
    lid.position.set(x - 0.45, 0.78, z);
    g.add(lid);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), this.matBrass);
    knob.position.set(x - 0.45, 0.88, z);
    g.add(knob);
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22 + i * 0.05, 8, 8), this.matSteam);
      puff.position.set(x - 0.45, 1.15 + i * 0.45, z);
      g.add(puff);
      this.steamPuffs.push({ mesh: puff, baseY: 1.05, phase: i * 1.4, speed: 0.9 + i * 0.15 });
    }
  }

  private addRetroFridge(g: THREE.Group, x: number): void {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 1.45), this.matMintMuted);
    body.position.set(x, 1.9, -2.85);
    g.add(body);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.18), this.matSteel);
    handle.position.set(x + 0.95, 2.2, -2.06);
    g.add(handle);
  }

  private addMicrowave(g: THREE.Group, x: number): void {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.92), this.matCeramicMuted);
    body.position.set(x, 0.525, -2.78);
    g.add(body);
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.72, 0.06),
      new THREE.MeshStandardMaterial({ color: '#45515E', roughness: 0.35, metalness: 0.2 })
    );
    win.position.set(x - 0.2, 0.54, -2.30);
    g.add(win);
  }

  private addKettle(g: THREE.Group, x: number): void {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), this.matCopper);
    body.scale.set(1, 0.85, 1);
    body.position.set(x, 0.36, -2.68);
    g.add(body);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.45, 10), this.matCopper);
    spout.rotation.z = -0.75;
    spout.position.set(x + 0.42, 0.52, -2.68);
    g.add(spout);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 14, Math.PI), this.matBrass);
    handle.position.set(x, 0.58, -2.68);
    g.add(handle);
  }

  private addBreadBox(g: THREE.Group, x: number): void {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.92, 0.92), this.matWoodMuted);
    box.position.set(x, 0.46, -2.76);
    g.add(box);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.85, 14, 1, false, 0, Math.PI), this.matWoodMuted);
    top.rotation.z = Math.PI * 0.5;
    top.rotation.y = Math.PI * 0.5;
    top.position.set(x, 0.92, -2.76);
    g.add(top);
  }

  private addCoffeeMachine(g: THREE.Group, x: number): void {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.45, 0.92), this.matRedMuted);
    base.position.set(x, 0.725, -2.76);
    g.add(base);
    const carafe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.52, 14),
      new THREE.MeshStandardMaterial({ color: '#4B3A32', roughness: 0.32 })
    );
    carafe.position.set(x, 0.32, -2.28);
    g.add(carafe);
  }

  private addBasilPot(g: THREE.Group, x: number): void {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.56, 14), this.matTerracottaMuted);
    pot.position.set(x, 0.28, -2.66);
    g.add(pot);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), this.matLeafMuted);
      leaf.scale.set(1.1, 0.7, 0.9);
      leaf.position.set(x + Math.cos(a) * 0.22, 0.68 + (i % 2) * 0.16, -2.66 + Math.sin(a) * 0.22);
      g.add(leaf);
    }
  }

  private addFruitBowl(g: THREE.Group, x: number): void {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.32, 0.32, 18), this.matCeramicMuted);
    bowl.position.set(x, 0.16, -2.66);
    g.add(bowl);
    const colors = ['#D17A70', '#E2C26D', '#8BB57A'];
    colors.forEach((col, idx) => {
      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.20, 12, 10),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      fruit.position.set(x + (idx - 1) * 0.26, 0.38, -2.66 + (idx % 2) * 0.14);
      g.add(fruit);
    });
  }

  private addPlateStack(g: THREE.Group, x: number): void {
    for (let i = 0; i < 4; i++) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.08, 18), this.matCeramicMuted);
      plate.position.set(x, 0.04 + i * 0.09, -2.68);
      g.add(plate);
    }
  }

  public snapZone(zoneIndex: number): void {
    const zone = KITCHEN_ZONES[zoneIndex % KITCHEN_ZONES.length];
    this.curBg.set(zone.bgHex);
    this.curFog.set(zone.fogHex);
    this.curVeil.set(zone.veilHex);
    this.curHemiSky.set(zone.hemiSky);
    this.curHemiGround.set(zone.hemiGround);
    this.curSun.set(zone.sunColor);

    (this.scene.background as THREE.Color).copy(this.curBg);
    (this.scene.fog as THREE.Fog).color.copy(this.curFog);
    this.depthVeilMat.color.copy(this.curVeil);
    this.depthVeilMat.opacity = zone.veilOpacity;
    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGround);
    this.hemiLight.intensity = zone.hemiInt;
    this.sunLight.color.copy(this.curSun);
    this.sunLight.intensity = zone.sunInt;
  }

  public update(playerX: number, time: number, dt: number, zoneIndex: number): void {
    const zone = KITCHEN_ZONES[zoneIndex % KITCHEN_ZONES.length];
    const k = 1 - Math.exp(-1.8 * Math.min(dt, 0.1));

    // Smooth biome lighting & atmospheric depth veil transitions!
    this.curBg.lerp(this.targetColor.set(zone.bgHex), k);
    this.curFog.lerp(this.targetColor.set(zone.fogHex), k);
    this.curVeil.lerp(this.targetColor.set(zone.veilHex), k);
    this.curHemiSky.lerp(this.targetColor.set(zone.hemiSky), k);
    this.curHemiGround.lerp(this.targetColor.set(zone.hemiGround), k);
    this.curSun.lerp(this.targetColor.set(zone.sunColor), k);

    (this.scene.background as THREE.Color).copy(this.curBg);
    (this.scene.fog as THREE.Fog).color.copy(this.curFog);
    this.depthVeilMat.color.copy(this.curVeil);
    this.depthVeilMat.opacity += (zone.veilOpacity - this.depthVeilMat.opacity) * k;
    this.hemiLight.color.copy(this.curHemiSky);
    this.hemiLight.groundColor.copy(this.curHemiGround);
    this.hemiLight.intensity += (zone.hemiInt - this.hemiLight.intensity) * k;
    this.sunLight.color.copy(this.curSun);
    this.sunLight.intensity += (zone.sunInt - this.sunLight.intensity) * k;

    this.depthVeil.position.x = playerX + 4;

    // Recycle chunks seamlessly
    for (const chunk of this.chunks) {
      while (chunk.position.x + this.chunkLength < playerX - 20) {
        let maxX = -Infinity;
        for (const c of this.chunks) if (c.position.x > maxX) maxX = c.position.x;
        chunk.position.x = maxX + this.chunkLength;
      }
      while (chunk.position.x > playerX + (this.chunkCount - 1.5) * this.chunkLength) {
        let minX = Infinity;
        for (const c of this.chunks) if (c.position.x < minX) minX = c.position.x;
        chunk.position.x = minX - this.chunkLength;
      }
    }

    this.sunLight.position.set(playerX + 12, 16, 12);
    this.sunLight.target.position.set(playerX + 3, 0, 0);

    for (const s of this.steamPuffs) {
      const t = (time * s.speed + s.phase) % 2.4;
      const frac = t / 2.4;
      s.mesh.position.y = s.baseY + frac * 1.9;
      s.mesh.scale.setScalar(0.65 + frac * 1.35);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.28;
    }

    const pos = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, playerX + this.dustBaseX[i] + Math.sin(time * 0.5 + i) * 0.45);
      pos.setY(i, 0.7 + ((i * 0.37 + time * 0.14) % 4.0));
    }
    pos.needsUpdate = true;
  }
}
