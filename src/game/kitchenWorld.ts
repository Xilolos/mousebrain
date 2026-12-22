import * as THREE from 'three';
import { GAME_CONFIG } from './config';
import type { KitchenTextures } from './textures';

interface SteamPuff {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  speed: number;
}

/**
 * Endless chunk-recycled sunlit 3D kitchen counter world.
 * Runs along +X; runner surface is Y = 0, Z = 0.
 */
export class KitchenWorld {
  public readonly group = new THREE.Group();
  private readonly chunks: THREE.Group[] = [];
  private readonly steamPuffs: SteamPuff[] = [];
  private readonly sunLight: THREE.DirectionalLight;
  private readonly dustPoints: THREE.Points;
  private readonly dustBaseX: Float32Array;
  private readonly chunkLength = GAME_CONFIG.chunkLength;
  private readonly chunkCount = GAME_CONFIG.chunkCount;

  private readonly matCounter: THREE.MeshStandardMaterial;
  private readonly matCounterLip: THREE.MeshStandardMaterial;
  private readonly matBacksplash: THREE.MeshStandardMaterial;
  private readonly matWood: THREE.MeshStandardMaterial;
  private readonly matCabinet: THREE.MeshStandardMaterial;
  private readonly matBrass: THREE.MeshStandardMaterial;
  private readonly matSteel: THREE.MeshStandardMaterial;
  private readonly matCopper: THREE.MeshStandardMaterial;
  private readonly matMint: THREE.MeshStandardMaterial;
  private readonly matFloor: THREE.MeshStandardMaterial;
  private readonly matSky: THREE.MeshBasicMaterial;
  private readonly matBeam: THREE.MeshBasicMaterial;
  private readonly matCeramicWhite: THREE.MeshStandardMaterial;
  private readonly matTerracotta: THREE.MeshStandardMaterial;
  private readonly matLeaf: THREE.MeshStandardMaterial;
  private readonly matRed: THREE.MeshStandardMaterial;
  private readonly matSteam: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    scene.add(this.group);

    // Warm morning kitchen sky background & gentle distance depth fog
    scene.background = new THREE.Color('#D9EEFA');
    scene.fog = new THREE.Fog('#EDE3D2', 26, 66);

    // Sunlit warm lighting rig
    const hemi = new THREE.HemisphereLight('#FFFBF0', '#B68A62', 0.95);
    scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#FFF3DC', 2.25);
    this.sunLight.position.set(12, 16, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 20;
    this.sunLight.shadow.camera.top = 12;
    this.sunLight.shadow.camera.bottom = -8;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Subtle cool sky fill/rim light separating mouse & cat silhouettes
    const rim = new THREE.DirectionalLight('#9ED7FF', 0.65);
    rim.position.set(-8, 6, -9);
    scene.add(rim);

    // Shared materials
    this.matCounter = new THREE.MeshStandardMaterial({
      map: textures.counterTop,
      roughness: 0.34,
      metalness: 0.05,
    });
    this.matCounterLip = new THREE.MeshStandardMaterial({
      color: '#D9CBB6',
      roughness: 0.38,
      metalness: 0.06,
    });
    this.matBacksplash = new THREE.MeshStandardMaterial({
      map: textures.subwayTile,
      roughness: 0.25,
      metalness: 0.04,
    });
    this.matWood = new THREE.MeshStandardMaterial({
      map: textures.woodGrain,
      roughness: 0.68,
      metalness: 0.02,
    });
    this.matCabinet = new THREE.MeshStandardMaterial({
      map: textures.cabinetCream,
      roughness: 0.58,
      metalness: 0.02,
    });
    this.matBrass = new THREE.MeshStandardMaterial({
      color: '#E5B447',
      roughness: 0.36,
      metalness: 0.38,
    });
    this.matSteel = new THREE.MeshStandardMaterial({
      color: '#DDE3EC',
      roughness: 0.32,
      metalness: 0.34,
    });
    this.matCopper = new THREE.MeshStandardMaterial({
      color: '#D87E52',
      roughness: 0.36,
      metalness: 0.38,
    });
    this.matMint = new THREE.MeshStandardMaterial({
      color: '#88C8BA',
      roughness: 0.32,
      metalness: 0.14,
    });
    this.matFloor = new THREE.MeshStandardMaterial({
      map: textures.floorTile,
      roughness: 0.55,
    });
    this.matSky = new THREE.MeshBasicMaterial({ color: '#9FD9FA' });
    this.matBeam = new THREE.MeshBasicMaterial({
      color: '#FFF5D0',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.matCeramicWhite = new THREE.MeshStandardMaterial({ color: '#FCF9F2', roughness: 0.22 });
    this.matTerracotta = new THREE.MeshStandardMaterial({ color: '#C66642', roughness: 0.78 });
    this.matLeaf = new THREE.MeshStandardMaterial({ color: '#4B9648', roughness: 0.65 });
    this.matRed = new THREE.MeshStandardMaterial({ color: '#DA4836', roughness: 0.36 });
    this.matSteam = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });

    // Build chunks
    for (let i = 0; i < this.chunkCount; i++) {
      const chunk = this.buildChunk(i);
      chunk.position.x = (i - 1) * this.chunkLength;
      this.chunks.push(chunk);
      this.group.add(chunk);
    }

    // Floating sunlit kitchen dust motes
    const moteCount = 90;
    const pos = new Float32Array(moteCount * 3);
    this.dustBaseX = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const dx = (Math.random() - 0.35) * 32;
      this.dustBaseX[i] = dx;
      pos[i * 3] = dx;
      pos[i * 3 + 1] = 0.6 + Math.random() * 4.4;
      pos[i * 3 + 2] = -2.1 + Math.random() * 3.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#FFF4C8',
      size: 0.08,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(this.dustPoints);
  }

  private buildChunk(variant: number): THREE.Group {
    const g = new THREE.Group();
    const L = this.chunkLength;
    const counterDepth = GAME_CONFIG.counterMaxZ - GAME_CONFIG.counterMinZ;
    const counterMidZ = (GAME_CONFIG.counterMaxZ + GAME_CONFIG.counterMinZ) * 0.5;

    // 1. Thick quartz countertop (top EXACTLY at Y = 0!)
    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(L, 0.28, counterDepth), this.matCounter);
    topSlab.position.set(L * 0.5, -0.14, counterMidZ);
    topSlab.receiveShadow = true;
    g.add(topSlab);

    // Bullnose front lip trim
    const lip = new THREE.Mesh(new THREE.BoxGeometry(L, 0.22, 0.14), this.matCounterLip);
    lip.position.set(L * 0.5, -0.15, GAME_CONFIG.counterMaxZ + 0.03);
    lip.receiveShadow = true;
    g.add(lip);

    // Subtle runner track guide line (faint warm groove giving instant depth & footing clarity)
    const guide = new THREE.Mesh(
      new THREE.PlaneGeometry(L, 1.35),
      new THREE.MeshBasicMaterial({ color: '#FFFDF7', transparent: true, opacity: 0.14 })
    );
    guide.rotation.x = -Math.PI * 0.5;
    guide.position.set(L * 0.5, 0.004, 0);
    g.add(guide);

    // 2. Under-counter base cabinets & brass handles
    const baseBody = new THREE.Mesh(new THREE.BoxGeometry(L, 2.95, counterDepth - 0.35), this.matCabinet);
    baseBody.position.set(L * 0.5, -1.75, counterMidZ - 0.16);
    g.add(baseBody);

    for (let i = 0; i < 4; i++) {
      const cx = i * (L / 4) + L / 8;
      const door = new THREE.Mesh(new THREE.BoxGeometry(L / 4 - 0.18, 2.25, 0.1), this.matCabinet);
      door.position.set(cx, -1.62, GAME_CONFIG.counterMaxZ - 0.22);
      g.add(door);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.1), this.matBrass);
      handle.position.set(cx + (i % 2 === 0 ? 1.15 : -1.15), -1.12, GAME_CONFIG.counterMaxZ - 0.12);
      g.add(handle);
    }

    // 3. Kitchen checker floor far below
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, 14), this.matFloor);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(L * 0.5, -3.2, 2.0);
    g.add(floor);

    // 4. Cream subway-tile backsplash wall (Z = -2.4)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(L, 4.8, 0.25), this.matBacksplash);
    wall.position.set(L * 0.5, 2.4, GAME_CONFIG.counterMinZ - 0.12);
    wall.receiveShadow = true;
    g.add(wall);

    // Lower backsplash quartz lip
    const curb = new THREE.Mesh(new THREE.BoxGeometry(L, 0.24, 0.14), this.matCounterLip);
    curb.position.set(L * 0.5, 0.12, GAME_CONFIG.counterMinZ + 0.04);
    g.add(curb);

    // Upper wall header paint
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(L, 4.5, 0.3),
      new THREE.MeshStandardMaterial({ color: '#F6EFE1', roughness: 0.85 })
    );
    header.position.set(L * 0.5, 6.9, GAME_CONFIG.counterMinZ - 0.12);
    g.add(header);

    // 5. Alternating Sunlit Windows vs Upper Cabinets & Copper Pot Racks!
    if (variant % 2 === 0) {
      this.addSunlitWindow(g, L * 0.5, 3.15);
      this.addUpperShelf(g, 2.2, 2.7);
      this.addUpperShelf(g, L - 2.2, 2.7);
    } else {
      this.addUpperCabinet(g, 6.2, 3.85);
      this.addUpperCabinet(g, 12.8, 3.85);
      this.addHangingPots(g, 9.5, 3.6);
    }

    // 6. Midground kitchen appliances & cozy props along Z ∈ [-2.05, -1.35]
    if (variant % 3 === 0) {
      this.addStovetopWithPot(g, 4.2);
      this.addBasilPot(g, 9.2);
      this.addFruitBowl(g, 13.0);
    } else if (variant % 3 === 1) {
      this.addRetroFridge(g, 2.0);
      this.addMicrowave(g, 7.8);
      this.addKettle(g, 11.4);
      this.addPlateStack(g, 14.0);
    } else {
      this.addBreadBox(g, 3.4);
      this.addCoffeeMachine(g, 8.6);
      this.addBasilPot(g, 11.8);
      this.addKettle(g, 14.2);
    }

    // 7. Subtle low foreground parallax edge accents (Z ≈ +1.95, below Y = 0.05 so NEVER blocking play lane!)
    if (variant % 2 === 0) {
      const salt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.24, 14), this.matCeramicWhite);
      salt.position.set(5.4, -0.02, GAME_CONFIG.counterMaxZ + 0.04);
      g.add(salt);
    }

    return g;
  }

  private addSunlitWindow(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.counterMinZ + 0.02;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.2), this.matSky);
    sky.position.set(x, y, z);
    g.add(sky);

    // Sun circle outside
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), new THREE.MeshBasicMaterial({ color: '#FFF7C8' }));
    sunDisc.position.set(x + 1.4, y + 0.65, z + 0.02);
    g.add(sunDisc);

    // Wooden frame & mullions
    const frameBars: Array<[number, number, number, number]> = [
      [0, 1.65, 5.9, 0.22],
      [0, -1.65, 6.1, 0.28],
      [-2.85, 0, 0.22, 3.4],
      [2.85, 0, 0.22, 3.4],
      [0, 0, 0.14, 3.2],
      [0, 0.1, 5.6, 0.14],
    ];
    for (const [ox, oy, w, h] of frameBars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), this.matWood);
      bar.position.set(x + ox, y + oy, z + 0.08);
      g.add(bar);
    }

    // Translucent diagonal warm sunbeam shaft streaming across counter
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 5.8), this.matBeam);
    shaft.position.set(x - 0.6, 1.85, -0.5);
    shaft.rotation.z = -0.35;
    shaft.rotation.x = 0.25;
    g.add(shaft);
  }

  private addUpperShelf(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.counterMinZ + 0.42;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.72), this.matWood);
    plank.position.set(x, y, z);
    g.add(plank);
    // Cute spice jars on shelf
    for (let i = -1; i <= 1; i++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.44, 14),
        i === 0 ? this.matRed : i === -1 ? this.matMint : this.matCeramicWhite
      );
      jar.position.set(x + i * 0.72, y + 0.29, z + 0.04);
      g.add(jar);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14), this.matBrass);
      lid.position.set(x + i * 0.72, y + 0.54, z + 0.04);
      g.add(lid);
    }
  }

  private addUpperCabinet(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.counterMinZ + 0.55;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 1.1), this.matCabinet);
    cab.position.set(x, y, z);
    g.add(cab);
    // Warm under-cabinet LED glow strip
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 0.06, 0.16),
      new THREE.MeshBasicMaterial({ color: '#FFF0C2' })
    );
    led.position.set(x, y - 1.12, z + 0.28);
    g.add(led);
    // Brass knobs
    for (const dx of [-0.35, 0.35]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), this.matBrass);
      knob.position.set(x + dx, y - 0.72, z + 0.58);
      g.add(knob);
    }
  }

  private addHangingPots(g: THREE.Group, x: number, y: number): void {
    const z = GAME_CONFIG.counterMinZ + 0.32;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 12), this.matBrass);
    rail.rotation.z = Math.PI * 0.5;
    rail.position.set(x, y, z);
    g.add(rail);
    [-1.1, 0, 1.1].forEach((dx, idx) => {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.38 + idx * 0.05, 0.36 + idx * 0.05, 0.14, 20), this.matCopper);
      pan.rotation.x = Math.PI * 0.5;
      pan.position.set(x + dx, y - 0.78 - (idx % 2) * 0.15, z + 0.04);
      g.add(pan);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.05), this.matBrass);
      handle.position.set(x + dx, y - 0.32, z + 0.04);
      g.add(handle);
    });
  }

  private addStovetopWithPot(g: THREE.Group, x: number): void {
    const z = -1.72;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 1.25), this.matSteel);
    base.position.set(x, 0.08, z);
    g.add(base);
    // Range hood overhead
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.65, 1.4, 4), this.matSteel);
    hood.rotation.y = Math.PI * 0.25;
    hood.position.set(x, 4.15, z - 0.05);
    g.add(hood);
    // Simmering red Dutch oven pot
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.58, 22), this.matRed);
    pot.position.set(x - 0.45, 0.45, z);
    pot.castShadow = true;
    g.add(pot);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.12, 22), this.matRed);
    lid.position.set(x - 0.45, 0.78, z);
    g.add(lid);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), this.matBrass);
    knob.position.set(x - 0.45, 0.88, z);
    g.add(knob);
    // Animated rising steam wisps!
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22 + i * 0.05, 10, 8), this.matSteam);
      puff.position.set(x - 0.45, 1.15 + i * 0.45, z);
      g.add(puff);
      this.steamPuffs.push({ mesh: puff, baseY: 1.05, phase: i * 1.4, speed: 0.9 + i * 0.15 });
    }
  }

  private addRetroFridge(g: THREE.Group, x: number): void {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 1.55), this.matMint);
    body.position.set(x, 1.9, -2.05);
    g.add(body);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.18), this.matSteel);
    handle.position.set(x + 0.95, 2.2, -1.20);
    g.add(handle);
  }

  private addMicrowave(g: THREE.Group, x: number): void {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.98), this.matCeramicWhite);
    body.position.set(x, 0.525, -1.82);
    body.castShadow = true;
    g.add(body);
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.72, 0.06),
      new THREE.MeshStandardMaterial({ color: '#27313D', roughness: 0.15, metalness: 0.4 })
    );
    win.position.set(x - 0.2, 0.54, -1.31);
    g.add(win);
  }

  private addKettle(g: THREE.Group, x: number): void {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 14), this.matCopper);
    body.scale.set(1, 0.85, 1);
    body.position.set(x, 0.36, -1.68);
    g.add(body);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.45, 10), this.matCopper);
    spout.rotation.z = -0.75;
    spout.position.set(x + 0.42, 0.52, -1.68);
    g.add(spout);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 16, Math.PI), this.matBrass);
    handle.position.set(x, 0.58, -1.68);
    g.add(handle);
  }

  private addBreadBox(g: THREE.Group, x: number): void {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.92, 0.96), this.matWood);
    box.position.set(x, 0.46, -1.82);
    g.add(box);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.85, 16, 1, false, 0, Math.PI), this.matWood);
    top.rotation.z = Math.PI * 0.5;
    top.rotation.y = Math.PI * 0.5;
    top.position.set(x, 0.92, -1.82);
    g.add(top);
  }

  private addCoffeeMachine(g: THREE.Group, x: number): void {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.45, 0.96), this.matRed);
    base.position.set(x, 0.725, -1.82);
    g.add(base);
    const carafe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.52, 16),
      new THREE.MeshStandardMaterial({ color: '#332218', roughness: 0.15, metalness: 0.2 })
    );
    carafe.position.set(x, 0.32, -1.32);
    g.add(carafe);
  }

  private addBasilPot(g: THREE.Group, x: number): void {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.56, 16), this.matTerracotta);
    pot.position.set(x, 0.28, -1.65);
    g.add(pot);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), this.matLeaf);
      leaf.scale.set(1.1, 0.7, 0.9);
      leaf.position.set(x + Math.cos(a) * 0.22, 0.68 + (i % 2) * 0.16, -1.65 + Math.sin(a) * 0.22);
      g.add(leaf);
    }
  }

  private addFruitBowl(g: THREE.Group, x: number): void {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.32, 0.32, 20), this.matCeramicWhite);
    bowl.position.set(x, 0.16, -1.68);
    g.add(bowl);
    const colors = ['#E83B2E', '#F7B71E', '#62AE46'];
    colors.forEach((col, idx) => {
      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.20, 14, 12),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.38 })
      );
      fruit.position.set(x + (idx - 1) * 0.26, 0.38, -1.68 + (idx % 2) * 0.14);
      g.add(fruit);
    });
  }

  private addPlateStack(g: THREE.Group, x: number): void {
    for (let i = 0; i < 4; i++) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.08, 22), this.matCeramicWhite);
      plate.position.set(x, 0.04 + i * 0.09, -1.68);
      g.add(plate);
    }
  }

  public update(playerX: number, time: number): void {
    // Recycle chunks seamlessly behind the player
    for (const chunk of this.chunks) {
      while (chunk.position.x + this.chunkLength < playerX - 18) {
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

    // Track directional key shadow camera with player
    this.sunLight.position.set(playerX + 12, 16, 11);
    this.sunLight.target.position.set(playerX + 3, 0, 0);

    // Animate simmering pot steam wisps
    for (const s of this.steamPuffs) {
      const t = (time * s.speed + s.phase) % 2.4;
      const frac = t / 2.4;
      s.mesh.position.y = s.baseY + frac * 1.9;
      s.mesh.scale.setScalar(0.65 + frac * 1.35);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.34;
    }

    // Drift warm sunlit dust motes around playerX
    const pos = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, playerX + this.dustBaseX[i] + Math.sin(time * 0.5 + i) * 0.45);
      pos.setY(i, 0.7 + ((i * 0.37 + time * 0.14) % 4.0));
    }
    pos.needsUpdate = true;
  }
}
