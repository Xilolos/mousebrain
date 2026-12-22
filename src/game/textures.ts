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

export interface KitchenTextures {
  counterTop: THREE.CanvasTexture;
  subwayTile: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  cabinetCream: THREE.CanvasTexture;
  floorTile: THREE.CanvasTexture;
  cerealBox: THREE.CanvasTexture;
  cheeseTex: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  fahhhDecal: THREE.CanvasTexture;
  fihBubble: THREE.CanvasTexture;
  disposeAll: () => void;
}

export function createKitchenTextures(): KitchenTextures {
  // 1. Warm speckled granite / quartz countertop
  const [ctC, ct] = makeCanvas(512, 512);
  ct.fillStyle = '#EFE6D8';
  ct.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.6 + Math.random() * 2.6;
    const tone = i % 3 === 0 ? '#D4C5AE' : i % 3 === 1 ? '#B8A58D' : '#FFFBF3';
    ct.fillStyle = tone;
    ct.globalAlpha = 0.25 + Math.random() * 0.45;
    ct.beginPath();
    ct.arc(x, y, r, 0, Math.PI * 2);
    ct.fill();
  }
  ct.globalAlpha = 1;
  // Subtle veined streak lines
  ct.strokeStyle = 'rgba(165, 146, 122, 0.22)';
  ct.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    ct.beginPath();
    let x = 0;
    let y = i * 68;
    ct.moveTo(x, y);
    while (x < 512) {
      x += 40;
      y += (Math.random() - 0.48) * 26;
      ct.lineTo(x, y);
    }
    ct.stroke();
  }
  const counterTop = configureRepeat(new THREE.CanvasTexture(ctC), 4, 1);

  // 2. Cream glossy subway tile backsplash
  const [stC, st] = makeCanvas(512, 256);
  st.fillStyle = '#D5CBBF'; // grout
  st.fillRect(0, 0, 512, 256);
  const tw = 128;
  const th = 64;
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 1 ? tw / 2 : 0;
    for (let col = -1; col < 5; col++) {
      const x = col * tw + offset + 3;
      const y = row * th + 3;
      const shade = 248 - Math.floor(Math.random() * 10);
      st.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 12})`;
      st.fillRect(x, y, tw - 6, th - 6);
      // subtle glossy top highlight
      st.fillStyle = 'rgba(255,255,255,0.45)';
      st.fillRect(x + 2, y + 2, tw - 10, 6);
    }
  }
  const subwayTile = configureRepeat(new THREE.CanvasTexture(stC), 4, 2);

  // 3. Warm butcher-block wood grain
  const [wdC, wd] = makeCanvas(256, 256);
  wd.fillStyle = '#B97B45';
  wd.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wd.fillStyle = y % 64 === 0 ? '#C2854E' : '#AD6F3C';
    wd.fillRect(0, y, 256, 31);
    wd.fillStyle = 'rgba(92, 50, 20, 0.25)';
    for (let g = 0; g < 6; g++) {
      wd.fillRect(0, y + Math.random() * 30, 256, 1.5);
    }
    wd.fillStyle = '#7A4620';
    wd.fillRect(0, y + 31, 256, 1);
  }
  const woodGrain = configureRepeat(new THREE.CanvasTexture(wdC), 2, 1);

  // 4. Painted sage/cream cabinet door texture
  const [cbC, cb] = makeCanvas(256, 256);
  cb.fillStyle = '#E8DEC8';
  cb.fillRect(0, 0, 256, 256);
  cb.strokeStyle = '#C4B59A';
  cb.lineWidth = 10;
  cb.strokeRect(20, 20, 216, 216);
  cb.strokeStyle = '#F7F0E0';
  cb.lineWidth = 4;
  cb.strokeRect(28, 28, 200, 200);
  const cabinetCream = new THREE.CanvasTexture(cbC);
  cabinetCream.colorSpace = THREE.SRGBColorSpace;

  // 5. Checker kitchen floor texture
  const [flC, fl] = makeCanvas(256, 256);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      fl.fillStyle = (r + c) % 2 === 0 ? '#EDE2D0' : '#C9B398';
      fl.fillRect(c * 128, r * 128, 128, 128);
    }
  }
  const floorTile = configureRepeat(new THREE.CanvasTexture(flC), 12, 4);

  // 6. Cheerful cereal / cracker box texture (destructible!)
  const [bxC, bx] = makeCanvas(256, 384);
  bx.fillStyle = '#2B79C2';
  bx.fillRect(0, 0, 256, 384);
  bx.fillStyle = '#F5B82E';
  bx.fillRect(16, 16, 224, 352);
  bx.fillStyle = '#E04832';
  bx.beginPath();
  bx.ellipse(128, 118, 92, 54, -0.08, 0, Math.PI * 2);
  bx.fill();
  bx.lineWidth = 6;
  bx.strokeStyle = '#1E1F26';
  bx.stroke();
  bx.fillStyle = '#FFFDF5';
  bx.font = '900 42px "Comic Sans MS", sans-serif';
  bx.textAlign = 'center';
  bx.fillText('CRUNCH!', 128, 130);
  bx.fillStyle = '#1E1F26';
  bx.font = '800 24px sans-serif';
  bx.fillText('ZAP TO BREAK', 128, 290);
  // Pink target circle hint
  bx.strokeStyle = '#FF3BA7';
  bx.lineWidth = 8;
  bx.beginPath();
  bx.arc(128, 215, 36, 0, Math.PI * 2);
  bx.stroke();
  bx.beginPath();
  bx.arc(128, 215, 16, 0, Math.PI * 2);
  bx.stroke();
  const cerealBox = new THREE.CanvasTexture(bxC);
  cerealBox.colorSpace = THREE.SRGBColorSpace;

  // 7. Swiss cheese texture with cartoon holes
  const [chC, ch] = makeCanvas(256, 256);
  ch.fillStyle = '#F9C424';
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
    ch.fillStyle = '#B86E04';
    ch.beginPath();
    ch.arc(hx - 2, hy - 2, hr * 0.72, 0, Math.PI * 2);
    ch.fill();
  }
  const cheeseTex = new THREE.CanvasTexture(chC);
  cheeseTex.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft circular contact blob shadow
  const [shC, sh] = makeCanvas(128, 128);
  const grad = sh.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(32, 22, 14, 0.56)');
  grad.addColorStop(0.55, 'rgba(32, 22, 14, 0.24)');
  grad.addColorStop(1, 'rgba(32, 22, 14, 0)');
  sh.fillStyle = grad;
  sh.fillRect(0, 0, 128, 128);
  const shadowBlob = new THREE.CanvasTexture(shC);

  // 9. Hand-drawn MS-Paint-authentic "FAAHHH!" comic laser burst decal!
  const [faC, fa] = makeCanvas(512, 220);
  fa.clearRect(0, 0, 512, 220);
  // Starburst behind
  fa.save();
  fa.translate(256, 110);
  fa.fillStyle = 'rgba(255, 240, 130, 0.92)';
  fa.strokeStyle = '#FF2A9D';
  fa.lineWidth = 8;
  fa.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const radX = i % 2 === 0 ? 236 : 192;
    const radY = i % 2 === 0 ? 94 : 64;
    const px = Math.cos(a) * radX;
    const py = Math.sin(a) * radY;
    if (i === 0) fa.moveTo(px, py);
    else fa.lineTo(px, py);
  }
  fa.closePath();
  fa.fill();
  fa.stroke();
  fa.restore();
  fa.font = '900 94px "Comic Sans MS", "Trebuchet MS", sans-serif';
  fa.textAlign = 'center';
  fa.textBaseline = 'middle';
  fa.lineWidth = 14;
  fa.strokeStyle = '#1D2028';
  fa.strokeText('FAAHHH!', 256, 116);
  fa.fillStyle = '#FF4DA6';
  fa.fillText('FAAHHH!', 256, 116);
  const fahhhDecal = new THREE.CanvasTexture(faC);
  fahhhDecal.colorSpace = THREE.SRGBColorSpace;

  // 10. Iconic MS-Paint-authentic "fih 🐟" cloud thought bubble decal!
  const [fiC, fi] = makeCanvas(384, 220);
  fi.clearRect(0, 0, 384, 220);
  fi.fillStyle = '#FFFFFF';
  fi.strokeStyle = '#22262E';
  fi.lineWidth = 7;
  // Fluffy cloud shape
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
  // Clean scalloped ink rim around cloud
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
    const x = 196 + Math.cos(a) * 126;
    const y = 112 + Math.sin(a) * 58;
    fi.beginPath();
    fi.arc(x, y, 22, a - 1.15, a + 1.15);
    fi.stroke();
  }
  // Thought dots
  fi.fillStyle = '#FFFFFF';
  fi.beginPath(); fi.arc(105, 186, 12, 0, Math.PI * 2); fi.fill(); fi.stroke();
  fi.beginPath(); fi.arc(82, 206, 7, 0, Math.PI * 2); fi.fill(); fi.stroke();
  // Hand-drawn "fih" text
  fi.fillStyle = '#1F2229';
  fi.font = '700 68px "Comic Sans MS", sans-serif';
  fi.textAlign = 'left';
  fi.textBaseline = 'middle';
  fi.fillText('fih', 88, 114);
  // Hand-drawn simple ><o> fish from user's drawing!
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
    counterTop, subwayTile, woodGrain, cabinetCream, floorTile,
    cerealBox, cheeseTex, shadowBlob, fahhhDecal, fihBubble,
  ];
  return {
    counterTop, subwayTile, woodGrain, cabinetCream, floorTile,
    cerealBox, cheeseTex, shadowBlob, fahhhDecal, fihBubble,
    disposeAll: () => all.forEach((t) => t.dispose()),
  };
}
