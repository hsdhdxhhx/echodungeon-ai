/**
 * EchoDungeon AI — Crisp Retro-Neon HTML5 2D Canvas Renderer & Mini-Map
 */

import { TILE } from './game-engine.js';

export class DungeonRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.mmCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    this.tileSize = 34;
    this.camX = 0;
    this.camY = 0;
    this.camInit = false;
    this.shake = 0;

    this.particles = [];
    this.floatingTexts = [];
    this.effects = []; // slash arcs, dash trails, pulse rings, projectiles
    this.hoverTile = null;
    this.dashAimMode = false;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(260, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = rect.width;
    this.viewH = rect.height;
  }

  screenToTile(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = sx + this.camX;
    const wy = sy + this.camY;
    return {
      x: Math.floor(wx / this.tileSize),
      y: Math.floor(wy / this.tileSize),
    };
  }

  ingestEvents(events, audio) {
    const ts = this.tileSize;
    for (const ev of events) {
      if (ev.type === 'step') {
        audio?.playStep();
      } else if (ev.type === 'hit') {
        const px = (ev.x + 0.5) * ts;
        const py = (ev.y + 0.5) * ts;
        this.spawnBurst(px, py, ev.color || '#38bdf8', ev.crit ? 18 : 10);
        this.floatingTexts.push({
          x: px,
          y: py - 8,
          vy: -34,
          text: `${ev.crit ? 'CRIT ' : ''}${ev.flank ? 'FLANK ' : ''}-${ev.damage}`,
          color: ev.color || '#f43f5e',
          life: 0.95,
          maxLife: 0.95,
        });
        if (ev.target === 'hero') {
          this.shake = Math.max(this.shake, 7);
          audio?.playHeroHurt();
        } else {
          this.shake = Math.max(this.shake, ev.crit ? 6 : 3);
          audio?.playHit(ev.crit);
        }
      } else if (ev.type === 'death') {
        this.spawnBurst((ev.x + 0.5) * ts, (ev.y + 0.5) * ts, ev.color || '#f43f5e', 26);
        this.shake = Math.max(this.shake, 5);
      } else if (ev.type === 'pickup' || ev.type === 'shrine' || ev.type === 'float_text') {
        const px = (ev.x + 0.5) * ts;
        const py = (ev.y + 0.5) * ts;
        if (ev.type !== 'float_text') {
          this.spawnBurst(px, py, ev.color || '#22d3ee', 16);
          audio?.playPickup();
        }
        this.floatingTexts.push({
          x: px,
          y: py - 10,
          vy: -28,
          text: ev.text,
          color: ev.color || '#22d3ee',
          life: 1.1,
          maxLife: 1.1,
        });
      } else if (ev.type === 'level_up') {
        const px = (ev.x + 0.5) * ts;
        const py = (ev.y + 0.5) * ts;
        this.spawnBurst(px, py, '#facc15', 30);
        this.floatingTexts.push({
          x: px,
          y: py - 14,
          vy: -32,
          text: 'LEVEL UP!',
          color: '#facc15',
          life: 1.3,
          maxLife: 1.3,
        });
        audio?.playVictory();
      } else if (ev.type === 'ability_slash') {
        this.effects.push({
          kind: 'slash',
          x: (ev.x + 0.5) * ts,
          y: (ev.y + 0.5) * ts,
          life: 0.28,
          maxLife: 0.28,
          color: '#38bdf8',
        });
        this.shake = Math.max(this.shake, 5);
        audio?.playSlash();
      } else if (ev.type === 'ability_dash' || ev.type === 'enemy_lunge') {
        this.effects.push({
          kind: 'beam',
          x1: (ev.fromX + 0.5) * ts,
          y1: (ev.fromY + 0.5) * ts,
          x2: (ev.toX + 0.5) * ts,
          y2: (ev.toY + 0.5) * ts,
          life: 0.3,
          maxLife: 0.3,
          color: ev.color || '#a855f7',
        });
        this.spawnBurst((ev.toX + 0.5) * ts, (ev.toY + 0.5) * ts, ev.color || '#a855f7', 14);
        if (ev.type === 'ability_dash') audio?.playDash();
      } else if (ev.type === 'ability_pulse') {
        this.effects.push({
          kind: 'ring',
          x: (ev.x + 0.5) * ts,
          y: (ev.y + 0.5) * ts,
          maxRadius: (ev.radius + 0.5) * ts,
          life: 0.42,
          maxLife: 0.42,
          color: ev.color || '#f59e0b',
        });
        this.shake = Math.max(this.shake, 6);
        audio?.playPulse();
      } else if (ev.type === 'projectile') {
        this.effects.push({
          kind: 'beam',
          x1: (ev.fromX + 0.5) * ts,
          y1: (ev.fromY + 0.5) * ts,
          x2: (ev.toX + 0.5) * ts,
          y2: (ev.toY + 0.5) * ts,
          life: 0.22,
          maxLife: 0.22,
          color: ev.color || '#eab308',
        });
      } else if (ev.type === 'floor_change') {
        this.camInit = false;
        audio?.playFloorChange();
      } else if (ev.type === 'gameover') {
        this.shake = 12;
        audio?.playGameOver();
      } else if (ev.type === 'victory') {
        audio?.playVictory();
      }
    }
  }

  spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * 115;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2 + Math.random() * 3,
        color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
      });
    }
  }

  render(state, dt, timeSec) {
    const ctx = this.ctx;
    const ts = this.tileSize;
    const { map, hero } = state;

    // Smooth camera centered on hero
    const targetCamX = (hero.x + 0.5) * ts - this.viewW / 2;
    const targetCamY = (hero.y + 0.5) * ts - this.viewH / 2;
    if (!this.camInit) {
      this.camX = targetCamX;
      this.camY = targetCamY;
      this.camInit = true;
    } else {
      const lerp = Math.min(1, dt * 10);
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shake > 0.1) {
      shakeX = (Math.random() - 0.5) * this.shake * 2;
      shakeY = (Math.random() - 0.5) * this.shake * 2;
      this.shake *= Math.pow(0.05, dt);
    } else {
      this.shake = 0;
    }

    // Clear background
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    ctx.save();
    ctx.translate(Math.round(-this.camX + shakeX), Math.round(-this.camY + shakeY));

    const startCol = Math.max(0, Math.floor(this.camX / ts) - 1);
    const endCol = Math.min(map.width - 1, Math.ceil((this.camX + this.viewW) / ts) + 1);
    const startRow = Math.max(0, Math.floor(this.camY / ts) - 1);
    const endRow = Math.min(map.height - 1, Math.ceil((this.camY + this.viewH) / ts) + 1);

    const bossAlive = map.enemies.some((e) => e.type === 'boss' && e.hp > 0);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);

    // 1. Render Dungeon Tiles
    for (let y = startRow; y <= endRow; y++) {
      for (let x = startCol; x <= endCol; x++) {
        const explored = map.explored[y][x];
        if (!explored) continue;
        const visible = map.visible[y][x];
        const tile = map.grid[y][x];
        const px = x * ts;
        const py = y * ts;

        if (tile === TILE.WALL) {
          ctx.fillStyle = visible ? '#111a33' : '#090e1d';
          ctx.fillRect(px, py, ts, ts);
          ctx.strokeStyle = visible ? '#1e325c' : '#11192e';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 1, py + 1, ts - 2, ts - 2);
          if (visible) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
            ctx.fillRect(px + 3, py + 3, ts - 6, 4);
          }
          continue;
        }

        // Floor / Corridor / Boss Floor
        if (tile === TILE.BOSS_FLOOR) {
          ctx.fillStyle = visible ? '#1d1025' : '#0f0915';
        } else if (tile === TILE.CORRIDOR) {
          ctx.fillStyle = visible ? '#0d1528' : '#080c18';
        } else {
          ctx.fillStyle = visible ? '#0f1930' : '#080d1a';
        }
        ctx.fillRect(px, py, ts, ts);

        // Subtle neon grid lines
        ctx.strokeStyle = visible
          ? tile === TILE.BOSS_FLOOR
            ? 'rgba(244, 63, 94, 0.18)'
            : 'rgba(56, 189, 248, 0.1)'
          : 'rgba(30, 41, 59, 0.15)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);

        // Special tile features
        if (tile === TILE.STAIRS_DOWN) {
          ctx.save();
          ctx.strokeStyle = bossAlive ? '#f43f5e' : '#22d3ee';
          ctx.lineWidth = 2;
          ctx.shadowColor = bossAlive ? '#f43f5e' : '#22d3ee';
          ctx.shadowBlur = visible ? 10 + pulse * 6 : 0;
          ctx.strokeRect(px + 5, py + 5, ts - 10, ts - 10);
          ctx.strokeRect(px + 10, py + 10, ts - 20, ts - 20);
          ctx.fillStyle = bossAlive ? 'rgba(244, 63, 94, 0.25)' : 'rgba(34, 211, 238, 0.25)';
          ctx.fillRect(px + 10, py + 10, ts - 20, ts - 20);
          ctx.restore();
        } else if (tile === TILE.SHRINE) {
          ctx.save();
          const active = !map.shrineUsed;
          ctx.fillStyle = active ? '#22d3ee' : '#475569';
          ctx.shadowColor = '#22d3ee';
          ctx.shadowBlur = active && visible ? 12 + pulse * 6 : 0;
          ctx.beginPath();
          ctx.moveTo(px + ts / 2, py + 5);
          ctx.lineTo(px + ts - 6, py + ts / 2);
          ctx.lineTo(px + ts / 2, py + ts - 5);
          ctx.lineTo(px + 6, py + ts / 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (tile === TILE.TRAP_SPIKE || tile === TILE.TRAP_PULSE) {
          const trap = map.traps.find((t) => t.x === x && t.y === y);
          if (trap && visible) {
            ctx.save();
            ctx.strokeStyle = trap.armed
              ? tile === TILE.TRAP_SPIKE
                ? '#f97316'
                : '#eab308'
              : '#334155';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(px + 8, py + 8);
            ctx.lineTo(px + ts - 8, py + ts - 8);
            ctx.moveTo(px + ts - 8, py + 8);
            ctx.lineTo(px + 8, py + ts - 8);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    // 2. Render Items (only on visible tiles)
    for (const item of map.items) {
      if (!map.visible[item.y][item.x]) continue;
      const cx = (item.x + 0.5) * ts;
      const cy = (item.y + 0.5) * ts;
      ctx.save();
      if (item.kind === 'heal') {
        ctx.fillStyle = '#22c55e';
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 10;
        ctx.fillRect(cx - 3, cy - 8, 6, 16);
        ctx.fillRect(cx - 8, cy - 3, 16, 6);
      } else if (item.kind === 'energy') {
        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, 6 + pulse * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = item.relic.color || '#facc15';
        ctx.shadowColor = item.relic.color || '#facc15';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 + timeSec;
          const r = i % 2 === 0 ? 9 : 5;
          const rx = cx + Math.cos(a) * r;
          const ry = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Hover Tile Highlight & Dash Aim Preview
    if (this.hoverTile) {
      const { x, y } = this.hoverTile;
      if (x >= 0 && y >= 0 && x < map.width && y < map.height && map.explored[y][x]) {
        ctx.save();
        ctx.strokeStyle = this.dashAimMode ? '#a855f7' : 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
        ctx.restore();
      }
    }

    // 4. Render Enemies (only on visible tiles)
    for (const enemy of map.enemies) {
      if (enemy.hp <= 0) continue;
      if (!map.visible[enemy.y][enemy.x]) continue;

      const cx = (enemy.x + 0.5) * ts;
      const cy = (enemy.y + 0.5) * ts;

      // Boss Echo Nova telegraph warning ring
      if (enemy.type === 'boss' && enemy.bossChargeReady) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 113, 133, ${0.55 + pulse * 0.45})`;
        ctx.fillStyle = 'rgba(251, 113, 133, 0.14)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = enemy.color;
      ctx.shadowColor = enemy.color;
      ctx.shadowBlur = enemy.type === 'boss' ? 18 : 10;

      if (enemy.type === 'flanker') {
        // Sharp diamond blade
        ctx.beginPath();
        ctx.moveTo(cx, cy - 11);
        ctx.lineTo(cx + 10, cy);
        ctx.lineTo(cx, cy + 11);
        ctx.lineTo(cx - 10, cy);
        ctx.closePath();
        ctx.fill();
      } else if (enemy.type === 'shieldbearer') {
        // Heavy octagon bastion
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const rx = cx + Math.cos(a) * 11;
          const ry = cy + Math.sin(a) * 11;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fill();
        if (enemy.fortified) {
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      } else if (enemy.type === 'stalker') {
        // Forward-pointing stealth chevron
        ctx.beginPath();
        ctx.moveTo(cx, cy - 12);
        ctx.lineTo(cx + 11, cy + 9);
        ctx.lineTo(cx, cy + 4);
        ctx.lineTo(cx - 11, cy + 9);
        ctx.closePath();
        ctx.fill();
      } else if (enemy.type === 'weaver') {
        // Orbiting tri-orb
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          const a = timeSec * 3 + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Boss crowned core
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 15 + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Stun ring
      if (enemy.stunTurns > 0) {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Enemy HP bar
      const bw = enemy.type === 'boss' ? 30 : 24;
      const bh = 4;
      const bx = cx - bw / 2;
      const by = cy - 18;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = enemy.type === 'boss' ? '#fb7185' : '#f43f5e';
      ctx.fillRect(bx, by, Math.max(0, (enemy.hp / enemy.maxHp) * bw), bh);
    }

    // 5. Render Hero
    {
      const hx = (hero.x + 0.5) * ts;
      const hy = (hero.y + 0.5) * ts;
      ctx.save();
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(hx, hy, 11, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright core
      ctx.fillStyle = '#ecfeff';
      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, Math.PI * 2);
      ctx.fill();

      // Facing indicator chevron
      const fx = hero.facing?.x ?? 1;
      const fy = hero.facing?.y ?? 0;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(hx + fx * 12, hy + fy * 12, 3, 0, Math.PI * 2);
      ctx.fill();

      if (hero.snareTurns > 0) {
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Render Visual Effects (slash arcs, dash beams, chrono rings)
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;
      if (ef.life <= 0) {
        this.effects.splice(i, 1);
        continue;
      }
      const alpha = ef.life / ef.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ef.color;
      ctx.shadowColor = ef.color;
      ctx.shadowBlur = 14;
      if (ef.kind === 'slash') {
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ts * 1.15, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.kind === 'beam') {
        ctx.lineWidth = 5 * alpha + 1;
        ctx.beginPath();
        ctx.moveTo(ef.x1, ef.y1);
        ctx.lineTo(ef.x2, ef.y2);
        ctx.stroke();
      } else if (ef.kind === 'ring') {
        const progress = 1 - alpha;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.maxRadius * progress, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Render Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // 8. Render Floating Damage / Status Numbers
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife + 0.15);
      ctx.fillStyle = '#020617';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    // 9. Render Mini-map
    this._renderMinimap(state);
  }

  _renderMinimap(state) {
    if (!this.mmCtx || !this.minimapCanvas) return;
    const ctx = this.mmCtx;
    const { map, hero } = state;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const cellW = w / map.width;
    const cellH = h / map.height;

    ctx.fillStyle = '#040712';
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (!map.explored[y][x]) continue;
        const tile = map.grid[y][x];
        if (tile === TILE.WALL) continue;

        if (tile === TILE.STAIRS_DOWN) ctx.fillStyle = '#22d3ee';
        else if (tile === TILE.SHRINE) ctx.fillStyle = map.shrineUsed ? '#475569' : '#34d399';
        else if (tile === TILE.BOSS_FLOOR) ctx.fillStyle = '#4c1d3d';
        else ctx.fillStyle = map.visible[y][x] ? '#334155' : '#1e293b';

        ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Visible enemies on minimap
    for (const e of map.enemies) {
      if (e.hp <= 0 || !map.visible[e.y][e.x]) continue;
      ctx.fillStyle = e.type === 'boss' ? '#fb7185' : '#f43f5e';
      ctx.fillRect(e.x * cellW, e.y * cellH, Math.ceil(cellW) + 1, Math.ceil(cellH) + 1);
    }

    // Hero dot
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(hero.x * cellW - 1, hero.y * cellH - 1, Math.ceil(cellW) + 2, Math.ceil(cellH) + 2);
  }
}
