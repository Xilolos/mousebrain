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
  | 'cookbook_platform';

export type CollectibleKind = 'cheese' | 'golden_cheese' | 'toy_fish';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  mesh: THREE.Group;
  x: number;
  yMin: number;
  yMax: number;
  halfW: number;
  destructible: boolean;
  nonLethal: boolean;
  isPlatform: boolean;
  hit: boolean;
  destroyed: boolean;
  targetRing?: THREE.Mesh;
  extraAnim?: (time: number) => void;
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
 * Authored 3D kitchen obstacles, platforms, and collectibles with fair pattern spawning.
 */
export class ObstacleSpawner {
  public readonly group = new THREE.Group();
  public obstacles: ObstacleEntity[] = [];
  public collectibles: CollectibleEntity[] = [];

  private nextId = 1;
  private nextSpawnX = 14;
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

  constructor(scene: THREE.Scene, textures: KitchenTextures) {
    scene.add(this.group);

    this.matWood = new THREE.MeshStandardMaterial({ map: textures.woodGrain, roughness: 0.65 });
    this.matBrass = new THREE.MeshStandardMaterial({ color: '#E5B447', roughness: 0.36, metalness: 0.36 });
    this.matSteel = new THREE.MeshStandardMaterial({ color: '#DCE3EC', roughness: 0.30, metalness: 0.30 });
    this.matCopper = new THREE.MeshStandardMaterial({ color: '#D87E52', roughness: 0.36, metalness: 0.36 });
    this.matMilk = new THREE.MeshStandardMaterial({ color: '#F9FBFF', roughness: 0.12, metalness: 0.04 });
    this.matPickleGlass = new THREE.MeshStandardMaterial({
      color: '#9BE08E',
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: 0.62,
    });
    this.matPickle = new THREE.MeshStandardMaterial({ color: '#3E7A2A', roughness: 0.55 });
    this.matClocheGlass = new THREE.MeshStandardMaterial({
      color: '#DFF4FF',
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
    });
    this.matCheese = new THREE.MeshStandardMaterial({
      map: textures.cheeseTex,
      roughness: 0.48,
      emissive: '#B87800',
      emissiveIntensity: 0.16,
    });
    this.matGoldenCheese = new THREE.MeshStandardMaterial({
      color: '#FFD438',
      roughness: 0.22,
      metalness: 0.42,
      emissive: '#FFAE00',
      emissiveIntensity: 0.45,
    });
    this.matCereal = new THREE.MeshStandardMaterial({ map: textures.cerealBox, roughness: 0.62 });
    this.matFish = new THREE.MeshStandardMaterial({
      color: '#3AC2F2',
      roughness: 0.26,
      metalness: 0.2,
      emissive: '#1D8AC8',
      emissiveIntensity: 0.28,
    });
    this.matTargetRing = new THREE.MeshBasicMaterial({
      color: '#FF3BA7',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.68,
    });
    this.matRedBook = new THREE.MeshStandardMaterial({ color: '#C93D34', roughness: 0.62 });
    this.matBlueBook = new THREE.MeshStandardMaterial({ color: '#2E6CA4', roughness: 0.62 });
    this.matPages = new THREE.MeshStandardMaterial({ color: '#F5EEDB', roughness: 0.82 });
    this.matToast = new THREE.MeshStandardMaterial({ color: '#C8853E', roughness: 0.78 });
  }

  public reset(): void {
    for (const o of this.obstacles) this.group.remove(o.mesh);
    for (const c of this.collectibles) this.group.remove(c.mesh);
    this.obstacles = [];
    this.collectibles = [];
    this.nextSpawnX = 12.5;
    this.rng.reset(4207);

    // Friendly opening cheese trail + an easy destructible box right in sight so player immediately understands the loop!
    this.spawnCheeseArc(6.5, 0.72, 3, 1.35, 0.15);
    this.spawnObstacle('cereal_box', 14.5);
    this.spawnCheeseArc(18.0, 0.72, 3, 1.3, 0.35);
    this.nextSpawnX = 23.5;
  }

  public spawnForced(kind: ObstacleKind, x: number): ObstacleEntity {
    return this.spawnObstacle(kind, x);
  }

  public ensureAhead(playerX: number, speed: number): void {
    while (this.nextSpawnX < playerX + 44) {
      const gap = this.rng.range(6.8, 9.6) + (speed - 10) * 0.26;
      this.spawnPattern(this.nextSpawnX);
      this.nextSpawnX += gap;
    }
  }

  private spawnPattern(x: number): void {
    const roll = this.rng.next();
    if (roll < 0.18) {
      // Jump-over mousetrap with cheese arc!
      this.spawnObstacle('mousetrap', x);
      this.spawnCheeseArc(x, 1.65, 3, 1.3, 0.45);
    } else if (roll < 0.34) {
      // Retro chrome toaster jump
      this.spawnObstacle('toaster', x);
      this.spawnCheeseArc(x, 1.95, 3, 1.35, 0.5);
    } else if (roll < 0.50) {
      // Brain-Laser destructible pickle jar stack!
      this.spawnObstacle('pickle_jars', x);
      this.spawnCheeseArc(x + 2.4, 0.75, 2, 1.25, 0.1);
    } else if (roll < 0.65) {
      // Brain-Laser destructible Crunch Cereal Box
      this.spawnObstacle('cereal_box', x);
    } else if (roll < 0.76) {
      // Slide-under overhead utensil rack!
      this.spawnObstacle('utensil_rack', x);
      this.spawnCheeseArc(x, 0.42, 3, 1.25, 0);
    } else if (roll < 0.85) {
      // Milk puddle non-lethal graze + cheese cloche jackpot!
      this.spawnObstacle('milk_puddle', x - 1.5);
      this.spawnObstacle('cheese_cloche', x + 3.2);
    } else if (roll < 0.94) {
      // Elevated cookbook platform + cheese bridge!
      this.spawnObstacle('cookbook_platform', x);
      this.spawnCheeseArc(x, 1.95, 4, 1.2, 0.2);
    } else {
      // Rare "fih" decoy fish reward above toaster!
      this.spawnObstacle('toaster', x);
      this.spawnCollectible('toy_fish', x + 0.1, 2.35);
    }

    // Occasional extra bonus "fih" decoy
    if (this.rng.next() < 0.10) {
      this.spawnCollectible('toy_fish', x + 3.8, 1.15);
    }
  }

  public spawnCollectible(kind: CollectibleKind, x: number, y: number): CollectibleEntity {
    const g = new THREE.Group();
    if (kind === 'cheese') {
      const wedge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.28, 3),
        this.matCheese
      );
      wedge.rotation.z = Math.PI * 0.5;
      wedge.scale.set(0.85, 1, 1.15);
      wedge.castShadow = true;
      g.add(wedge);
    } else if (kind === 'golden_cheese') {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.28, 18),
        this.matGoldenCheese
      );
      wheel.rotation.x = Math.PI * 0.5;
      g.add(wheel);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), this.matTargetRing);
      (halo.material as THREE.MeshBasicMaterial) = new THREE.MeshBasicMaterial({ color: '#FFE066' });
      g.add(halo);
    } else {
      // Cute 3D "fih" decoy toy fish!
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
      radius: kind === 'cheese' ? 0.56 : 0.72,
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

  private addTargetReticle(g: THREE.Group, y: number, radius = 0.52): THREE.Mesh {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.034, 8, 24), this.matTargetRing);
    ring.position.set(0, y, 0.62);
    g.add(ring);
    return ring;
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
    let targetRing: THREE.Mesh | undefined;
    let extraAnim: ((t: number) => void) | undefined;

    switch (kind) {
      case 'mousetrap': {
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
        yMax = 0.58;
        halfW = 0.52;
        break;
      }
      case 'toaster': {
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
        extraAnim = (t: number) => {
          const h = 0.86 + Math.max(0, Math.sin(t * 2.5 + x)) * 0.18;
          toast.position.y = h;
          toast2.position.y = h;
        };
        yMax = 0.94;
        halfW = 0.50;
        break;
      }
      case 'milk_puddle': {
        const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.88, 0.03, 18), this.matMilk);
        puddle.scale.set(1.25, 1, 0.78);
        puddle.position.y = 0.016;
        g.add(puddle);
        yMax = 0.12;
        halfW = 0.82;
        nonLethal = true;
        break;
      }
      case 'utensil_rack': {
        // Overhead hanging copper bar & utensils leaving clean 0.98m slide gap underneath!
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 10), this.matBrass);
        bar.position.set(0, 1.82, 0);
        bar.rotation.z = Math.PI * 0.5;
        g.add(bar);
        // Side supports up to backsplash / top frame
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 8), this.matCopper);
        post.position.set(0, 2.9, -0.78);
        g.add(post);
        // Hanging spoons/ladles down to Y = 1.02
        [-0.45, 0, 0.45].forEach((dx, i) => {
          const stem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.05), this.matCopper);
          stem.position.set(dx, 1.42, 0);
          g.add(stem);
          const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), i === 1 ? this.matSteel : this.matCopper);
          bowl.scale.set(1, 1.15, 0.4);
          bowl.position.set(dx, 1.06, 0);
          g.add(bowl);
        });
        yMin = 0.96;
        yMax = 2.6;
        halfW = 0.65;
        break;
      }
      case 'pickle_jars': {
        // Tall destructible green glass pickle jar stack!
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
        // Pickles floating inside!
        for (let i = 0; i < 4; i++) {
          const p = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.35, 4, 8), this.matPickle);
          p.position.set((i % 2 === 0 ? -0.14 : 0.14), 0.48 + (i >= 2 ? 1.08 : 0), (i % 2 === 0 ? 0.12 : -0.10));
          p.rotation.z = (i % 2 === 0 ? 0.28 : -0.22);
          g.add(p);
        }
        targetRing = this.addTargetReticle(g, 1.25, 0.56);
        yMax = 2.2;
        halfW = 0.48;
        destructible = true;
        break;
      }
      case 'cereal_box': {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.15, 0.62), this.matCereal);
        box.position.y = 1.075;
        box.castShadow = true;
        g.add(box);
        targetRing = this.addTargetReticle(g, 1.18, 0.52);
        yMax = 2.18;
        halfW = 0.48;
        destructible = true;
        break;
      }
      case 'cheese_cloche': {
        // Glass dome covering a glowing Golden Crown Cheese jackpot!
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
        targetRing = this.addTargetReticle(g, 0.68, 0.50);
        yMax = 1.15;
        halfW = 0.66;
        destructible = true;
        break;
      }
      case 'cookbook_platform': {
        // Elevated stack of colorful cookbooks forming a run platform!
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
    }

    this.group.add(g);
    const ent: ObstacleEntity = {
      id: this.nextId++,
      kind,
      mesh: g,
      x,
      yMin,
      yMax,
      halfW,
      destructible,
      nonLethal,
      isPlatform,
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

  public update(playerX: number, time: number): void {
    // Animate obstacles & pulse pink target rings
    for (const o of this.obstacles) {
      if (o.destroyed) continue;
      if (o.targetRing) {
        const s = 1.0 + Math.sin(time * 7.5 + o.id) * 0.14;
        o.targetRing.scale.setScalar(s);
      }
      if (o.extraAnim) o.extraAnim(time);
    }

    // Spin & bob collectibles
    for (const c of this.collectibles) {
      if (c.collected) continue;
      c.mesh.rotation.y = time * 2.8 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(time * 4.2 + c.phase) * 0.12;
      c.y = c.mesh.position.y;
    }

    // Cleanup passed entities behind player
    const cutoff = playerX - 18;
    this.obstacles = this.obstacles.filter((o) => {
      if (o.destroyed || o.x + o.halfW < cutoff) {
        if (!o.destroyed) this.group.remove(o.mesh);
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
