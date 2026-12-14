import type { FishEntity } from '../../engine/types.ts';

export function drawCreatureSprite(
  ctx: CanvasRenderingContext2D,
  f: FishEntity,
  drawX: number,
  drawY: number,
  lowDetail = false
): void {
  ctx.save();
  ctx.translate(drawX, drawY);
  const speedAngle = Math.atan2(f.vy || 0, f.vx || 1);
  const swimSwing = Math.sin(f.phase * 7) * 0.1;
  ctx.rotate(speedAngle + swimSwing * 0.3);

  if (f.dead) {
    const p = Math.min(1, f.koTimer / 0.34);
    ctx.globalAlpha = Math.max(0, 1 - p);
    ctx.scale(1 + p * 0.28, 1 - p * 0.35);
  }

  // Telegraph prep tremble when about to dash
  if (f.aiState === 'prep_dash') {
    ctx.translate(Math.sin(f.phase * 48) * 1.8, Math.cos(f.phase * 42) * 1.8);
  }

  // Speed wake lines during dash / burst / evade
  if (!f.dead && !lowDetail && (f.aiState === 'dashing' || f.aiState === 'burst' || f.aiState === 'evading')) {
    ctx.save();
    ctx.strokeStyle = f.aiState === 'dashing' ? 'rgba(253, 224, 71, 0.65)' : 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 2;
    for (let s = -1; s <= 1; s++) {
      const sy = s * f.radius * 0.42;
      ctx.beginPath();
      ctx.moveTo(-f.radius * 0.9, sy);
      ctx.lineTo(-f.radius * 2.1, sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Seabed shadow
  if (!lowDetail) {
    ctx.save();
    ctx.translate(6, 10);
    ctx.fillStyle = 'rgba(0, 10, 16, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 0, f.radius * 1.16, f.radius * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tailWag = Math.sin(f.phase * (f.aiState === 'dashing' ? 18 : 9)) * 0.34;
  const hitWhite = f.hitFlash > 0;
  const r = f.radius;

  switch (f.species) {
    case 'clown':
    case 'clownfish':
    case 'neon':
    case 'tropical_fish': {
      const isClown = f.species === 'clown' || f.species === 'clownfish';
      const isTropical = f.species === 'tropical_fish';
      const bodyColor = hitWhite
        ? '#ffffff'
        : isClown
          ? '#ef4444'
          : isTropical
            ? '#06b6d4'
            : '#f59e0b';
      const finColor = hitWhite
        ? '#ffffff'
        : isClown
          ? '#fb923c'
          : isTropical
            ? '#f472b6'
            : '#fde047';

      ctx.save();
      ctx.translate(-r * 0.85, 0);
      ctx.rotate(tailWag);
      ctx.fillStyle = finColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-r * 0.72, -r * 0.48);
      ctx.lineTo(-r * 0.5, 0);
      ctx.lineTo(-r * 0.72, r * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.ellipse(2, -r * 0.54, r * 0.35, r * 0.17, -0.5, 0, Math.PI * 2);
      ctx.ellipse(2, r * 0.54, r * 0.35, r * 0.17, 0.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!hitWhite && isClown) {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-r * 0.15, -r * 0.43, r * 0.22, r * 0.86);
        ctx.fillRect(r * 0.35, -r * 0.34, r * 0.16, r * 0.68);
      } else if (!hitWhite && isTropical) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(-r * 0.1, 0, r * 0.55, r * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawStandardEyes(ctx, r * 0.58, r * 0.18, 2.5);
      break;
    }

    case 'reef': {
      drawForkTail(ctx, -r * 0.9, tailWag, r * 0.8, r * 0.6, hitWhite ? '#ffffff' : '#fde047');
      ctx.fillStyle = hitWhite ? '#ffffff' : '#0f766e';
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.05, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!hitWhite) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.ellipse(-r * 0.1, 0, r * 0.55, r * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawStandardEyes(ctx, r * 0.6, r * 0.24, 3);
      break;
    }

    case 'dash_fish': {
      // Sleek silver-cobalt torpedo fish with energized neon stripes
      const glowing = f.aiState === 'prep_dash' || f.aiState === 'dashing';
      drawForkTail(ctx, -r * 0.95, tailWag * 1.25, r * 0.82, r * 0.55, hitWhite ? '#ffffff' : '#38bdf8');
      ctx.fillStyle = hitWhite ? '#ffffff' : '#0284c7';
      ctx.strokeStyle = glowing ? '#fde047' : '#7dd3fc';
      ctx.lineWidth = glowing ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.quadraticCurveTo(r * 0.2, -r * 0.52, -r * 0.95, -r * 0.22);
      ctx.lineTo(-r * 0.95, r * 0.22);
      ctx.quadraticCurveTo(r * 0.2, r * 0.52, r * 1.25, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!hitWhite) {
        ctx.strokeStyle = glowing ? '#fef08a' : '#bae6fd';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, 0);
        ctx.lineTo(r * 0.72, 0);
        ctx.stroke();
      }
      drawStandardEyes(ctx, r * 0.68, r * 0.18, 2.8);
      break;
    }

    case 'butterfly_fish': {
      const wingFlutter = Math.sin(f.phase * 11) * 0.14;
      drawForkTail(ctx, -r * 0.78, tailWag, r * 0.55, r * 0.45, hitWhite ? '#ffffff' : '#fbbf24');
      ctx.fillStyle = hitWhite ? '#ffffff' : '#fef08a';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.95, 0);
      ctx.quadraticCurveTo(r * 0.1, -r * (0.95 + wingFlutter), -r * 0.72, -r * 0.34);
      ctx.lineTo(-r * 0.72, r * 0.34);
      ctx.quadraticCurveTo(r * 0.1, r * (0.95 + wingFlutter), r * 0.95, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!hitWhite) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(r * 0.25, -r * 0.48, r * 0.16, r * 0.96);
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(-r * 0.35, 0, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      drawStandardEyes(ctx, r * 0.56, r * 0.18, 2.6);
      break;
    }

    case 'flying_fish': {
      const wingOpen = f.aiState === 'burst' || f.aiState === 'evading' ? 1.25 : 1.0;
      ctx.fillStyle = hitWhite ? '#ffffff' : 'rgba(125, 211, 252, 0.72)';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-r * 0.05, -r * 0.68 * wingOpen, r * 0.58, r * 0.36 * wingOpen, -0.45, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.05, r * 0.68 * wingOpen, r * 0.58, r * 0.36 * wingOpen, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawForkTail(ctx, -r * 0.92, tailWag, r * 0.75, r * 0.52, hitWhite ? '#ffffff' : '#38bdf8');
      ctx.fillStyle = hitWhite ? '#ffffff' : '#1d4ed8';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.1, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStandardEyes(ctx, r * 0.66, r * 0.15, 2.8);
      break;
    }

    case 'puffer': {
      const swell = f.hitFlash > 0 ? 1.16 : 1 + Math.sin(f.phase * 4) * 0.04;
      ctx.scale(swell, swell);
      drawForkTail(ctx, -r * 0.88, tailWag, 16, 11, hitWhite ? '#ffffff' : '#fcd34d');
      ctx.strokeStyle = hitWhite ? '#ffffff' : '#fef3c7';
      ctx.lineWidth = 2;
      for (let s = 0; s < 12; s++) {
        const sa = (s / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * r * 0.82, Math.sin(sa) * r * 0.72);
        ctx.lineTo(Math.cos(sa) * r * 1.06, Math.sin(sa) * r * 0.92);
        ctx.stroke();
      }
      ctx.fillStyle = hitWhite ? '#ffffff' : '#d97706';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.9, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStandardEyes(ctx, r * 0.55, r * 0.28, 3);
      break;
    }

    case 'electric_eel': {
      // Multi-segment sinuous electric eel + crackling aura in defending mode
      const segments = lowDetail ? 7 : 10;
      for (let s = segments - 1; s >= 0; s--) {
        const t = s / segments;
        const sx = r * 0.85 - t * r * 2.35;
        const sy = Math.sin(f.phase * 10 - t * 5.2) * (r * 0.24 * (0.4 + t));
        const segR = r * 0.34 * (1 - t * 0.62);
        ctx.fillStyle = hitWhite
          ? '#ffffff'
          : s % 2 === 0
            ? '#0f766e'
            : '#2dd4bf';
        ctx.beginPath();
        ctx.arc(sx, sy, segR, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!hitWhite && !lowDetail) {
        ctx.strokeStyle = f.aiState === 'defending' ? '#67e8f9' : 'rgba(103, 232, 249, 0.45)';
        ctx.lineWidth = f.aiState === 'defending' ? 2.4 : 1.2;
        ctx.beginPath();
        for (let b = 0; b <= 6; b++) {
          const bx = r * 0.8 - (b / 6) * r * 2.1;
          const by = (b % 2 === 0 ? 1 : -1) * r * 0.42 + Math.sin(f.phase * 25 + b) * 4;
          if (b === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
      drawStandardEyes(ctx, r * 0.88, r * 0.16, 2.7);
      break;
    }

    case 'octopus': {
      // Bulbous mantle + 8 undulating tentacles
      ctx.strokeStyle = hitWhite ? '#ffffff' : '#fb7185';
      ctx.lineCap = 'round';
      for (let t = 0; t < 8; t++) {
        const angleSpread = ((t - 3.5) / 3.8) * 0.85;
        const wave = Math.sin(f.phase * 8 + t * 0.9) * 0.28;
        ctx.lineWidth = Math.max(2.5, r * 0.14);
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, Math.sin(angleSpread) * r * 0.28);
        ctx.quadraticCurveTo(
          -r * 0.9,
          Math.sin(angleSpread + wave) * r * 0.65,
          -r * 1.48,
          Math.sin(angleSpread - wave) * r * 0.9
        );
        ctx.stroke();
      }
      const octGrad = ctx.createRadialGradient(r * 0.35, -r * 0.15, 3, r * 0.15, 0, r * 0.78);
      octGrad.addColorStop(0, hitWhite ? '#ffffff' : '#fda4af');
      octGrad.addColorStop(1, hitWhite ? '#ffffff' : '#be123c');
      ctx.fillStyle = octGrad;
      ctx.beginPath();
      ctx.ellipse(r * 0.2, 0, r * 0.68, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStandardEyes(ctx, r * 0.56, r * 0.24, 3.2);
      break;
    }

    case 'ray':
    case 'stingray': {
      const isSting = f.species === 'stingray';
      const wingBeat = Math.sin(f.phase * 5.2) * 0.14;
      ctx.fillStyle = hitWhite ? '#ffffff' : isSting ? '#1e3a8a' : '#334155';
      ctx.strokeStyle = isSting ? '#38bdf8' : '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, 0);
      ctx.quadraticCurveTo(-r * 1.2, tailWag * 26, -r * 1.65, tailWag * 14);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(r * 0.95, 0);
      ctx.quadraticCurveTo(r * 0.1, -r * (1.25 + wingBeat), -r * 0.65, -r * 0.35);
      ctx.lineTo(-r * 0.78, 0);
      ctx.lineTo(-r * 0.65, r * 0.35);
      ctx.quadraticCurveTo(r * 0.1, r * (1.25 + wingBeat), r * 0.95, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!hitWhite && isSting) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.beginPath();
        ctx.arc(0, -r * 0.38, 3, 0, Math.PI * 2);
        ctx.arc(0, r * 0.38, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'turtle':
    case 'armored_turtle':
    case 'ancient_turtle': {
      const isArmored = f.species === 'armored_turtle';
      const isAncient = f.species === 'ancient_turtle';
      const tucked = f.aiState === 'defending';
      const pad = tucked ? 0 : Math.sin(f.phase * 5) * 0.42;

      ctx.fillStyle = hitWhite ? '#ffffff' : isAncient ? '#059669' : isArmored ? '#65a30d' : '#4ade80';
      if (!tucked) {
        ctx.save();
        ctx.translate(10, -r * 0.56);
        ctx.rotate(-0.4 + pad);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.28, r * 0.22, r * 0.44, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(10, r * 0.56);
        ctx.rotate(0.4 - pad);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.28, r * 0.22, r * 0.44, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.ellipse(-r * 0.72, -r * 0.42, r * 0.25, r * 0.14, -0.5, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.72, r * 0.42, r * 0.25, r * 0.14, 0.5, 0, Math.PI * 2);
      if (!tucked) {
        ctx.ellipse(r * 0.9, 0, r * 0.3, r * 0.22, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = hitWhite ? '#ffffff' : isAncient ? '#065f46' : isArmored ? '#3f6212' : '#166534';
      ctx.strokeStyle = isAncient ? '#fbbf24' : isArmored ? '#cbd5e1' : '#86efac';
      ctx.lineWidth = isArmored || isAncient ? 3 : 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.86, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (!hitWhite && (isArmored || isAncient)) {
        ctx.strokeStyle = isAncient ? 'rgba(251, 191, 36, 0.85)' : 'rgba(226, 232, 240, 0.7)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.5, r * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'angler': {
      drawForkTail(ctx, -r * 0.85, tailWag, 26, 18, hitWhite ? '#ffffff' : 'rgba(251, 146, 60, 0.6)');
      const angGrad = ctx.createRadialGradient(8, -6, 4, 0, 0, r);
      angGrad.addColorStop(0, hitWhite ? '#ffffff' : '#fb923c');
      angGrad.addColorStop(1, hitWhite ? '#ffffff' : '#9a3412');
      ctx.fillStyle = angGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      const lureBob = Math.sin(f.phase * 6) * 4;
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(r * 0.55, 0);
      ctx.quadraticCurveTo(r * 1.1, -14, r * 1.38, lureBob);
      ctx.stroke();
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(r * 1.38, lureBob, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'great_white_shark':
    case 'giant_shark':
    case 'boss': {
      const isBossGold = f.species === 'boss';
      drawForkTail(
        ctx,
        -r * 0.94,
        tailWag * 0.9,
        r * 0.65,
        r * 0.5,
        hitWhite ? '#ffffff' : isBossGold ? '#f59e0b' : '#475569'
      );
      ctx.fillStyle = hitWhite ? '#ffffff' : isBossGold ? '#d97706' : '#64748b';
      ctx.strokeStyle = isBossGold ? '#fde047' : '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, -r * 0.32);
      ctx.lineTo(-14, -r * 0.96);
      ctx.lineTo(-20, -r * 0.32);
      ctx.closePath();
      ctx.moveTo(12, r * 0.32);
      ctx.lineTo(-14, r * 0.96);
      ctx.lineTo(-20, r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const grad = ctx.createLinearGradient(-r, 0, r, 0);
      if (hitWhite) {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#ffffff');
      } else if (isBossGold) {
        grad.addColorStop(0, '#b45309');
        grad.addColorStop(0.5, '#fbbf24');
        grad.addColorStop(1, '#fef08a');
      } else {
        grad.addColorStop(0, '#334155');
        grad.addColorStop(0.6, '#64748b');
        grad.addColorStop(1, '#cbd5e1');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.15, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Gill slits
      if (!hitWhite) {
        ctx.strokeStyle = isBossGold ? '#78350f' : '#1e293b';
        ctx.lineWidth = 1.6;
        for (let g = 0; g < 3; g++) {
          const gx = r * (0.28 - g * 0.11);
          ctx.beginPath();
          ctx.moveTo(gx, -r * 0.38);
          ctx.lineTo(gx - 4, -r * 0.24);
          ctx.moveTo(gx, r * 0.38);
          ctx.lineTo(gx - 4, r * 0.24);
          ctx.stroke();
        }
      }
      drawStandardEyes(ctx, r * 0.65, r * 0.24, isBossGold ? 4.5 : 3.5, '#dc2626');
      break;
    }

    case 'giant_whale': {
      // Wide colossal whale body + articulated horizontal fluke + side flippers
      const flukeWag = Math.sin(f.phase * 4.2) * 0.18;
      ctx.save();
      ctx.translate(-r * 1.05, 0);
      ctx.rotate(flukeWag);
      ctx.fillStyle = hitWhite ? '#ffffff' : '#1e3a8a';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-r * 0.25, -r * 0.68, -r * 0.52, -r * 0.72);
      ctx.lineTo(-r * 0.22, 0);
      ctx.lineTo(-r * 0.52, r * 0.72);
      ctx.quadraticCurveTo(-r * 0.25, r * 0.68, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Flippers
      ctx.fillStyle = hitWhite ? '#ffffff' : '#1d4ed8';
      ctx.beginPath();
      ctx.ellipse(r * 0.12, -r * 0.7, r * 0.22, r * 0.42, 0.35, 0, Math.PI * 2);
      ctx.ellipse(r * 0.12, r * 0.7, r * 0.22, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.fill();

      const wGrad = ctx.createLinearGradient(-r, 0, r, 0);
      wGrad.addColorStop(0, hitWhite ? '#ffffff' : '#1e3a8a');
      wGrad.addColorStop(0.65, hitWhite ? '#ffffff' : '#2563eb');
      wGrad.addColorStop(1, hitWhite ? '#ffffff' : '#93c5fd');
      ctx.fillStyle = wGrad;
      ctx.strokeStyle = '#bfdbfe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.18, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blowhole water mist ring
      if (!hitWhite && !lowDetail) {
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(r * 0.35, 0, 6 + Math.sin(f.phase * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawStandardEyes(ctx, r * 0.74, r * 0.32, 3.8);
      break;
    }

    case 'giant_jellyfish': {
      const pulse = 1 + Math.sin(f.phase * 4.5) * 0.1;
      // Trailing translucent tentacles
      ctx.strokeStyle = hitWhite ? '#ffffff' : 'rgba(232, 121, 249, 0.75)';
      ctx.lineWidth = 2.6;
      for (let t = 0; t < 8; t++) {
        const ty = ((t - 3.5) / 3.5) * r * 0.62;
        const wave = Math.sin(f.phase * 6 + t) * 14;
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, ty);
        ctx.quadraticCurveTo(-r * 0.85, ty + wave, -r * 1.45, ty - wave * 0.6);
        ctx.stroke();
      }
      const jGrad = ctx.createRadialGradient(r * 0.15, 0, 6, 0, 0, r * 0.88 * pulse);
      jGrad.addColorStop(0, hitWhite ? '#ffffff' : 'rgba(165, 243, 252, 0.92)');
      jGrad.addColorStop(0.55, hitWhite ? '#ffffff' : 'rgba(192, 132, 252, 0.82)');
      jGrad.addColorStop(1, hitWhite ? '#ffffff' : 'rgba(126, 34, 206, 0.6)');
      ctx.fillStyle = jGrad;
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r * 0.1, 0, r * 0.74 * pulse, -Math.PI * 0.58, Math.PI * 0.58);
      ctx.quadraticCurveTo(-r * 0.35, 0, r * 0.1 + Math.cos(-Math.PI * 0.58) * r * 0.74 * pulse, Math.sin(-Math.PI * 0.58) * r * 0.74 * pulse);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'mermaid': {
      // Mythical Mermaid: radiant cyan-violet aura, modest coral/pearl ocean tunic, shimmering scaly tail, flowing hair, pearl crown
      if (!lowDetail) {
        const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
        aura.addColorStop(0, 'rgba(103, 232, 249, 0.38)');
        aura.addColorStop(0.55, 'rgba(192, 132, 252, 0.22)');
        aura.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shimmering caudal fluke
      ctx.save();
      ctx.translate(-r * 1.02, 0);
      ctx.rotate(tailWag * 0.9);
      const flukeGrad = ctx.createLinearGradient(0, -r * 0.65, -r * 0.6, r * 0.65);
      flukeGrad.addColorStop(0, hitWhite ? '#ffffff' : '#2dd4bf');
      flukeGrad.addColorStop(1, hitWhite ? '#ffffff' : '#a855f7');
      ctx.fillStyle = flukeGrad;
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-r * 0.35, -r * 0.62, -r * 0.72, -r * 0.56);
      ctx.lineTo(-r * 0.28, 0);
      ctx.lineTo(-r * 0.72, r * 0.56);
      ctx.quadraticCurveTo(-r * 0.35, r * 0.62, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Lower scaly fish tail segments
      const tailGrad = ctx.createLinearGradient(-r * 1.0, 0, r * 0.1, 0);
      tailGrad.addColorStop(0, hitWhite ? '#ffffff' : '#0d9488');
      tailGrad.addColorStop(1, hitWhite ? '#ffffff' : '#38bdf8');
      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.moveTo(r * 0.05, -r * 0.28);
      ctx.quadraticCurveTo(-r * 0.55, -r * 0.22, -r * 1.02, -r * 0.09);
      ctx.lineTo(-r * 1.02, r * 0.09);
      ctx.quadraticCurveTo(-r * 0.55, r * 0.22, r * 0.05, r * 0.28);
      ctx.closePath();
      ctx.fill();

      // Modest coral-pearl ocean tunic torso + graceful arms
      ctx.fillStyle = hitWhite ? '#ffffff' : '#f472b6';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(r * 0.24, 0, r * 0.34, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Flowing hair strands trailing gracefully
      ctx.strokeStyle = hitWhite ? '#ffffff' : '#fb7185';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (let h = -2; h <= 2; h++) {
        const hy = h * r * 0.1;
        const hw = Math.sin(f.phase * 6 + h) * 5;
        ctx.beginPath();
        ctx.moveTo(r * 0.45, hy);
        ctx.quadraticCurveTo(-r * 0.1, hy + hw, -r * 0.45, hy - hw * 0.7);
        ctx.stroke();
      }

      // Head + pearl tiara
      ctx.fillStyle = hitWhite ? '#ffffff' : '#fde68a';
      ctx.beginPath();
      ctx.arc(r * 0.56, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r * 0.62, 0, r * 0.23, -0.7, 0.7);
      ctx.stroke();
      break;
    }

    case 'leviathan': {
      // Multi-segmented colossal deep-sea serpent dragon boss with armored plates, dorsal spines & glowing eyes
      const segCount = lowDetail ? 6 : 8;
      for (let s = segCount - 1; s >= 1; s--) {
        const t = s / segCount;
        const sx = -t * r * 1.95;
        const sy = Math.sin(f.phase * 4.5 - t * 4.2) * (r * 0.22);
        const segR = r * 0.58 * (1 - t * 0.52);

        // Dorsal spines along segments
        ctx.fillStyle = hitWhite ? '#ffffff' : '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(sx, sy - segR);
        ctx.lineTo(sx - segR * 0.3, sy - segR * 1.42);
        ctx.lineTo(sx - segR * 0.6, sy - segR * 0.85);
        ctx.closePath();
        ctx.moveTo(sx, sy + segR);
        ctx.lineTo(sx - segR * 0.3, sy + segR * 1.42);
        ctx.lineTo(sx - segR * 0.6, sy + segR * 0.85);
        ctx.closePath();
        ctx.fill();

        const segGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, segR);
        segGrad.addColorStop(0, hitWhite ? '#ffffff' : '#0f766e');
        segGrad.addColorStop(0.7, hitWhite ? '#ffffff' : '#1e1b4b');
        segGrad.addColorStop(1, hitWhite ? '#ffffff' : '#020617');
        ctx.fillStyle = segGrad;
        ctx.strokeStyle = f.aiState === 'vulnerable' ? '#f87171' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy, segR * 1.1, segR * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Horned Serpent Head
      ctx.fillStyle = hitWhite ? '#ffffff' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.42);
      ctx.lineTo(-r * 0.35, -r * 0.92);
      ctx.lineTo(-r * 0.05, -r * 0.24);
      ctx.moveTo(r * 0.2, r * 0.42);
      ctx.lineTo(-r * 0.35, r * 0.92);
      ctx.lineTo(-r * 0.05, r * 0.24);
      ctx.fill();

      const headGrad = ctx.createLinearGradient(-r * 0.2, 0, r * 1.1, 0);
      headGrad.addColorStop(0, hitWhite ? '#ffffff' : '#312e81');
      headGrad.addColorStop(1, hitWhite ? '#ffffff' : '#0d9488');
      ctx.fillStyle = headGrad;
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(r * 1.15, 0);
      ctx.quadraticCurveTo(r * 0.45, -r * 0.64, -r * 0.22, -r * 0.46);
      ctx.lineTo(-r * 0.22, r * 0.46);
      ctx.quadraticCurveTo(r * 0.45, r * 0.64, r * 1.15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing Dragon Eyes
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(r * 0.56, -r * 0.26, 5.5, 0, Math.PI * 2);
      ctx.arc(r * 0.56, r * 0.26, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(r * 0.58, -r * 0.26, 2.5, 0, Math.PI * 2);
      ctx.arc(r * 0.58, r * 0.26, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  // AI State Overlay Telegraphs (drawn cleanly in local rotated frame or world ring)
  if (!f.dead) {
    if (f.aiState === 'prep_dash') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.32, r * 0.85, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (f.aiState === 'defending') {
      ctx.fillStyle = f.specialAbility === 'bubble_shield'
        ? 'rgba(103, 232, 249, 0.22)'
        : f.specialAbility === 'electric_field'
          ? 'rgba(56, 189, 248, 0.22)'
          : 'rgba(203, 213, 225, 0.24)';
      ctx.strokeStyle = f.specialAbility === 'electric_field' ? '#38bdf8' : '#a5f3fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (f.aiState === 'vulnerable') {
      const pulseR = r * (0.95 + Math.sin(f.phase * 14) * 0.12);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-r * 0.15, 0, pulseR * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, 0);
      ctx.lineTo(r * 0.2, 0);
      ctx.moveTo(-r * 0.15, -r * 0.35);
      ctx.lineTo(-r * 0.15, r * 0.35);
      ctx.stroke();
    }
  }

  // Toxic fish pulsing neon-green/purple biohazard aura
  if (!f.dead && f.isToxic) {
    ctx.save();
    const pulseR = r * (1.26 + Math.sin(f.phase * 12) * 0.1);
    ctx.fillStyle = 'rgba(132, 204, 22, 0.22)';
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.restore();

  // Toxic Fish upright warning tag
  if (!f.dead && f.isToxic) {
    ctx.save();
    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'center';
    const wy = drawY - r - 24;
    ctx.fillStyle = 'rgba(20, 83, 45, 0.92)';
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(drawX - 42, wy - 10, 84, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9f99d';
    ctx.fillText(`☠️ ĐỘC -${f.toxicPenalty || 25}`, drawX, wy + 2.5);
    ctx.restore();
  }

  // HP Bar & Status / Perk Tag (upright)
  if (!f.dead && (f.isBoss || f.isMythical || f.tier === 5 || f.hp < f.maxHp || f.aiState === 'defending' || f.aiState === 'vulnerable')) {
    const barW = f.isBoss || f.tier === 5 ? 112 : f.isMythical ? 86 : 44;
    const barH = f.isBoss || f.tier === 5 ? 9 : 5;
    const bx = drawX - barW / 2;
    const by = drawY - r - 18;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    const pct = Math.max(0, f.hp / Math.max(1, f.maxHp));
    ctx.fillStyle =
      f.aiState === 'vulnerable'
        ? '#f97316'
        : f.isMythical
          ? '#e879f9'
          : f.isBoss || f.tier === 5
            ? '#facc15'
            : '#4ade80';
    ctx.fillRect(bx, by, barW * pct, barH);

    if (f.aiState === 'defending' || f.aiState === 'vulnerable' || f.aiState === 'prep_dash') {
      ctx.font = '800 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle =
        f.aiState === 'defending'
          ? '#7dd3fc'
          : f.aiState === 'vulnerable'
            ? '#fde047'
            : '#fbbf24';
      const label =
        f.aiState === 'defending'
          ? 'GIÁP'
          : f.aiState === 'vulnerable'
            ? 'ĐIỂM YẾU!'
            : 'CHUẨN BỊ DASH!';
      ctx.fillText(label, drawX, by - 5);
    } else if (!f.isToxic && f.perk && f.perk !== 'none') {
      const perkTag =
        f.perk === 'bubble_shield'
          ? '🛡️ KHIÊN 15s'
          : f.perk === 'rapid_fire'
            ? '⚡ TỐC ĐỘ 10s'
            : f.perk === 'power_overdrive'
              ? '🔥 MAX ĐẠN 5s'
              : '👑 ×2 QUIZ';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(perkTag, drawX, by - 5);
    }
  }
}

function drawForkTail(
  ctx: CanvasRenderingContext2D,
  tx: number,
  rot: number,
  len: number,
  halfH: number,
  color: string
): void {
  ctx.save();
  ctx.translate(tx, 0);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-len, -halfH);
  ctx.lineTo(-len * 0.65, 0);
  ctx.lineTo(-len, halfH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStandardEyes(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  r: number,
  pupilColor = '#0f172a'
): void {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex, -ey, r, 0, Math.PI * 2);
  ctx.arc(ex, ey, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pupilColor;
  ctx.beginPath();
  ctx.arc(ex + r * 0.2, -ey, r * 0.52, 0, Math.PI * 2);
  ctx.arc(ex + r * 0.2, ey, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
}
