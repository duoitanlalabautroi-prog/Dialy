import { ARENA, TEAM_PALETTES } from '../../engine/types.ts';
import type { TeamState } from '../../engine/types.ts';

/**
 * CannonRenderer — Distinct metallic/energy turret silhouettes for weapon levels 1-6,
 * plus active Boss Perk overlays (Bubble Shield, Rapid Fire, Power Overdrive, Mermaid x2 Priority).
 */
export class CannonRenderer {
  public renderCannons(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    teams: TeamState[],
    elapsedTime: number,
    highlightTeamId: number | null = null,
    activeTeamCount: 3 | 4 = 4,
    localAimOverride: { teamId: number; angleOffset: number } | null = null
  ): void {
    ctx.clearRect(0, 0, viewportW, viewportH);
    ctx.save();
    ctx.scale(viewportW / ARENA.WIDTH, viewportH / ARENA.HEIGHT);

    const limit = Math.min(teams.length, activeTeamCount);
    for (let i = 0; i < limit; i++) {
      const team = teams[i];
      const pal = TEAM_PALETTES[team.id];
      const isSuper = team.superWeaponTimer > 0;
      const isOverdrive = team.powerOverdriveTimer > 0;
      const isRapid = team.rapidFireTimer > 0;
      const isStunned = team.stunTimer > 0;
      const isProtected = team.protectionTimer > 0;
      const hasQuizPriority = team.quizPriorityBuff;
      const isOwn = highlightTeamId === team.id;
      const visualLevel = isOverdrive ? 6 : team.weaponLevel;
      const recoilDist = team.recoil * (10 + visualLevel * 1.1);

      const effectiveOffset =
        !isStunned && localAimOverride && localAimOverride.teamId === team.id
          ? localAimOverride.angleOffset
          : team.angleOffset;
      const canvasRot = team.edge === 'top' ? Math.PI - effectiveOffset : effectiveOffset;

      ctx.save();
      ctx.translate(team.x, team.y);

      // Base pedestal energy ring
      const baseRingR = isOwn ? 52 : 44;
      const ringGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, baseRingR);
      ringGrad.addColorStop(
        0,
        isSuper || isOverdrive ? 'rgba(253, 224, 71, 0.9)' : pal.glow
      );
      ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(0, 0, baseRingR, 0, Math.PI * 2);
      ctx.fill();

      // Rapid Fire rotating cyan arcs
      if (isRapid) {
        ctx.save();
        ctx.rotate(elapsedTime * 5.2);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        for (let a = 0; a < 3; a++) {
          const start = (a * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, 42, start, start + 0.9);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Power Overdrive blazing halo
      if (isOverdrive) {
        const pulse = 47 + Math.sin(elapsedTime * 12) * 3.5;
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Protection Bubble Shield (15s)
      if (isProtected) {
        const bGrad = ctx.createRadialGradient(0, 0, 20, 0, 0, 54);
        bGrad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
        bGrad.addColorStop(0.75, 'rgba(56, 189, 248, 0.22)');
        bGrad.addColorStop(1, 'rgba(186, 230, 253, 0.72)');
        ctx.fillStyle = bGrad;
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, 54, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Dotted aim guide line
      ctx.save();
      ctx.rotate(canvasRot);
      ctx.strokeStyle =
        isSuper || isOverdrive ? 'rgba(253, 224, 71, 0.68)' : pal.glow.replace('0.68', '0.38');
      ctx.lineWidth = isSuper || isOverdrive ? 3.5 : 2;
      ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.moveTo(0, -84);
      ctx.lineTo(0, -210);
      ctx.stroke();
      ctx.restore();

      // Cannon Barrel Geometry differentiated across Levels 1..6
      ctx.save();
      ctx.rotate(canvasRot);
      ctx.translate(0, recoilDist);

      const barrelW = 24 + visualLevel * 5.2;
      const barrelH = 68 + visualLevel * 7.5;

      // Level 5 & 6 rear radiator wings
      if (visualLevel >= 5) {
        ctx.fillStyle = visualLevel === 6 ? '#facc15' : '#38bdf8';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-barrelW / 2, -barrelH * 0.2);
        ctx.lineTo(-barrelW / 2 - 13, -barrelH * 0.42);
        ctx.lineTo(-barrelW / 2 - 9, -barrelH * 0.72);
        ctx.lineTo(-barrelW / 2, -barrelH * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(barrelW / 2, -barrelH * 0.2);
        ctx.lineTo(barrelW / 2 + 13, -barrelH * 0.42);
        ctx.lineTo(barrelW / 2 + 9, -barrelH * 0.72);
        ctx.lineTo(barrelW / 2, -barrelH * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Barrel metallic gradient per tier
      const bGrad = ctx.createLinearGradient(-barrelW / 2, 0, barrelW / 2, 0);
      if (visualLevel >= 6 || isOverdrive) {
        bGrad.addColorStop(0, '#7c2d12');
        bGrad.addColorStop(0.22, '#fef08a');
        bGrad.addColorStop(0.5, '#f59e0b');
        bGrad.addColorStop(0.78, '#fef08a');
        bGrad.addColorStop(1, '#7c2d12');
      } else if (visualLevel === 5) {
        bGrad.addColorStop(0, '#1e3a8a');
        bGrad.addColorStop(0.3, '#bae6fd');
        bGrad.addColorStop(0.6, '#0284c7');
        bGrad.addColorStop(1, '#172554');
      } else if (visualLevel === 4) {
        bGrad.addColorStop(0, '#581c87');
        bGrad.addColorStop(0.3, '#f5d0fe');
        bGrad.addColorStop(0.58, '#a855f7');
        bGrad.addColorStop(1, '#3b0764');
      } else if (visualLevel === 3) {
        bGrad.addColorStop(0, '#14532d');
        bGrad.addColorStop(0.3, '#bbf7d0');
        bGrad.addColorStop(0.6, '#16a34a');
        bGrad.addColorStop(1, '#052e16');
      } else {
        bGrad.addColorStop(0, '#5a3207');
        bGrad.addColorStop(0.28, '#fde68a');
        bGrad.addColorStop(0.55, '#d97706');
        bGrad.addColorStop(1, '#451a03');
      }

      ctx.fillStyle = bGrad;
      ctx.strokeStyle =
        visualLevel >= 5 || isSuper || isOverdrive ? '#fef08a' : '#fffbeb';
      ctx.lineWidth = visualLevel >= 4 ? 2.5 : 2.0;
      ctx.beginPath();
      ctx.roundRect(-barrelW / 2, -barrelH, barrelW, barrelH + 12, 7);
      ctx.fill();
      ctx.stroke();

      // Team stripe / Twin rail detail for Lv2+
      if (visualLevel === 2) {
        ctx.fillStyle = pal.primary;
        ctx.fillRect(-barrelW * 0.34, -barrelH + 14, barrelW * 0.22, barrelH - 24);
        ctx.fillRect(barrelW * 0.12, -barrelH + 14, barrelW * 0.22, barrelH - 24);
      } else {
        ctx.fillStyle = isSuper || isOverdrive ? '#fef08a' : pal.primary;
        ctx.fillRect(-barrelW * 0.24, -barrelH + 12, barrelW * 0.48, barrelH - 22);
      }

      // Lv 3-4 armored side stabilizers
      if (visualLevel >= 3) {
        ctx.fillStyle = visualLevel >= 4 ? '#fde047' : '#cbd5e1';
        ctx.fillRect(-barrelW / 2 - 5, -barrelH * 0.65, 5, 22);
        ctx.fillRect(barrelW / 2, -barrelH * 0.65, 5, 22);
      }

      // Lv 6 triple muzzle crown prongs
      if (visualLevel >= 6) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-barrelW * 0.45, -barrelH - 8, 6, 10);
        ctx.fillRect(-3, -barrelH - 11, 6, 12);
        ctx.fillRect(barrelW * 0.45 - 6, -barrelH - 8, 6, 10);
      }

      // Metallic muzzle & center bands
      ctx.fillStyle = visualLevel >= 5 ? '#fef08a' : '#fff3bf';
      ctx.fillRect(-barrelW / 2 - 3, -barrelH, barrelW + 6, 10);
      ctx.fillRect(-barrelW / 2 - 2, -barrelH * 0.48, barrelW + 4, 7);
      if (visualLevel >= 4) {
        ctx.fillRect(-barrelW / 2 - 2, -barrelH * 0.74, barrelW + 4, 5);
      }
      ctx.restore();

      // Turret pivot collar dome
      const domeGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, 26);
      domeGrad.addColorStop(0, '#fef08a');
      domeGrad.addColorStop(0.55, pal.primary);
      domeGrad.addColorStop(1, '#2e1065');
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = isOwn ? '#ffffff' : isOverdrive ? '#fb923c' : '#fde047';
      ctx.lineWidth = isOwn ? 3 : 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Level label directly on dome collar
      ctx.fillStyle = '#fffbeb';
      ctx.font = '900 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isOverdrive ? 'MAX' : 'L' + team.weaponLevel, 0, 1);

      // Mermaid Quiz Priority Crown Badge
      if (hasQuizPriority) {
        const py = team.edge === 'top' ? 32 : -36;
        ctx.fillStyle = 'rgba(134, 25, 143, 0.92)';
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-30, py - 9, 60, 18, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 10px sans-serif';
        ctx.fillText('👑 ×2 QUIZ', 0, py + 0.5);
      }

      // Stun visual lock badge
      if (isStunned) {
        const pulse = 1 + Math.sin(elapsedTime * 16) * 0.08;
        ctx.save();
        ctx.scale(pulse, pulse);
        ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-42, team.edge === 'top' ? 32 : -54, 84, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef2f2';
        ctx.font = '900 11px sans-serif';
        ctx.fillText('CHOÁNG ' + Math.ceil(team.stunTimer) + 's', 0, team.edge === 'top' ? 43 : -43);
        ctx.restore();
      }

      ctx.restore();
    }

    ctx.restore();
  }
}
