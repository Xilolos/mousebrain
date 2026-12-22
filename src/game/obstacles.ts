import * as THREE from 'three';
import { SeededRng } from './config';
import type { KitchenTextures } from './textures';

export type ObstacleKind =
  | 'mousetrap'
  | 'toaster'
  | 'milk_puddle'
  | 'utensil_rack'
  | 'pickle_jars'
  | 'cereal_box'
  | 'cheese_cloche'
  | 'cookbook_platform'
  | 'rolling_pin'
  | 'catapult_board'
  | 'gas_flame'
  | 'steam_updraft'
  | 'soap_bubble'
  | 'cat_tomato';

export type CollectibleKind =
  | 'cheese'
  | 'golden_cheese'
  | 'toy_fish'
  | 'cheese_magnet'
  | 'espresso_shot';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  mesh: THREE.Group;
  x: number;
  y: number;
  yMin: number;
  yMax: number;
  halfW: number;
  vx?: number;
  vy?: number;
  destructible: boolean;
  nonLethal: boolean;
  isPlatform: boolean;
  isBounce?: 'catapult' | 'bubble' | 'updraft';
  hit: boolean;
  destroyed: boolean;
  targetRing?: THREE.Mesh;
  extraAnim?: (time: number, dt: number, ent: ObstacleEntity) => void;
}

export interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  mesh: THREE.Group;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  collected: boolean;
  phase: number;
}

/**
 * Authored high-contrast 3D foreground obstacles (strictly on Z = 0),
 * rhythmic set-pieces, manageable spacing, zone hazards, and power-ups.
 */
export class ObstacleSpawner {
  public readonly group = new THREE.Group();
  public obstacles: ObstacleEntity[] = [];
  public collectibles: CollectibleEntity[] = [];

  private nextId = 1;
  private nextSpawnX = 18;
  private readonly rng = new SeededRng(4207);

  private readonly matWood: THREE.MeshStandardMaterial;
  private readonly matBrass: THREE.MeshStandardMaterial;
  private readonly matSteel: THREE.MeshStandardMaterial;
  private readonly matCopper: THREE.MeshStandardMaterial;
  private readonly matMilk: THREE.MeshStandardMaterial;
  private readonly matPickleGlass: THREE.MeshStandardMaterial;
  private readonly matPickle: THREE.MeshStandardMaterial;
  private readonly matClocheGlass: THREE.MeshStandardMaterial;
  private readonly matCheese: THREE.MeshStandardMaterial;
  private readonly matGoldenCheese: THREE.MeshStandardMaterial;
  private readonly matCereal: THREE.MeshStandardMaterial;
  private readonly matFish: THREE.MeshStandardMaterial;
  private readonly matTargetRing: THREE.MeshBasicMaterial;
  private readonly matRedBook: THREE.MeshStandardMaterial;
  private readonly matBlueBook: THREE.MeshStandardMaterial;
  private readonly matPages: THREE.MeshStandardMaterial;
  private readonly matToast: THREE.MeshStandardMaterial;
  private readonly matFlame: THREE.MeshBasicMaterial;
  private readonly matBubble: THREE.MeshStandardMaterial;
  private readonly matTomato: THREE.MeshStandardMaterial;
  private readonly matMagnetRed: THREE.MeshStandardMaterial;
  private readonly matEspressoCup: THREE.MeshStandardMaterial;
  private readonly matSteamCol: THREE.MeshBasicMaterial;
  private readonly matShadow: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    scene.add(this.group);

    // Rich, saturated foreground materials (clearly separated from muted background!)
    this.matWood = new THREE.MeshStandardMaterial({ map: textures.woodGrain, color: '#E8A860', roughness: 0.55 });
    this.matBrass = new THREE.MeshStandardMaterial({ color: '#E9B945', roughness: 0.25, metalness: 0.72 });
    this.matSteel = new THREE.MeshStandardMaterial({ color: '#E4EAF2', roughness: 0.20, metalness: 0.78 });
    this.matCopper = new THREE.MeshStandardMaterial({ color: '#DC723F', roughness: 0.24, metalness: 0.72 });
    this.matMilk = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.14 });
    this.matPickleGlass = new THREE.MeshStandardMaterial({
      color: '#46C240',
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.84,
    });
    this.matPickle = new THREE.MeshStandardMaterial({ color: '#245F16', roughness: 0.56 });
    this.matClocheGlass = new THREE.MeshStandardMaterial({
      color: '#CEF4FF',
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.50,
    });
    this.matCheese = new THREE.MeshStandardMaterial({
      map: textures.cheeseTex,
      roughness: 0.38,
      emissive: '#CC8400',
      emissiveIntensity: 0.22,
    });
    this.matGoldenCheese = new THREE.MeshStandardMaterial({
      color: '#FFDC38',
      roughness: 0.18,
      metalness: 0.62,
      emissive: '#FFA800',
      emissiveIntensity: 0.55,
    });
    this.matCereal = new THREE.MeshStandardMaterial({ map: textures.cerealBox, roughness: 0.52 });
    this.matFish = new THREE.MeshStandardMaterial({
      color: '#2CD2FF',
      roughness: 0.24,
      emissive: '#0B9CE0',
      emissiveIntensity: 0.38,
    });
    this.matTargetRing = new THREE.MeshBasicMaterial({
      color: '#FF3BA7',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    this.matRedBook = new THREE.MeshStandardMaterial({ color: '#D6382E', roughness: 0.54 });
    this.matBlueBook = new THREE.MeshStandardMaterial({ color: '#2171BD', roughness: 0.54 });
    this.matPages = new THREE.MeshStandardMaterial({ color: '#FAF3E0', roughness: 0.78 });
    this.matToast = new THREE.MeshStandardMaterial({ color: '#D18636', roughness: 0.72 });
    this.matFlame = new THREE.MeshBasicMaterial({ color: '#3AD4FF', transparent: true, opacity: 0.88 });
    this.matBubble = new THREE.MeshStandardMaterial({
      color: '#B8F0FF',
      roughness: 0.05,
      metalness: 0.25,
      transparent: true,
      opacity: 0.62,
      emissive: '#8CE8FF',
      emissiveIntensity: 0.28,
    });
    this.matTomato = new THREE.MeshStandardMaterial({ color: '#E83025', roughness: 0.28 });
    this.matMagnetRed = new THREE.MeshStandardMaterial({
      color: '#F2333D',
      roughness: 0.30,
      metalness: 0.25,
      emissive: '#C41824',
      emissiveIntensity: 0.28,
    });
    this.matEspressoCup = new THREE.MeshStandardMaterial({
      color: '#FFFDF8',
      roughness: 0.22,
      emissive: '#80E8FF',
      emissiveIntensity: 0.22,
    });
    this.matSteamCol = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.matShadow = new THREE.MeshBasicMaterial({
      map: textures.shadowBlob,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
  }

  public reset(): void {
    for (const o of this.obstacles) this.group.remove(o.mesh);
    for (const c of this.collectibles) this.group.remove(c.mesh);
    this.obstacles = [];
    this.collectibles = [];
    this.nextSpawnX = 29.0;
    this.rng.reset(4207);

    // Friendly, generously spaced opening runway!
    this.spawnCheeseArc(8.0, 0.78, 3, 1.8, 0.18);
    this.spawnObstacle('cereal_box', 18.0);
    this.spawnCheeseArc(23.5, 0.80, 3, 1.65, 0.35);
  }

  public spawnForced(kind: ObstacleKind, x: number): ObstacleEntity {
    return this.spawnObstacle(kind, x);
  }

  /** Cat telegraphed tomato lob: slow high arc landing cleanly ahead of the mouse! */
  public spawnCatTomato(catX: number, targetX: number): void {
    const ent = this.spawnObstacle('cat_tomato', catX + 0.9);
    ent.y = 1.95;
    ent.mesh.position.set(ent.x, ent.y, 0);
    const flightTime = 1.35;
    ent.vx = (targetX - ent.x) / flightTime;
    ent.vy = 8.4;
  }

  public ensureAhead(playerX: number, speed: number, zoneIndex: number): void {
    while (this.nextSpawnX < playerX + 52) {
      // Guaranteed manageable reaction window: 1.28s–1.65s between patterns!
      const minGap = Math.max(10.5, speed * 1.28);
      const maxGap = Math.max(14.5, speed * 1.65);
      const beatGap = Math.max(7.2, speed * 0.88);
      const roll = this.rng.next();

      if (roll < 0.24) {
        // Choreographed 2-beat set-piece: Toaster jump -> destructible pickle jars!
        this.spawnObstacle('toaster', this.nextSpawnX);
        this.spawnCheeseArc(this.nextSpawnX, 2.05, 3, 1.5, 0.45);
        this.spawnObstacle('pickle_jars', this.nextSpawnX + beatGap + 1.2);
        this.nextSpawnX += beatGap + 1.2 + this.rng.range(minGap, maxGap);
      } else if (roll < 0.40) {
        // Catapult cutting-board launch -> high sky bonus cheese trail!
        this.spawnObstacle('catapult_board', this.nextSpawnX);
        this.spawnCheeseArc(this.nextSpawnX + 4.8, 3.6, 4, 1.65, 0.55);
        this.nextSpawnX += 9.5 + this.rng.range(minGap * 0.85, maxGap * 0.95);
      } else if (roll < 0.55) {
        // Zone signature hazard!
        if (zoneIndex === 1) {
          this.spawnObstacle('gas_flame', this.nextSpawnX);
          this.spawnObstacle('steam_updraft', this.nextSpawnX + beatGap + 1.0);
          this.spawnCheeseArc(this.nextSpawnX + beatGap + 4.2, 3.2, 3, 1.5, 0.4);
          this.nextSpawnX += beatGap + 4.2 + minGap;
        } else if (zoneIndex === 2) {
          this.spawnObstacle('soap_bubble', this.nextSpawnX);
          this.spawnCheeseArc(this.nextSpawnX + 3.8, 3.0, 4, 1.5, 0.55);
          this.nextSpawnX += 4.5 + minGap;
        } else {
          this.spawnObstacle('rolling_pin', this.nextSpawnX + 4.0);
          this.nextSpawnX += minGap + 1.5;
        }
      } else if (roll < 0.68) {
        this.spawnObstacle('utensil_rack', this.nextSpawnX);
        this.spawnCheeseArc(this.nextSpawnX, 0.42, 3, 1.45, 0);
        this.nextSpawnX += this.rng.range(minGap, maxGap);
      } else if (roll < 0.80) {
        this.spawnObstacle('milk_puddle', this.nextSpawnX);
        this.spawnObstacle('cheese_cloche', this.nextSpawnX + beatGap + 0.8);
        this.nextSpawnX += beatGap + 0.8 + minGap;
      } else if (roll < 0.91) {
        this.spawnObstacle('cookbook_platform', this.nextSpawnX);
        this.spawnCheeseArc(this.nextSpawnX, 2.05, 4, 1.4, 0.2);
        this.nextSpawnX += this.rng.range(minGap, maxGap) + 2.0;
      } else {
        this.spawnObstacle('mousetrap', this.nextSpawnX);
        this.spawnCheeseArc(this.nextSpawnX, 1.85, 3, 1.45, 0.42);
        this.nextSpawnX += this.rng.range(minGap, maxGap);
      }

      // Bonus rare drops ("fih" decoy fish, Cheddar Magnet, Espresso Shot) spaced fairly
      const bonusRoll = this.rng.next();
      if (bonusRoll < 0.14) {
        this.spawnCollectible('toy_fish', this.nextSpawnX - 4.8, 1.25);
      } else if (bonusRoll < 0.24) {
        this.spawnCollectible('cheese_magnet', this.nextSpawnX - 4.8, 1.35);
      } else if (bonusRoll < 0.31) {
        this.spawnCollectible('espresso_shot', this.nextSpawnX - 4.8, 1.35);
      }
    }
  }

  public spawnCollectible(kind: CollectibleKind, x: number, y: number): CollectibleEntity {
    const g = new THREE.Group();
    if (kind === 'cheese') {
      const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 3), this.matCheese);
      wedge.rotation.z = Math.PI * 0.5;
      wedge.scale.set(0.85, 1, 1.15);
      wedge.castShadow = true;
      g.add(wedge);
    } else if (kind === 'golden_cheese') {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 18), this.matGoldenCheese);
      wheel.rotation.x = Math.PI * 0.5;
      g.add(wheel);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.045, 8, 24), new THREE.MeshBasicMaterial({ color: '#FFE066' }));
      g.add(halo);
    } else if (kind === 'toy_fish') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), this.matFish);
      body.scale.set(1.45, 0.78, 0.48);
      g.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.36, 4), this.matFish);
      tail.rotation.z = Math.PI * 0.5;
      tail.position.x = -0.52;
      g.add(tail);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: '#11151B' }));
      eye.position.set(0.28, 0.08, 0.14);
      g.add(eye);
      const eye2 = eye.clone();
      eye2.position.z = -0.14;
      g.add(eye2);
    } else if (kind === 'cheese_magnet') {
      // Classic U-shaped Cheddar Magnet!
      const u = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.10, 10, 20, Math.PI), this.matMagnetRed);
      u.rotation.z = Math.PI;
      g.add(u);
      const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 0.20), this.matSteel);
      tipL.position.set(-0.32, 0.08, 0);
      const tipR = tipL.clone();
      tipR.position.x = 0.32;
      g.add(tipL, tipR);
    } else {
      // Steaming Espresso Shot cup!
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.20, 0.44, 16), this.matEspressoCup);
      g.add(cup);
      const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), new THREE.MeshBasicMaterial({ color: '#3E2212' }));
      coffee.rotation.x = -Math.PI * 0.5;
      coffee.position.y = 0.225;
      g.add(coffee);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 8, 12, Math.PI), this.matEspressoCup);
      handle.rotation.z = -Math.PI * 0.5;
      handle.position.set(0.24, 0, 0);
      g.add(handle);
    }

    g.position.set(x, y, 0);
    this.group.add(g);
    const ent: CollectibleEntity = {
      id: this.nextId++,
      kind,
      mesh: g,
      x,
      y,
      baseY: y,
      radius: kind === 'cheese' ? 0.58 : 0.78,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    };
    this.collectibles.push(ent);
    return ent;
  }

  private spawnCheeseArc(centerX: number, baseY: number, count: number, spacing: number, archH: number): void {
    const startX = centerX - ((count - 1) * spacing) * 0.5;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const y = baseY + Math.sin(t * Math.PI) * archH;
      this.spawnCollectible('cheese', startX + i * spacing, y);
    }
  }

  private addTargetReticle(g: THREE.Group, y: number, radius = 0.50): THREE.Mesh {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.034, 8, 24), this.matTargetRing);
    ring.position.set(0, y, 0.62);
    g.add(ring);
    return ring;
  }

  private addContactShadow(g: THREE.Group, w = 1.25, d = 0.9): void {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.matShadow);
    sh.rotation.x = -Math.PI * 0.5;
    sh.position.y = 0.016;
    g.add(sh);
  }

  private spawnObstacle(kind: ObstacleKind, x: number): ObstacleEntity {
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    let yMin = 0;
    let yMax = 0.8;
    let halfW = 0.5;
    let destructible = false;
    let nonLethal = false;
    let isPlatform = false;
    let isBounce: ObstacleEntity['isBounce'];
    let targetRing: THREE.Mesh | undefined;
    let extraAnim: ObstacleEntity['extraAnim'];

    switch (kind) {
      case 'mousetrap': {
        this.addContactShadow(g, 1.4, 1.0);
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.92), this.matWood);
        board.position.y = 0.07;
        board.castShadow = true;
        g.add(board);
        const bail = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 8, 16, Math.PI), this.matBrass);
        bail.position.set(0.05, 0.16, 0);
        bail.rotation.z = 0.35;
        g.add(bail);
        const bait = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 3), this.matCheese);
        bait.position.set(-0.22, 0.20, 0);
        g.add(bait);
        yMax = 0.56;
        halfW = 0.50;
        break;
      }
      case 'toaster': {
        this.addContactShadow(g, 1.3, 0.95);
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.82, 0.78), this.matSteel);
        body.position.y = 0.41;
        body.castShadow = true;
        g.add(body);
        const toast = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.12), this.matToast);
        toast.position.set(0, 0.86, 0.15);
        g.add(toast);
        const toast2 = toast.clone();
        toast2.position.z = -0.15;
        g.add(toast2);
        extraAnim = (t) => {
          const h = 0.86 + Math.max(0, Math.sin(t * 2.5 + x)) * 0.16;
          toast.position.y = h;
          toast2.position.y = h;
        };
        yMax = 0.92;
        halfW = 0.48;
        break;
      }
      case 'milk_puddle': {
        const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.88, 0.032, 18), this.matMilk);
        puddle.scale.set(1.25, 1, 0.78);
        puddle.position.y = 0.017;
        g.add(puddle);
        yMax = 0.12;
        halfW = 0.78;
        nonLethal = true;
        break;
      }
      case 'utensil_rack': {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 10), this.matBrass);
        bar.position.set(0, 1.88, 0);
        bar.rotation.z = Math.PI * 0.5;
        g.add(bar);
        [-0.45, 0, 0.45].forEach((dx, i) => {
          const stem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.80, 0.05), this.matCopper);
          stem.position.set(dx, 1.48, 0);
          g.add(stem);
          const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), i === 1 ? this.matSteel : this.matCopper);
          bowl.scale.set(1, 1.15, 0.4);
          bowl.position.set(dx, 1.12, 0);
          g.add(bowl);
        });
        yMin = 1.00;
        yMax = 2.6;
        halfW = 0.62;
        break;
      }
      case 'pickle_jars': {
        this.addContactShadow(g, 1.15, 1.15);
        const jar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.05, 18), this.matPickleGlass);
        jar1.position.y = 0.525;
        jar1.castShadow = true;
        g.add(jar1);
        const lid1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.14, 18), this.matBrass);
        lid1.position.y = 1.08;
        g.add(lid1);
        const jar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.92, 16), this.matPickleGlass);
        jar2.position.y = 1.60;
        jar2.castShadow = true;
        g.add(jar2);
        const lid2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.12, 16), this.matBrass);
        lid2.position.y = 2.10;
        g.add(lid2);
        for (let i = 0; i < 4; i++) {
          const p = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.35, 4, 8), this.matPickle);
          p.position.set(i % 2 === 0 ? -0.14 : 0.14, 0.48 + (i >= 2 ? 1.08 : 0), i % 2 === 0 ? 0.12 : -0.10);
          p.rotation.z = i % 2 === 0 ? 0.28 : -0.22;
          g.add(p);
        }
        targetRing = this.addTargetReticle(g, 1.25, 0.52);
        yMax = 2.2;
        halfW = 0.48;
        destructible = true;
        break;
      }
      case 'cereal_box': {
        this.addContactShadow(g, 1.2, 0.9);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.15, 0.62), this.matCereal);
        box.position.y = 1.075;
        box.castShadow = true;
        g.add(box);
        targetRing = this.addTargetReticle(g, 1.18, 0.50);
        yMax = 2.18;
        halfW = 0.48;
        destructible = true;
        break;
      }
      case 'cheese_cloche': {
        this.addContactShadow(g, 1.6, 1.4);
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 0.12, 22), this.matSteel);
        plate.position.y = 0.06;
        g.add(plate);
        const prize = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.36, 16), this.matGoldenCheese);
        prize.position.y = 0.32;
        g.add(prize);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.68, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
          this.matClocheGlass
        );
        dome.position.y = 0.12;
        g.add(dome);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), this.matSteel);
        knob.position.y = 0.86;
        g.add(knob);
        targetRing = this.addTargetReticle(g, 0.68, 0.46);
        yMax = 1.15;
        halfW = 0.64;
        destructible = true;
        break;
      }
      case 'cookbook_platform': {
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.52, 1.32), this.matRedBook);
        b1.position.y = 0.26;
        b1.receiveShadow = true;
        b1.castShadow = true;
        g.add(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.52, 1.24), this.matBlueBook);
        b2.position.y = 0.78;
        b2.receiveShadow = true;
        b2.castShadow = true;
        g.add(b2);
        const pages = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.40, 1.26), this.matPages);
        pages.position.set(0.06, 0.78, 0);
        g.add(pages);
        yMax = 1.05;
        halfW = 1.95;
        isPlatform = true;
        break;
      }
      case 'rolling_pin': {
        this.addContactShadow(g, 1.2, 1.25);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.18, 16), this.matWood);
        barrel.rotation.x = Math.PI * 0.5;
        barrel.position.y = 0.34;
        barrel.castShadow = true;
        g.add(barrel);
        const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.65, 10), this.matRedBook);
        h1.rotation.x = Math.PI * 0.5;
        h1.position.y = 0.34;
        g.add(h1);
        targetRing = this.addTargetReticle(g, 0.45, 0.42);
        extraAnim = (_t, dt, ent) => {
          ent.x -= 2.4 * dt;
          ent.mesh.position.x = ent.x;
          barrel.rotation.y += 5.5 * dt;
        };
        yMax = 0.68;
        halfW = 0.40;
        destructible = true;
        break;
      }
      case 'catapult_board': {
        this.addContactShadow(g, 1.8, 1.1);
        const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.26, 12), this.matBrass);
        pivot.rotation.x = Math.PI * 0.5;
        pivot.position.y = 0.14;
        g.add(pivot);
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 1.05), this.matWood);
        board.position.set(0, 0.34, 0);
        board.rotation.z = 0.22;
        g.add(board);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 4), this.matGoldenCheese);
        arrow.position.set(0.15, 0.85, 0);
        g.add(arrow);
        extraAnim = (t) => {
          arrow.position.y = 0.85 + Math.sin(t * 7) * 0.12;
        };
        yMax = 0.62;
        halfW = 0.85;
        isBounce = 'catapult';
        nonLethal = true;
        break;
      }
      case 'gas_flame': {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.60, 0.10, 16), this.matSteel);
        ring.position.y = 0.05;
        g.add(ring);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.45, 12), this.matFlame);
        flame.position.y = 0.78;
        g.add(flame);
        extraAnim = (t, _dt, ent) => {
          const active = Math.sin(t * 2.2 + x * 0.4) > -0.15;
          flame.visible = active;
          flame.scale.set(1 + Math.sin(t * 18) * 0.08, 0.95 + Math.cos(t * 16) * 0.1, 1);
          ent.yMax = active ? 1.38 : 0.08;
        };
        yMax = 1.38;
        halfW = 0.44;
        break;
      }
      case 'steam_updraft': {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.45, 3.2, 12, 1, true), this.matSteamCol);
        col.position.y = 1.6;
        g.add(col);
        yMax = 2.8;
        halfW = 0.65;
        isBounce = 'updraft';
        nonLethal = true;
        break;
      }
      case 'soap_bubble': {
        const bub = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), this.matBubble);
        bub.position.y = 0.68;
        g.add(bub);
        extraAnim = (t) => {
          bub.position.y = 0.68 + Math.sin(t * 4.5 + x) * 0.14;
          bub.scale.setScalar(1 + Math.sin(t * 6.5) * 0.05);
        };
        yMax = 1.25;
        halfW = 0.62;
        isBounce = 'bubble';
        nonLethal = true;
        break;
      }
      case 'cat_tomato': {
        const tom = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), this.matTomato);
        g.add(tom);
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 5), this.matPickle);
        leaf.position.y = 0.32;
        g.add(leaf);
        targetRing = this.addTargetReticle(g, 0.0, 0.36);
        extraAnim = (_t, dt, ent) => {
          ent.vy = (ent.vy ?? 0) - 14.5 * dt;
          ent.x += (ent.vx ?? 0) * dt;
          ent.y += ent.vy * dt;
          ent.mesh.position.set(ent.x, ent.y, 0);
          ent.mesh.rotation.z -= 7 * dt;
          ent.yMin = ent.y - 0.32;
          ent.yMax = ent.y + 0.32;
          if (ent.y < -0.5) ent.destroyed = true;
        };
        yMax = 0.34;
        halfW = 0.34;
        destructible = true;
        break;
      }
    }

    this.group.add(g);
    const ent: ObstacleEntity = {
      id: this.nextId++,
      kind,
      mesh: g,
      x,
      y: 0,
      yMin,
      yMax,
      halfW,
      destructible,
      nonLethal,
      isPlatform,
      isBounce,
      hit: false,
      destroyed: false,
      targetRing,
      extraAnim,
    };
    this.obstacles.push(ent);
    return ent;
  }

  public removeObstacle(ent: ObstacleEntity): void {
    ent.destroyed = true;
    this.group.remove(ent.mesh);
  }

  public update(playerX: number, time: number, dt: number): void {
    for (const o of this.obstacles) {
      if (o.destroyed) continue;
      if (o.targetRing) {
        const s = 1.0 + Math.sin(time * 7.5 + o.id) * 0.12;
        o.targetRing.scale.setScalar(s);
      }
      if (o.extraAnim) o.extraAnim(time, dt, o);
    }

    for (const c of this.collectibles) {
      if (c.collected) continue;
      c.mesh.rotation.y = time * 2.8 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(time * 4.0 + c.phase) * 0.12;
      c.y = c.mesh.position.y;
    }

    const cutoff = playerX - 18;
    this.obstacles = this.obstacles.filter((o) => {
      if (o.destroyed || o.x + o.halfW < cutoff) {
        this.group.remove(o.mesh);
        return false;
      }
      return true;
    });
    this.collectibles = this.collectibles.filter((c) => {
      if (c.collected || c.x < cutoff) {
        if (!c.collected) this.group.remove(c.mesh);
        return false;
      }
      return true;
    });
  }
}
