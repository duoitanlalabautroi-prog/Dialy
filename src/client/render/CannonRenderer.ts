import { ARENA, TEAM_PALETTES } from '../../engine/types.ts';
import type { TeamState } from '../../engine/types.ts';

/**
 * CannonRenderer — Preserves metallic gold/bronze cannon artwork enlarged ~2x
 * for 4 teams arranged 2 on top edge (pointing down) + 2 on bottom edge (pointing up).
 */
export class CannonRenderer {
  public renderCannons(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    teams: TeamState[],
    elapsedTime: number,
    highlightTeamId: number | null = null,
    activeTeamCount: 3 | 4 = 4
  ): void {
    ctx.clearRect(0, 0, viewportW, viewportH);
    ctx.save();
    ctx.scale(viewportW / ARENA.WIDTH, viewportH / ARENA.HEIGHT);

    const limit = Math.min(teams.length, activeTeamCount);
    for (let i = 0; i < limit; i++) {
      const team = teams[i];
      const pal = TEAM_PALETTES[team.id];
      const isSuper = team.superWeaponTimer > 0;
      const isStunned = team.stunTimer > 0;
      const isProtected = team.protectionTimer > 0;
      const isOwn = highlightTeamId === team.id;
      const recoilDist = team.recoil * 12;

      // World aim angle mapped to canvas rotation where local -Y is barrel forward:
      // For bottom cannon (-PI/2): local -Y rotated by +angleOffset points UP/right.
      // For top cannon (+PI/2): local -Y rotated by (PI - angleOffset) points DOWN/right.
      const canvasRot = team.edge === 'top' ? Math.PI - team.angleOffset : team.angleOffset;

      ctx.save();
      ctx.translate(team.x, team.y);

      // Enlarged glowing base pedestal energy ring
      const baseRingR = isOwn ? 48 : 42;
      const ringGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, baseRingR);
      ringGrad.addColorStop(0, isSuper ? 'rgba(253, 224, 71, 0.85)' : pal.glow);
      ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(0, 0, baseRingR, 0, Math.PI * 2);
      ctx.fill();

      // Protection shield ring
      if (isProtected) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Dotted aim line
      ctx.save();
      ctx.rotate(canvasRot);
      ctx.strokeStyle = isSuper ? 'rgba(253, 224, 71, 0.58)' : pal.glow.replace('0.68', '0.35');
      ctx.lineWidth = isSuper ? 3.5 : 2;
      ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.moveTo(0, -82);
      ctx.lineTo(0, -195);
      ctx.stroke();
      ctx.restore();

      // Enlarged metallic gold/bronze barrel (~2x scale)
      ctx.save();
      ctx.rotate(canvasRot);
      ctx.translate(0, recoilDist);

      const barrelW = 28 + team.weaponLevel * 6;
      const barrelH = 74 + team.weaponLevel * 8;

      const bGrad = ctx.createLinearGradient(-barrelW / 2, 0, barrelW / 2, 0);
      bGrad.addColorStop(0, '#5a3207');
      bGrad.addColorStop(0.28, '#fde68a');
      bGrad.addColorStop(0.55, '#d97706');
      bGrad.addColorStop(1, '#451a03');

      ctx.fillStyle = bGrad;
      ctx.strokeStyle = team.weaponLevel === 4 || isSuper ? '#fef08a' : '#fffbeb';
      ctx.lineWidth = team.weaponLevel === 4 ? 2.6 : 2.0;
      ctx.beginPath();
      ctx.roundRect(-barrelW / 2, -barrelH, barrelW, barrelH + 12, 7);
      ctx.fill();
      ctx.stroke();

      // Team color core stripe
      ctx.fillStyle = isSuper ? '#fef08a' : pal.primary;
      ctx.fillRect(-barrelW * 0.25, -barrelH + 12, barrelW * 0.5, barrelH - 22);

      // Level 4 twin side fins
      if (team.weaponLevel === 4) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-barrelW / 2 - 5, -barrelH * 0.65, 5, 22);
        ctx.fillRect(barrelW / 2, -barrelH * 0.65, 5, 22);
      }

      // Metallic muzzle & center bands
      ctx.fillStyle = '#fff3bf';
      ctx.fillRect(-barrelW / 2 - 3, -barrelH, barrelW + 6, 10);
      ctx.fillRect(-barrelW / 2 - 2, -barrelH * 0.48, barrelW + 4, 7);
      ctx.restore();

      // Enlarged turret pivot collar dome
      const domeGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, 26);
      domeGrad.addColorStop(0, '#fef08a');
      domeGrad.addColorStop(0.55, pal.primary);
      domeGrad.addColorStop(1, '#2e1065');
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = isOwn ? '#ffffff' : '#fde047';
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
      ctx.fillText('L' + team.weaponLevel, 0, 1);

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
