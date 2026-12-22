import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureRepeat(tex: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Optional soft toon/cel shading patch keeping Three.js shadows, fog & tone mapping intact.
 */
export function applySoftToonPatch(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
       reflectedLight.directDiffuse = floor(reflectedLight.directDiffuse * 4.5 + 0.35) / 4.5;`
    );
  };
  mat.customProgramCacheKey = () => 'mousebrain-soft-toon-v1';
}

export interface KitchenTextures {
  counterTop: THREE.CanvasTexture;
  runnerLane: THREE.CanvasTexture;
  subwayTile: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  cabinetCream: THREE.CanvasTexture;
  floorTile: THREE.CanvasTexture;
  cerealBox: THREE.CanvasTexture;
  cheeseTex: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  fahhhDecal: THREE.CanvasTexture;
  megaFahhhDecal: THREE.CanvasTexture;
  fihBubble: THREE.CanvasTexture;
  disposeAll: () => void;
}

export function createKitchenTextures(): KitchenTextures {
  // 1. Soft neutral speckled granite for recessed rear counter (calm visual weight!)
  const [ctC, ct] = makeCanvas(512, 512);
  ct.fillStyle = '#DED5C6';
  ct.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.7 + Math.random() * 2.1;
    ct.fillStyle = i % 2 === 0 ? '#C7BBAE' : '#EDE6D8';
    ct.globalAlpha = 0.25 + Math.random() * 0.28;
    ct.beginPath();
    ct.arc(x, y, r, 0, Math.PI * 2);
    ct.fill();
  }
  ct.globalAlpha = 1;
  const counterTop = configureRepeat(new THREE.CanvasTexture(ctC), 4, 1);

  // 2. Crisp bright polished cream marble for active foreground runner lane (Z ∈ [-0.74, +0.74])!
  const [rlC, rl] = makeCanvas(512, 256);
  rl.fillStyle = '#FCF8F0';
  rl.fillRect(0, 0, 512, 256);
  // Subtle forward motion chevron streaks so speed reads smoothly!
  rl.fillStyle = 'rgba(222, 206, 180, 0.28)';
  for (let x = 0; x < 512; x += 64) {
    rl.fillRect(x, 12, 28, 10);
    rl.fillRect((x + 32) % 512, 234, 28, 10);
  }
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    rl.fillStyle = i % 2 === 0 ? '#EFE5D4' : '#FFFFFF';
    rl.globalAlpha = 0.35;
    rl.fillRect(x, y, 2.5, 2.5);
  }
  rl.globalAlpha = 1;
  const runnerLane = configureRepeat(new THREE.CanvasTexture(rlC), 4, 1);

  // 3. Soft desaturated cream subway tile backsplash
  const [stC, st] = makeCanvas(512, 256);
  st.fillStyle = '#CEC5B9';
  st.fillRect(0, 0, 512, 256);
  const tw = 128;
  const th = 64;
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 1 ? tw / 2 : 0;
    for (let col = -1; col < 5; col++) {
      const x = col * tw + offset + 3;
      const y = row * th + 3;
      const shade = 236 - Math.floor(Math.random() * 8);
      st.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      st.fillRect(x, y, tw - 6, th - 6);
      st.fillStyle = 'rgba(255,255,255,0.28)';
      st.fillRect(x + 2, y + 2, tw - 10, 5);
    }
  }
  const subwayTile = configureRepeat(new THREE.CanvasTexture(stC), 4, 2);

  // 4. Warm butcher-block wood grain
  const [wdC, wd] = makeCanvas(256, 256);
  wd.fillStyle = '#BA804B';
  wd.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wd.fillStyle = y % 64 === 0 ? '#C48A55' : '#AE7440';
    wd.fillRect(0, y, 256, 31);
    wd.fillStyle = 'rgba(92, 50, 20, 0.20)';
    for (let g = 0; g < 6; g++) wd.fillRect(0, y + Math.random() * 30, 256, 1.5);
    wd.fillStyle = '#7C4B24';
    wd.fillRect(0, y + 31, 256, 1);
  }
  const woodGrain = configureRepeat(new THREE.CanvasTexture(wdC), 2, 1);

  // 5. Soft muted cabinet door texture
  const [cbC, cb] = makeCanvas(256, 256);
  cb.fillStyle = '#DFD5C2';
  cb.fillRect(0, 0, 256, 256);
  cb.strokeStyle = '#C2B49E';
  cb.lineWidth = 10;
  cb.strokeRect(20, 20, 216, 216);
  cb.strokeStyle = '#EFE7D8';
  cb.lineWidth = 4;
  cb.strokeRect(28, 28, 200, 200);
  const cabinetCream = new THREE.CanvasTexture(cbC);
  cabinetCream.colorSpace = THREE.SRGBColorSpace;

  // 6. Checker kitchen floor texture
  const [flC, fl] = makeCanvas(256, 256);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      fl.fillStyle = (r + c) % 2 === 0 ? '#E8DCC8' : '#C8B297';
      fl.fillRect(c * 128, r * 128, 128, 128);
    }
  }
  const floorTile = configureRepeat(new THREE.CanvasTexture(flC), 12, 4);

  // 7. Bold high-contrast cereal / cracker box texture (foreground destructible!)
  const [bxC, bx] = makeCanvas(256, 384);
  bx.fillStyle = '#1E70CC';
  bx.fillRect(0, 0, 256, 384);
  bx.fillStyle = '#FFBE1A';
  bx.fillRect(16, 16, 224, 352);
  bx.fillStyle = '#E63B28';
  bx.beginPath();
  bx.ellipse(128, 118, 92, 54, -0.08, 0, Math.PI * 2);
  bx.fill();
  bx.lineWidth = 8;
  bx.strokeStyle = '#1A1D24';
  bx.stroke();
  bx.fillStyle = '#FFFDF5';
  bx.font = '900 42px "Comic Sans MS", sans-serif';
  bx.textAlign = 'center';
  bx.fillText('CRUNCH!', 128, 130);
  bx.fillStyle = '#1A1D24';
  bx.font = '900 24px sans-serif';
  bx.fillText('ZAP TO BREAK', 128, 294);
  bx.strokeStyle = '#FF2A9D';
  bx.lineWidth = 9;
  bx.beginPath();
  bx.arc(128, 215, 36, 0, Math.PI * 2);
  bx.stroke();
  bx.beginPath();
  bx.arc(128, 215, 16, 0, Math.PI * 2);
  bx.stroke();
  const cerealBox = new THREE.CanvasTexture(bxC);
  cerealBox.colorSpace = THREE.SRGBColorSpace;

  // 8. Swiss cheese texture with crisp holes
  const [chC, ch] = makeCanvas(256, 256);
  ch.fillStyle = '#FFCC1F';
  ch.fillRect(0, 0, 256, 256);
  const holes = [
    [48, 60, 22], [160, 52, 16], [108, 130, 26], [202, 168, 20],
    [54, 194, 18], [134, 212, 14], [218, 96, 12],
  ];
  for (const [hx, hy, hr] of holes) {
    ch.fillStyle = '#D48A08';
    ch.beginPath();
    ch.arc(hx, hy, hr, 0, Math.PI * 2);
    ch.fill();
    ch.fillStyle = '#A86200';
    ch.beginPath();
    ch.arc(hx - 2, hy - 2, hr * 0.72, 0, Math.PI * 2);
    ch.fill();
  }
  const cheeseTex = new THREE.CanvasTexture(chC);
  cheeseTex.colorSpace = THREE.SRGBColorSpace;

  // 9. Crisp grounded contact blob shadow
  const [shC, sh] = makeCanvas(128, 128);
  const grad = sh.createRadialGradient(64, 64, 10, 64, 64, 58);
  grad.addColorStop(0, 'rgba(24, 18, 12, 0.64)');
  grad.addColorStop(0.55, 'rgba(24, 18, 12, 0.30)');
  grad.addColorStop(1, 'rgba(24, 18, 12, 0)');
  sh.fillStyle = grad;
  sh.fillRect(0, 0, 128, 128);
  const shadowBlob = new THREE.CanvasTexture(shC);

  // 10. "FAAHHH!" comic starburst decal
  const [faC, fa] = makeCanvas(512, 220);
  drawStarburst(fa, 256, 110, 236, 192, 94, 64, '#FFF28A', '#FF2A9D', 'FAAHHH!', 94, '#FF4DA6');
  const fahhhDecal = new THREE.CanvasTexture(faC);
  fahhhDecal.colorSpace = THREE.SRGBColorSpace;

  // 11. "MEGA FAAHHH!" hyper starburst decal
  const [mfC, mf] = makeCanvas(640, 240);
  drawStarburst(mf, 320, 120, 300, 245, 108, 72, '#FFE047', '#00D8FF', 'MEGA FAAHHH!', 78, '#FF2095');
  const megaFahhhDecal = new THREE.CanvasTexture(mfC);
  megaFahhhDecal.colorSpace = THREE.SRGBColorSpace;

  // 12. Hand-drawn "fih ><o>" thought bubble
  const [fiC, fi] = makeCanvas(384, 220);
  fi.clearRect(0, 0, 384, 220);
  fi.fillStyle = '#FFFFFF';
  fi.strokeStyle = '#22262E';
  fi.lineWidth = 7;
  const puffs = [
    [110, 108, 68], [168, 76, 62], [236, 78, 62], [284, 110, 62],
    [244, 146, 56], [168, 148, 58], [116, 134, 48],
  ];
  fi.beginPath();
  for (const [px, py, pr] of puffs) {
    fi.moveTo(px + pr, py);
    fi.arc(px, py, pr, 0, Math.PI * 2);
  }
  fi.fill();
  fi.beginPath();
  fi.ellipse(196, 112, 138, 68, 0, 0, Math.PI * 2);
  fi.strokeStyle = '#FFFFFF';
  fi.lineWidth = 30;
  fi.stroke();
  fi.fill();
  fi.strokeStyle = '#22262E';
  fi.lineWidth = 6;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    fi.beginPath();
    fi.arc(196 + Math.cos(a) * 126, 112 + Math.sin(a) * 58, 22, a - 1.15, a + 1.15);
    fi.stroke();
  }
  fi.fillStyle = '#FFFFFF';
  fi.beginPath(); fi.arc(105, 186, 12, 0, Math.PI * 2); fi.fill(); fi.stroke();
  fi.beginPath(); fi.arc(82, 206, 7, 0, Math.PI * 2); fi.fill(); fi.stroke();
  fi.fillStyle = '#1F2229';
  fi.font = '700 68px "Comic Sans MS", sans-serif';
  fi.textAlign = 'left';
  fi.textBaseline = 'middle';
  fi.fillText('fih', 88, 114);
  fi.strokeStyle = '#1F2229';
  fi.lineWidth = 6;
  fi.beginPath();
  fi.moveTo(212, 92);
  fi.quadraticCurveTo(260, 148, 298, 112);
  fi.quadraticCurveTo(260, 74, 212, 134);
  fi.closePath();
  fi.stroke();
  fi.beginPath();
  fi.arc(278, 108, 4.5, 0, Math.PI * 2);
  fi.fill();
  const fihBubble = new THREE.CanvasTexture(fiC);
  fihBubble.colorSpace = THREE.SRGBColorSpace;

  const all = [
    counterTop, runnerLane, subwayTile, woodGrain, cabinetCream, floorTile,
    cerealBox, cheeseTex, shadowBlob, fahhhDecal, megaFahhhDecal, fihBubble,
  ];
  return {
    counterTop, runnerLane, subwayTile, woodGrain, cabinetCream, floorTile,
    cerealBox, cheeseTex, shadowBlob, fahhhDecal, megaFahhhDecal, fihBubble,
    disposeAll: () => all.forEach((t) => t.dispose()),
  };
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rxOut: number,
  rxIn: number,
  ryOut: number,
  ryIn: number,
  fill: string,
  stroke: string,
  text: string,
  fontSize: number,
  textFill: string,
): void {
  ctx.clearRect(0, 0, cx * 2, cy * 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 9;
  ctx.beginPath();
  const pts = 20;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const px = Math.cos(a) * (i % 2 === 0 ? rxOut : rxIn);
    const py = Math.sin(a) * (i % 2 === 0 ? ryOut : ryIn);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = `900 ${fontSize}px "Comic Sans MS", "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#1D2028';
  ctx.strokeText(text, cx, cy + 6);
  ctx.fillStyle = textFill;
  ctx.fillText(text, cx, cy + 6);
}
