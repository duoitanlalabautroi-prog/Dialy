import { ARENA, TEAM_PALETTES } from '../../engine/types.ts';
import type {
  BombFlight,
  BulletEntity,
  FishEntity,
  FishEventsState,
  InkCloudEntity,
  NetEntity,
  TeamId,
  TeamState,
} from '../../engine/types.ts';
import { drawCreatureSprite } from './CreatureRenderer.ts';

export interface CoinParticle {
  x: number;
  y: number;
  tx: number;
  ty: number;
  progress: number;
  duration: number;
  spin: number;
}

export interface FloatingLabel {
  x: number;
  y: number;
  text: string;
  color: string;
  stroke: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ExplosionRing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SeaweedCluster {
  x: number;
  y: number;
  color: string;
  blades: number;
  phase: number;
}

interface BubbleParticle {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
}

export class OceanRenderer {
  private causticSprite: HTMLCanvasElement;
  private seaweedClusters: SeaweedCluster[] = [];
  private bubbles: BubbleParticle[] = [];
  private interpFishPos = new Map<number, { x: number; y: number }>();
  private lastStepDt = 0.03;
  public nets: NetEntity[] = [];
  public coins: CoinParticle[] = [];
  public floatingTexts: FloatingLabel[] = [];
  public fireworks: FireworkSpark[] = [];
  public explosions: ExplosionRing[] = [];
  public shakeTrauma = 0;

  constructor() {
    this.causticSprite = document.createElement('canvas');
    this.causticSprite.width = 128;
    this.causticSprite.height = 128;
    const sc = this.causticSprite.getContext('2d');
    if (sc) {
      const g = sc.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(103, 232, 249, 0.12)');
      g.addColorStop(1, 'rgba(103, 232, 249, 0)');
      sc.fillStyle = g;
      sc.fillRect(0, 0, 128, 128);
    }

    for (let i = 0; i < 28; i++) {
      this.bubbles.push({
        x: Math.random() * ARENA.WIDTH,
        y: Math.random() * ARENA.HEIGHT,
        r: 2 + Math.random() * 5,
        speed: 24 + Math.random() * 44,
        drift: Math.random() * Math.PI * 2,
      });
    }

    const sidePositions = [
      { x: 26, y: ARENA.HEIGHT * 0.25, color: '#15803d', blades: 4 },
      { x: 34, y: ARENA.HEIGHT * 0.56, color: '#0f766e', blades: 5 },
      { x: ARENA.WIDTH - 28, y: ARENA.HEIGHT * 0.28, color: '#166534', blades: 4 },
      { x: ARENA.WIDTH - 36, y: ARENA.HEIGHT * 0.62, color: '#0d9488', blades: 5 },
      { x: ARENA.WIDTH * 0.12, y: 124, color: '#15803d', blades: 3 },
      { x: ARENA.WIDTH * 0.88, y: 122, color: '#0f766e', blades: 3 },
    ];
    this.seaweedClusters = sidePositions.map((p, idx) => ({ ...p, phase: idx * 1.3 }));
  }

  public spawnCoins(x: number, y: number, team: TeamState, reward: number, isBoss: boolean): void {
    const count = isBoss ? 14 : Math.min(7, Math.max(2, Math.floor(reward / 20)));
    for (let c = 0; c < count; c++) {
      if (this.coins.length >= 56) this.coins.shift();
      this.coins.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 28,
        tx: team.x,
        ty: team.y,
        progress: -c * 0.04,
        duration: 0.55 + Math.random() * 0.25,
        spin: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawnFloatingText(x: number, y: number, text: string, teamId: TeamId, scale = 1): void {
    if (this.floatingTexts.length >= 28) this.floatingTexts.shift();
    const pal = TEAM_PALETTES[teamId];
    this.floatingTexts.push({
      x,
      y,
      text,
      color: pal.secondary,
      stroke: pal.primary,
      life: 1.05,
      maxLife: 1.05,
      scale,
    });
  }

  public spawnNet(teamId: TeamId, x: number, y: number, radius: number, color: string, isSuper: boolean): void {
    if (this.nets.length > 40) this.nets.shift();
    this.nets.push({
      id: Date.now() + Math.random(),
      teamId,
      x,
      y,
      radius,
      life: 0.34,
      maxLife: 0.34,
      color,
      isSuper,
    });
  }

  public spawnExplosion(x: number, y: number, color = '#fb923c'): void {
    this.explosions.push({ x, y, life: 0.55, maxLife: 0.55, color });
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
  }

  public spawnFireworkBurst(): void {
    const palettes = ['#fde047', '#ff4757', '#38bdf8', '#4ade80', '#e879f9'];
    for (let b = 0; b < 5; b++) {
      const cx = ARENA.WIDTH * (0.18 + Math.random() * 0.64);
      const cy = ARENA.HEIGHT * (0.18 + Math.random() * 0.45);
      const col = palettes[b % palettes.length];
      for (let p = 0; p < 22; p++) {
        const a = (p / 22) * Math.PI * 2 + Math.random() * 0.2;
        const spd = 80 + Math.random() * 190;
        this.fireworks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 1.2 + Math.random() * 0.5,
          maxLife: 1.5,
          color: col,
        });
      }
    }
  }

  public stepEffects(dt: number, elapsedTime: number, stormActive: boolean, isGameover: boolean): void {
    this.lastStepDt = dt;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);

    const bubbleMult = stormActive ? 2.4 : 1;
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      b.y -= b.speed * bubbleMult * dt;
      b.x += (stormActive ? 45 : Math.sin(elapsedTime * 2 + b.drift) * 14) * dt;
      if (b.y < -16) {
        b.y = ARENA.HEIGHT + 10;
        b.x = Math.random() * ARENA.WIDTH;
      }
      if (b.x > ARENA.WIDTH + 16) b.x = -12;
    }

    for (let i = this.nets.length - 1; i >= 0; i--) {
      this.nets[i].life -= dt;
      if (this.nets[i].life <= 0) this.nets.splice(i, 1);
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.progress += dt / c.duration;
      c.spin += dt * 12;
      if (c.progress >= 1) this.coins.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].life -= dt;
      if (this.explosions[i].life <= 0) this.explosions.splice(i, 1);
    }

    if (isGameover) {
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const p = this.fireworks[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.life -= dt;
        if (p.life <= 0) this.fireworks.splice(i, 1);
      }
      if (Math.random() < dt * 1.1) {
        this.spawnFireworkBurst();
      }
    }
  }

  /** Pre-renders static top-down ocean floor + perimeter corals, starfish, shells, stone onto bgCanvas */
  public renderStaticBackdrop(bgCanvas: HTMLCanvasElement, viewportW: number, viewportH: number): void {
    bgCanvas.width = viewportW;
    bgCanvas.height = viewportH;
    const c = bgCanvas.getContext('2d');
    if (!c) return;

    const scaleX = viewportW / ARENA.WIDTH;
    const scaleY = viewportH / ARENA.HEIGHT;
    c.save();
    c.scale(scaleX, scaleY);

    const bgGrad = c.createRadialGradient(
      ARENA.WIDTH * 0.5,
      ARENA.HEIGHT * 0.5,
      90,
      ARENA.WIDTH * 0.5,
      ARENA.HEIGHT * 0.5,
      Math.max(ARENA.WIDTH, ARENA.HEIGHT) * 0.72
    );
    bgGrad.addColorStop(0, '#189396');
    bgGrad.addColorStop(0.38, '#106e76');
    bgGrad.addColorStop(0.75, '#094954');
    bgGrad.addColorStop(1, '#042731');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, ARENA.WIDTH, ARENA.HEIGHT);

    // Deterministic seabed blotches, sand ripples, and pebbles
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 28; i++) {
      const x = rand() * ARENA.WIDTH;
      const y = rand() * ARENA.HEIGHT;
      const rad = 70 + rand() * 110;
      const pGrad = c.createRadialGradient(x, y, rad * 0.1, x, y, rad);
      if (i % 2 === 0) {
        pGrad.addColorStop(0, 'rgba(34, 211, 238, 0.10)');
        pGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else {
        pGrad.addColorStop(0, 'rgba(3, 28, 34, 0.24)');
        pGrad.addColorStop(1, 'rgba(3, 28, 34, 0)');
      }
      c.fillStyle = pGrad;
      c.beginPath();
      c.arc(x, y, rad, 0, Math.PI * 2);
      c.fill();
    }

    c.strokeStyle = 'rgba(204, 251, 241, 0.045)';
    c.lineWidth = 2;
    for (let r = 0; r < 16; r++) {
      const rx = rand() * ARENA.WIDTH;
      const ry = 120 + rand() * (ARENA.HEIGHT - 240);
      c.beginPath();
      c.moveTo(rx - 45, ry);
      c.quadraticCurveTo(rx, ry + (r % 2 === 0 ? 12 : -12), rx + 45, ry);
      c.stroke();
    }

    for (let i = 0; i < 240; i++) {
      const x = rand() * ARENA.WIDTH;
      const y = rand() * ARENA.HEIGHT;
      const r = 1.2 + rand() * 3.8;
      c.fillStyle = i % 3 === 0 ? 'rgba(226, 232, 240, 0.08)' : 'rgba(4, 24, 30, 0.34)';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    // Perimeter corals, starfish & shells (kept away from top/bottom cannon docks)
    this.drawPorousCoral(c, 52, 160, 36, '#9333ea', '#e879f9', '#3b0764');
    this.drawPorousCoral(c, 98, 128, 22, '#a21caf', '#f0abfc', '#4a044e');
    this.drawPorousCoral(c, ARENA.WIDTH - 58, 165, 36, '#7e22ce', '#d8b4fe', '#2e1065');
    this.drawPorousCoral(c, 48, ARENA.HEIGHT - 165, 34, '#9d174d', '#f472b6', '#500724');
    this.drawPorousCoral(c, ARENA.WIDTH - 64, ARENA.HEIGHT - 168, 28, '#eab308', '#fef9c3', '#854d0e');

    this.drawBranchCoral(c, 74, ARENA.HEIGHT * 0.42, 28, '#1d4ed8', '#60a5fa');
    this.drawBranchCoral(c, ARENA.WIDTH - 46, ARENA.HEIGHT * 0.46, 26, '#1e40af', '#93c5fd');
    this.drawPorousCoral(c, 36, ARENA.HEIGHT * 0.68, 24, '#ca8a04', '#fef08a', '#713f12');

    this.drawStarfish(c, 118, ARENA.HEIGHT - 155, 18, 0.4, '#ef4444', '#fecaca');
    this.drawStarfish(c, ARENA.WIDTH - 150, 148, 16, 1.1, '#38bdf8', '#e0f2fe');
    this.drawStarfish(c, ARENA.WIDTH * 0.5, 134, 15, 0.2, '#f97316', '#ffedd5');
    this.drawShell(c, 92, ARENA.HEIGHT * 0.54, 14, -0.4);
    this.drawShell(c, ARENA.WIDTH - 74, ARENA.HEIGHT * 0.64, 15, 0.5);

    // Carved arena stone
    c.save();
    c.translate(ARENA.WIDTH - 96, ARENA.HEIGHT - 220);
    c.rotate(-0.08);
    c.fillStyle = 'rgba(0, 12, 16, 0.45)';
    c.beginPath();
    c.ellipse(3, 5, 68, 28, 0, 0, Math.PI * 2);
    c.fill();
    const stGrad = c.createLinearGradient(-60, -24, 60, 24);
    stGrad.addColorStop(0, '#64748b');
    stGrad.addColorStop(0.5, '#475569');
    stGrad.addColorStop(1, '#334155');
    c.fillStyle = stGrad;
    c.strokeStyle = '#94a3b8';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 0, 66, 26, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(241, 245, 249, 0.78)';
    c.font = '800 13px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ARENA 4 ĐỘI', 0, 0);
    c.restore();

    c.restore();
  }

  public renderScene(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    elapsedTime: number,
    fishes: FishEntity[],
    bullets: BulletEntity[],
    bombs: BombFlight[],
    stormActive: boolean,
    inkClouds: InkCloudEntity[] = [],
    fishEvents?: FishEventsState,
    tickAgeSec = 0
  ): void {
    ctx.clearRect(0, 0, viewportW, viewportH);
    ctx.save();
    ctx.scale(viewportW / ARENA.WIDTH, viewportH / ARENA.HEIGHT);

    if (this.shakeTrauma > 0) {
      const mag = this.shakeTrauma * this.shakeTrauma * 12;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Caustics
    for (let i = 0; i < 4; i++) {
      const cx = ARENA.WIDTH * (0.24 + i * 0.17) + Math.sin(elapsedTime * 0.7 + i) * 38;
      const cy = ARENA.HEIGHT * 0.48 + Math.cos(elapsedTime * 0.55 + i) * 28;
      const rx = 110 + Math.sin(elapsedTime + i * 2) * 24;
      ctx.drawImage(this.causticSprite, cx - rx, cy - rx, rx * 2, rx * 2);
    }

    // Circle Swarm whirlpool guide rings
    if (fishEvents?.circleSwarm?.active) {
      ctx.save();
      ctx.translate(ARENA.WIDTH / 2, ARENA.HEIGHT / 2);
      ctx.rotate(elapsedTime * 1.4);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([18, 14]);
      [92, 165, 235].forEach((ringR) => {
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Toxic Fish subtle warning tint along edges
    if (fishEvents?.toxicEvent?.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, ARENA.WIDTH - 8, ARENA.HEIGHT - 8);
      ctx.restore();
    }

    // Fish Storm subtle directional water streaks (never occludes fish or cannons)
    if (stormActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const sx = ((elapsedTime * 420 + i * 190) % (ARENA.WIDTH + 220)) - 110;
        const sy = ARENA.PLAY_TOP + 30 + ((i * 63) % (ARENA.PLAY_BOTTOM - ARENA.PLAY_TOP - 60));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 85, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Swaying seaweeds
    for (let i = 0; i < this.seaweedClusters.length; i++) {
      const sw = this.seaweedClusters[i];
      ctx.save();
      ctx.translate(sw.x, sw.y);
      for (let b = 0; b < sw.blades; b++) {
        const angle = (b / sw.blades) * Math.PI * 2 + Math.sin(elapsedTime * 2 + sw.phase + b) * 0.18;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(
          Math.cos(angle + 0.3) * 16,
          Math.sin(angle + 0.3) * 16,
          Math.cos(angle) * 28,
          Math.sin(angle) * 28
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Sea creatures with smooth 60fps velocity-assisted interpolation & adaptive detail
    const lowDetail = fishes.length > 36 || this.lastStepDt > 0.048;
    const seenIds = new Set<number>();
    const blend = Math.min(1, Math.max(0.18, this.lastStepDt * 18));
    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      seenIds.add(f.id);
      let pos = this.interpFishPos.get(f.id);
      if (!pos) {
        pos = { x: f.x, y: f.y };
        this.interpFishPos.set(f.id, pos);
      } else {
        const distSq = (f.x - pos.x) ** 2 + (f.y - pos.y) ** 2;
        if (distSq > 260 * 260) {
          pos.x = f.x;
          pos.y = f.y;
        } else {
          const stepLead = Math.min(0.02, this.lastStepDt * 0.5);
          pos.x += (f.vx || 0) * stepLead;
          pos.y += (f.vy || 0) * stepLead;
          pos.x += (f.x - pos.x) * blend;
          pos.y += (f.y - pos.y) * blend;
        }
      }
      drawCreatureSprite(ctx, f, pos.x, pos.y, lowDetail);
    }
    if (this.interpFishPos.size > fishes.length + 12) {
      for (const id of this.interpFishPos.keys()) {
        if (!seenIds.has(id)) this.interpFishPos.delete(id);
      }
    }

    // 3b. Octopus ink clouds (strictly localized inside ocean playfield, never obscures HUD)
    for (let i = 0; i < inkClouds.length; i++) {
      const ink = inkClouds[i];
      const alpha = Math.min(0.62, (ink.life / Math.max(0.1, ink.maxLife)) * 0.68);
      const grad = ctx.createRadialGradient(ink.x, ink.y, ink.radius * 0.15, ink.x, ink.y, ink.radius);
      grad.addColorStop(0, `rgba(15, 23, 42, ${alpha})`);
      grad.addColorStop(0.65, `rgba(30, 27, 75, ${alpha * 0.72})`);
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ink.x, ink.y, ink.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Fishing nets
    for (let i = 0; i < this.nets.length; i++) {
      const n = this.nets[i];
      const t = n.life / n.maxLife;
      const curR = n.radius * (0.45 + (1 - t) * 0.55);
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.strokeStyle = n.color;
      ctx.lineWidth = n.isSuper ? 3.2 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      for (let s = 0; s < 10; s++) {
        const a = (s / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * curR, Math.sin(a) * curR);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Bullets (Lv 1-6 + Overdrive + Super Weapon) with 60fps lead extrapolation
    const bulletLead = Math.max(0, Math.min(0.085, tickAgeSec));
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      const pal = TEAM_PALETTES[b.teamId];
      const bx = b.x + (b.vx || 0) * bulletLead;
      const by = b.y + (b.vy || 0) * bulletLead;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(b.angle);

      if (b.isSuper || b.isOverdrive || b.level >= 6) {
        const tailLen = b.isSuper ? 42 : 34;
        const glowColor = b.isOverdrive ? 'rgba(251, 146, 60, 0.46)' : 'rgba(253, 224, 71, 0.42)';
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.ellipse(-4, 0, tailLen, b.radius * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.isOverdrive ? '#fb923c' : '#fef08a';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 1.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = b.isSuper ? '#fef08a' : pal.primary;
        ctx.beginPath();
        ctx.ellipse(0, 0, b.radius * 1.35, b.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(4, 0, b.radius * 0.65, b.radius * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.level === 5) {
        // Winged plasma spear
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.beginPath();
        ctx.ellipse(-6, 0, b.radius * 1.9, b.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(b.radius * 1.3, 0);
        ctx.lineTo(-b.radius * 0.6, -b.radius * 0.78);
        ctx.lineTo(-b.radius * 0.25, 0);
        ctx.lineTo(-b.radius * 0.6, b.radius * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.radius * 0.35, 0, b.radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.level === 4) {
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 1.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = pal.glow;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.radius * 0.25, -b.radius * 0.2, b.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.level === 3) {
        // Twin plasma capsule
        ctx.fillStyle = pal.glow;
        ctx.beginPath();
        ctx.ellipse(-4, 0, b.radius * 1.85, b.radius * 1.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, b.radius * 1.25, b.radius * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.radius * 0.35, 0, b.radius * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.level === 2) {
        // Bright trail orb
        ctx.fillStyle = pal.glow;
        ctx.beginPath();
        ctx.ellipse(-5, 0, b.radius * 1.9, b.radius * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(b.radius * 0.2, 0, b.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pal.glow;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.radius * 0.25, -b.radius * 0.25, b.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Bombs in flight
    for (let i = 0; i < bombs.length; i++) {
      const bm = bombs[i];
      const ease = bm.progress;
      const bx = bm.startX + (bm.targetX - bm.startX) * ease;
      const by = bm.startY + (bm.targetY - bm.startY) * ease - Math.sin(ease * Math.PI) * 110;
      ctx.save();
      ctx.translate(bx, by);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(6, -8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Bomb explosions
    for (let i = 0; i < this.explosions.length; i++) {
      const ex = this.explosions[i];
      const p = 1 - ex.life / ex.maxLife;
      const r = 20 + p * 86;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ex.life / ex.maxLife);
      ctx.strokeStyle = ex.color;
      ctx.lineWidth = 6 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Flying gold coins
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.progress < 0) continue;
      const ease = 1 - Math.pow(1 - c.progress, 2);
      const cx = c.x + (c.tx - c.x) * ease;
      const cy = c.y + (c.ty - c.y) * ease - Math.sin(c.progress * Math.PI) * 35;
      const wScale = 0.35 + Math.abs(Math.cos(c.spin)) * 0.65;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(wScale, 1);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 9. Bubbles
    ctx.save();
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      ctx.strokeStyle = stormActive ? 'rgba(165, 243, 252, 0.6)' : 'rgba(224, 242, 254, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 10. Floating +X text
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(24 * ft.scale)}px "Be Vietnam Pro", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = ft.stroke;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 11. Victory fireworks
    for (let i = 0; i < this.fireworks.length; i++) {
      const p = this.fireworks[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPorousCoral(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    baseColor: string,
    rimColor: string,
    poreColor: string
  ): void {
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(0, 12, 18, 0.35)';
    c.beginPath();
    c.arc(4, 6, r * 1.03, 0, Math.PI * 2);
    c.fill();
    const grad = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.15, 0, 0, r);
    grad.addColorStop(0, rimColor);
    grad.addColorStop(0.75, baseColor);
    grad.addColorStop(1, '#3b0764');
    c.fillStyle = grad;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const wob = 0.88 + Math.sin(i * 3) * 0.11;
      const px = Math.cos(a) * r * wob;
      const py = Math.sin(a) * r * wob;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.fillStyle = poreColor;
    c.beginPath();
    c.ellipse(0, 0, r * 0.34, r * 0.26, 0.3, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(-r * 0.44, r * 0.2, r * 0.14, 0, Math.PI * 2);
    c.arc(r * 0.42, -r * 0.22, r * 0.12, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawBranchCoral(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, highlight: string): void {
    c.save();
    c.translate(x, y);
    c.strokeStyle = color;
    c.lineCap = 'round';
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2 + 0.2;
      c.lineWidth = r * 0.28;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      c.stroke();
      c.strokeStyle = highlight;
      c.lineWidth = r * 0.1;
      c.beginPath();
      c.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      c.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      c.stroke();
      c.strokeStyle = color;
    }
    c.restore();
  }

  private drawStarfish(c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, fill: string, dot: string): void {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.42;
      const a = (i / 10) * Math.PI * 2;
      if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    c.closePath();
    c.fill();
    c.fillStyle = dot;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      c.beginPath();
      c.arc(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46, r * 0.08, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  private drawShell(c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number): void {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = '#fef3c7';
    c.strokeStyle = '#b45309';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, r * 0.5);
    c.arc(0, 0, r, Math.PI * 1.15, Math.PI * 1.85);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
}
