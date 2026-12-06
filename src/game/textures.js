/**
 * Procedural PBR-ish texture library. All artwork is generated at runtime on a
 * canvas so the game ships with zero external asset dependencies and still has
 * detailed facades, asphalt, marble, water and foliage.
 */
import * as THREE from 'three';

function makeCanvas(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  return canvas;
}

function tex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const noise = (ctx, w, h, amount, alpha = 0.06) => {
  for (let i = 0; i < amount; i += 1) {
    const v = Math.random() * 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = 1 + Math.random() * 2;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
};

/* ------------------------------- ground ------------------------------- */

export const asphaltTexture = () =>
  tex(
    makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#2a2d33';
      ctx.fillRect(0, 0, w, h);
      noise(ctx, w, h, 24000, 0.12);
      for (let i = 0; i < 40; i += 1) {
        ctx.strokeStyle = `rgba(15,16,20,${0.2 + Math.random() * 0.25})`;
        ctx.lineWidth = 1 + Math.random() * 2;
        ctx.beginPath();
        ctx.moveTo(Math.random() * w, Math.random() * h);
        ctx.lineTo(Math.random() * w, Math.random() * h);
        ctx.stroke();
      }
    }),
    1,
    1,
  );

export const concreteTexture = (base = '#4a4f57') =>
  tex(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      noise(ctx, w, h, 9000, 0.1);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }),
    1,
    1,
  );

export const grassTexture = () =>
  tex(
    makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#26331f';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i += 1) {
        const g = 40 + Math.random() * 70;
        ctx.fillStyle = `rgba(${g * 0.6},${g},${g * 0.45},0.5)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5 + Math.random() * 2);
      }
    }),
    60,
    60,
  );

export const sandTexture = () =>
  tex(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#b9a583';
      ctx.fillRect(0, 0, w, h);
      noise(ctx, w, h, 14000, 0.14);
    }),
    40,
    40,
  );

export const rockTexture = () =>
  tex(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3c4038';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i += 1) {
        const g = 40 + Math.random() * 50;
        ctx.fillStyle = `rgba(${g},${g + 4},${g - 4},0.5)`;
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    12,
    12,
  );

/* ------------------------------ facades ------------------------------ */

const FACADE_STYLES = {
  tower: { glass: '#0d1520', frame: '#7d8b99', lit: '#ffe9b8' },
  government: { glass: '#16202b', frame: '#c9c1ae', lit: '#ffe6bd' },
  civic: { glass: '#16202b', frame: '#a9b3bd', lit: '#ffe6bd' },
  hotel: { glass: '#101a26', frame: '#8d9aa8', lit: '#ffd9a0' },
  mall: { glass: '#1a2330', frame: '#9aa6b3', lit: '#d9ecff' },
  leisure: { glass: '#150d1d', frame: '#6a587a', lit: '#ff9ad5' },
  villa: { glass: '#1b2430', frame: '#e6dccb', lit: '#ffe0a8' },
  house: { glass: '#1b2430', frame: '#c9b79c', lit: '#ffdca8' },
  warehouse: { glass: '#141a20', frame: '#5b656e', lit: '#cfe4ff' },
  hangar: { glass: '#141a20', frame: '#6b747c', lit: '#cfe4ff' },
  airport: { glass: '#1a2a3a', frame: '#c3d2df', lit: '#d9ecff' },
  default: { glass: '#141c26', frame: '#8b97a4', lit: '#ffe9b8' },
};

/** Building facade with lit windows; the emissive map is returned separately. */
export function facadeTexture(kind, baseColor, floors = 8, bays = 6) {
  const style = FACADE_STYLES[kind] || FACADE_STYLES.default;
  const cell = 32;
  const w = bays * cell;
  const h = floors * cell;
  const litCells = [];
  const colorCanvas = makeCanvas(w, h, (ctx) => {
    ctx.fillStyle = baseColor || style.frame;
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 4000, 0.07);
    // mullions
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = 0; x <= w; x += cell) ctx.fillRect(x, 0, 3, h);
    for (let y = 0; y <= h; y += cell) ctx.fillRect(0, y, w, 4);
    for (let y = 0; y < floors; y += 1) {
      for (let x = 0; x < bays; x += 1) {
        const isLit = Math.random() > 0.42;
        if (isLit) litCells.push([x, y]);
        ctx.fillStyle = isLit ? style.lit : style.glass;
        ctx.globalAlpha = isLit ? 0.9 : 0.85;
        ctx.fillRect(x * cell + 4, y * cell + 5, cell - 8, cell - 10);
        ctx.globalAlpha = 1;
      }
    }
  });
  const emissiveCanvas = makeCanvas(w, h, (ctx) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    for (const [x, y] of litCells) {
      ctx.fillStyle = style.lit;
      ctx.globalAlpha = 0.55 + Math.random() * 0.45;
      ctx.fillRect(x * cell + 4, y * cell + 5, cell - 8, cell - 10);
    }
    ctx.globalAlpha = 1;
  });
  return {
    map: tex(colorCanvas, 1, 1),
    emissiveMap: tex(emissiveCanvas, 1, 1),
  };
}

/* ------------------------------ interiors ----------------------------- */

export const marbleTexture = (tint = '#d9d2c0') =>
  tex(
    makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i += 1) {
        ctx.strokeStyle = `rgba(90,86,80,${0.08 + Math.random() * 0.14})`;
        ctx.lineWidth = 1 + Math.random() * 2.5;
        ctx.beginPath();
        let x = Math.random() * w;
        let y = Math.random() * h;
        ctx.moveTo(x, y);
        for (let s = 0; s < 8; s += 1) {
          x += (Math.random() - 0.5) * 140;
          y += (Math.random() - 0.5) * 140;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }),
    3,
    3,
  );

export const woodTexture = (tint = '#5a3d28') =>
  tex(
    makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i += 1) {
        ctx.strokeStyle = `rgba(30,18,10,${0.06 + Math.random() * 0.18})`;
        ctx.lineWidth = 0.6 + Math.random() * 2.4;
        ctx.beginPath();
        const y = Math.random() * h;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 22, w * 0.7, y + (Math.random() - 0.5) * 22, w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }),
    2,
    2,
  );

export const carpetTexture = (tint = '#7c1c22') =>
  tex(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
      noise(ctx, w, h, 8000, 0.12);
      ctx.strokeStyle = 'rgba(255,220,160,0.18)';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, w - 48, h - 48);
    }),
    6,
    6,
  );

export const screenTexture = (accent = '#39d0a0') =>
  tex(
    makeCanvas(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#05090d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.35;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = accent;
      ctx.font = 'bold 34px monospace';
      ctx.fillText('AVENTIA // LIVE', 28, 62);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '20px monospace';
      ctx.fillText('GDP +4.2%   APPROVAL 64%', 28, 110);
      ctx.fillText('SECURITY: LEVEL 1', 28, 146);
      ctx.fillStyle = accent;
      for (let i = 0; i < 18; i += 1) {
        const bh = 12 + Math.random() * 60;
        ctx.fillRect(28 + i * 24, 210 - bh, 14, bh);
      }
    }),
    1,
    1,
  );

export const flagTexture = () =>
  tex(
    makeCanvas(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#0b1a2e';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#c8a24a';
      ctx.fillRect(0, h * 0.38, w, h * 0.24);
      ctx.fillStyle = '#7c1c22';
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.16);
      ctx.lineTo(w * 0.66, h * 0.5);
      ctx.lineTo(w * 0.5, h * 0.84);
      ctx.lineTo(w * 0.34, h * 0.5);
      ctx.closePath();
      ctx.fill();
    }),
    1,
    1,
  );

export const waterNormalTexture = () =>
  tex(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#8080ff';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i += 1) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 2 + Math.random() * 9;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(150,150,255,0.9)');
        grad.addColorStop(1, 'rgba(128,128,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    26,
    26,
    false,
  );

export const glowTexture = () =>
  tex(
    makeCanvas(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,240,210,0.55)');
      g.addColorStop(1, 'rgba(255,240,210,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
    1,
    1,
  );

export const cloudTexture = () =>
  tex(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 26; i += 1) {
        const x = w * 0.5 + (Math.random() - 0.5) * w * 0.7;
        const y = h * 0.5 + (Math.random() - 0.5) * h * 0.4;
        const r = 24 + Math.random() * 52;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    1,
    1,
  );

export const nameplateTexture = (text, subtitle = '', accent = '#c8a24a') =>
  tex(
    makeCanvas(512, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(6,10,16,0.72)';
      ctx.beginPath();
      ctx.roundRect(6, 24, w - 12, h - 48, 16);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text, w / 2, subtitle ? 70 : 82);
      if (subtitle) {
        ctx.fillStyle = accent;
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.fillText(subtitle.toUpperCase(), w / 2, 102);
      }
    }),
    1,
    1,
  );
