/**
 * EchoDungeon AI — Core Procedural Dungeon Generator, Fog-of-War,
 * Tactical Combat Engine, Abilities, Relics, and Multi-Floor Progression.
 */

import { AIDirector, findPathAStar } from './ai-director.js';

export const TILE = {
  WALL: 0,
  FLOOR: 1,
  CORRIDOR: 2,
  STAIRS_DOWN: 3,
  SHRINE: 4,
  TRAP_SPIKE: 5,
  TRAP_PULSE: 6,
  BOSS_FLOOR: 7,
};

export const ABILITIES = {
  slash: {
    id: 'slash',
    name: 'Arc Slash',
    key: '1',
    cost: 2,
    cooldown: 2,
    desc: 'Cleaves all adjacent foes for 1.5x ATK damage.',
    color: '#38bdf8',
  },
  dash: {
    id: 'dash',
    name: 'Phase Dash',
    key: '2',
    cost: 3,
    cooldown: 3,
    desc: 'Blink up to 3 tiles in a direction, phasing through enemies & traps for phase damage.',
    color: '#a855f7',
  },
  pulse: {
    id: 'pulse',
    name: 'Chrono Pulse',
    key: '3',
    cost: 4,
    cooldown: 5,
    desc: 'Radius-3 shockwave that damages, pushes back, and stuns enemies for 2 turns.',
    color: '#f59e0b',
  },
};

export const RELICS = [
  {
    id: 'aegis_capacitor',
    name: 'Aegis Capacitor',
    desc: '+2 DEF, +12 Max HP',
    color: '#38bdf8',
    apply: (hero) => {
      hero.def += 2;
      hero.maxHp += 12;
      hero.hp = Math.min(hero.maxHp, hero.hp + 12);
    },
  },
  {
    id: 'echo_blade',
    name: 'Echo Blade',
    desc: '+4 ATK',
    color: '#f43f5e',
    apply: (hero) => {
      hero.atk += 4;
    },
  },
  {
    id: 'vampiric_coil',
    name: 'Vampiric Coil',
    desc: 'Heal +4 HP on every kill',
    color: '#ec4899',
    apply: (hero) => {
      hero.lifestealOnKill += 4;
    },
  },
  {
    id: 'overclock_core',
    name: 'Overclock Core',
    desc: '+3 Max Energy & +1 Energy regen',
    color: '#f59e0b',
    apply: (hero) => {
      hero.maxEnergy += 3;
      hero.energy = Math.min(hero.maxEnergy, hero.energy + 3);
      hero.energyRegen += 1;
    },
  },
  {
    id: 'phase_lenses',
    name: 'Phase Lenses',
    desc: '+2 Vision Range & +15% Crit Chance',
    color: '#22d3ee',
    apply: (hero) => {
      hero.vision += 2;
      hero.critChance = Math.min(0.75, hero.critChance + 0.15);
    },
  },
  {
    id: 'kinetic_boots',
    name: 'Kinetic Boots',
    desc: '+2 ATK, +1 DEF & Trap Resistance',
    color: '#34d399',
    apply: (hero) => {
      hero.atk += 2;
      hero.def += 1;
      hero.trapResist = true;
    },
  },
];

export const ENEMY_ARCHETYPES = {
  flanker: {
    type: 'flanker',
    name: 'Neon Flanker',
    hp: 20,
    atk: 6,
    def: 1,
    vision: 7,
    xp: 22,
    color: '#f43f5e',
    role: 'Encircles opposite allies for +40% flank damage',
  },
  shieldbearer: {
    type: 'shieldbearer',
    name: 'Aegis Shieldbearer',
    hp: 32,
    atk: 5,
    def: 4,
    vision: 6,
    xp: 28,
    color: '#38bdf8',
    role: 'High armor phalanx blocker that fortifies lanes',
  },
  stalker: {
    type: 'stalker',
    name: 'Phase Stalker',
    hp: 18,
    atk: 7,
    def: 1,
    vision: 8,
    xp: 26,
    color: '#a855f7',
    role: 'Closes distance with 2-tile Shadow Lunge',
  },
  weaver: {
    type: 'weaver',
    name: 'Chrono Weaver',
    hp: 17,
    atk: 6,
    def: 1,
    vision: 8,
    xp: 25,
    color: '#eab308',
    role: 'Mid-range disruptor that kites and fires snare bolts',
  },
  boss: {
    type: 'boss',
    name: 'Echo Warden',
    hp: 68,
    atk: 10,
    def: 3,
    vision: 9,
    xp: 90,
    color: '#fb7185',
    role: 'Floor Boss with telegraphed Echo Nova & Phase Lance',
  },
};

export function hashSeed(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr ?? 'ECHO-2027');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isTileWalkable(tile) {
  return tile !== TILE.WALL;
}

/**
 * BFS reachability check between two points on a 2D tile grid.
 */
export function isReachableBFS(grid, start, goal) {
  const height = grid.length;
  const width = grid[0].length;
  if (!start || !goal) return false;
  if (!isTileWalkable(grid[start.y][start.x]) || !isTileWalkable(grid[goal.y][goal.x])) {
    return false;
  }

  const visited = new Uint8Array(width * height);
  const queue = [{ x: start.x, y: start.y }];
  visited[start.y * width + start.x] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) return true;

    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const idx = ny * width + nx;
      if (visited[idx]) continue;
      if (!isTileWalkable(grid[ny][nx])) continue;
      visited[idx] = 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

/**
 * Bresenham line-of-sight check on the dungeon grid.
 */
export function hasLineOfSightGrid(grid, x0, y0, x1, y1) {
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (cx === x1 && cy === y1) return true;
    if (!(cx === x0 && cy === y0) && grid[cy]?.[cx] === TILE.WALL) {
      return false;
    }
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

/**
 * Procedural Dungeon Floor Generator (seeded, guaranteed connected).
 */
export function generateFloor({ width = 36, height = 24, floor = 1, seed = 'ECHO-2027', director = null }) {
  const rng = createRng(hashSeed(`${seed}:floor:${floor}`));
  const grid = Array.from({ length: height }, () => Array(width).fill(TILE.WALL));
  const rooms = [];

  const targetRooms = Math.min(9, 6 + Math.floor(floor / 2));
  const maxAttempts = 80;

  for (let attempt = 0; attempt < maxAttempts && rooms.length < targetRooms; attempt++) {
    const rw = 4 + Math.floor(rng() * 5); // 4..8
    const rh = 4 + Math.floor(rng() * 4); // 4..7
    const rx = 1 + Math.floor(rng() * (width - rw - 2));
    const ry = 1 + Math.floor(rng() * (height - rh - 2));

    const candidate = {
      id: rooms.length,
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      cx: Math.floor(rx + rw / 2),
      cy: Math.floor(ry + rh / 2),
      type: 'combat',
      visited: false,
    };

    const overlaps = rooms.some(
      (r) =>
        candidate.x <= r.x + r.w + 1 &&
        candidate.x + candidate.w + 1 >= r.x &&
        candidate.y <= r.y + r.h + 1 &&
        candidate.y + candidate.h + 1 >= r.y
    );

    if (!overlaps) {
      rooms.push(candidate);
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          grid[y][x] = TILE.FLOOR;
        }
      }
    }
  }

  // Fallback guaranteed rooms if random packing was unusually sparse
  if (rooms.length < 2) {
    const r1 = { id: 0, x: 2, y: 2, w: 6, h: 5, cx: 5, cy: 4, type: 'start', visited: false };
    const r2 = { id: 1, x: width - 9, y: height - 8, w: 6, h: 5, cx: width - 6, cy: height - 5, type: 'boss', visited: false };
    rooms.length = 0;
    rooms.push(r1, r2);
    for (const r of rooms) {
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          grid[y][x] = TILE.FLOOR;
        }
      }
    }
  }

  // Sort rooms left-to-right so Start -> Boss progression feels spatial
  rooms.sort((a, b) => a.cx - b.cx);
  rooms.forEach((r, idx) => (r.id = idx));

  const startRoom = rooms[0];
  startRoom.type = 'start';
  startRoom.visited = true;

  const bossRoom = rooms[rooms.length - 1];
  bossRoom.type = 'boss';
  for (let y = bossRoom.y; y < bossRoom.y + bossRoom.h; y++) {
    for (let x = bossRoom.x; x < bossRoom.x + bossRoom.w; x++) {
      grid[y][x] = TILE.BOSS_FLOOR;
    }
  }

  let shrineRoom = null;
  if (rooms.length >= 3) {
    const midIdx = Math.floor(rooms.length / 2);
    shrineRoom = rooms[midIdx];
    shrineRoom.type = 'shrine';
  }

  // Carve corridors connecting sequential rooms + 1-2 extra loop corridors for tactical flanking
  const carveCorridor = (x1, y1, x2, y2) => {
    let cx = x1;
    let cy = y1;
    const horizFirst = rng() < 0.5;
    const carveTile = (x, y) => {
      if (grid[y][x] === TILE.WALL) grid[y][x] = TILE.CORRIDOR;
    };
    if (horizFirst) {
      while (cx !== x2) {
        carveTile(cx, cy);
        cx += cx < x2 ? 1 : -1;
      }
      while (cy !== y2) {
        carveTile(cx, cy);
        cy += cy < y2 ? 1 : -1;
      }
    } else {
      while (cy !== y2) {
        carveTile(cx, cy);
        cy += cy < y2 ? 1 : -1;
      }
      while (cx !== x2) {
        carveTile(cx, cy);
        cx += cx < x2 ? 1 : -1;
      }
    }
    carveTile(x2, y2);
  };

  for (let i = 0; i < rooms.length - 1; i++) {
    carveCorridor(rooms[i].cx, rooms[i].cy, rooms[i + 1].cx, rooms[i + 1].cy);
  }
  if (rooms.length >= 4) {
    carveCorridor(rooms[0].cx, rooms[0].cy, rooms[2].cx, rooms[2].cy);
    carveCorridor(rooms[1].cx, rooms[1].cy, rooms[rooms.length - 1].cx, rooms[rooms.length - 1].cy);
  }

  const startPos = { x: startRoom.cx, y: startRoom.cy };
  const stairsPos = { x: bossRoom.cx, y: bossRoom.cy };
  grid[stairsPos.y][stairsPos.x] = TILE.STAIRS_DOWN;

  let shrinePos = null;
  if (shrineRoom) {
    shrinePos = { x: shrineRoom.cx, y: shrineRoom.cy };
    grid[shrinePos.y][shrinePos.x] = TILE.SHRINE;
  }

  // Place traps in corridors & combat rooms (avoiding start & stairs)
  const traps = [];
  const trapCount = 4 + floor * 2;
  for (let t = 0; t < trapCount; t++) {
    const room = rooms[1 + Math.floor(rng() * Math.max(1, rooms.length - 1))];
    const tx = room.x + Math.floor(rng() * room.w);
    const ty = room.y + Math.floor(rng() * room.h);
    if ((tx === startPos.x && ty === startPos.y) || (tx === stairsPos.x && ty === stairsPos.y)) continue;
    if (shrinePos && tx === shrinePos.x && ty === shrinePos.y) continue;
    if (grid[ty][tx] === TILE.FLOOR) {
      const trapType = rng() < 0.6 ? TILE.TRAP_SPIKE : TILE.TRAP_PULSE;
      grid[ty][tx] = trapType;
      traps.push({ x: tx, y: ty, type: trapType, armed: true });
    }
  }

  // Spawn items (heals, energy cells, relics) weighted by AI Director
  const items = [];
  const occupied = new Set([`${startPos.x},${startPos.y}`, `${stairsPos.x},${stairsPos.y}`]);
  if (shrinePos) occupied.add(`${shrinePos.x},${shrinePos.y}`);

  const itemCount = 3 + Math.min(3, Math.floor(floor / 2));
  for (let i = 0; i < itemCount; i++) {
    const room = rooms[Math.min(rooms.length - 1, 1 + (i % Math.max(1, rooms.length - 1)))];
    for (let tries = 0; tries < 10; tries++) {
      const ix = room.x + Math.floor(rng() * room.w);
      const iy = room.y + Math.floor(rng() * room.h);
      const k = `${ix},${iy}`;
      if (occupied.has(k) || grid[iy][ix] === TILE.TRAP_SPIKE || grid[iy][ix] === TILE.TRAP_PULSE) continue;
      occupied.add(k);
      const category = director ? director.pickLootCategory(rng) : i === 0 ? 'relic' : 'heal';
      if (category === 'relic') {
        const relic = RELICS[Math.floor(rng() * RELICS.length)];
        items.push({ id: `item_${floor}_${i}`, x: ix, y: iy, kind: 'relic', relic });
      } else if (category === 'energy') {
        items.push({ id: `item_${floor}_${i}`, x: ix, y: iy, kind: 'energy', amount: 5 });
      } else {
        items.push({ id: `item_${floor}_${i}`, x: ix, y: iy, kind: 'heal', amount: 22 + floor * 4 });
      }
      break;
    }
  }

  // Spawn enemies weighted by AI Director
  const enemies = [];
  let enemyIdCounter = 1;
  const scaleFactor = 1 + (floor - 1) * 0.22;

  for (const room of rooms) {
    if (room.type === 'start') continue;

    if (room.type === 'boss') {
      // Spawn Floor Boss near stairs
      const bossSpec = ENEMY_ARCHETYPES.boss;
      const bx = Math.min(room.x + room.w - 1, Math.max(room.x, stairsPos.x - 1));
      const by = stairsPos.y;
      occupied.add(`${bx},${by}`);
      const bossTitles = ['Echo Warden', 'Chrono Arbiter', 'Neon Sovereign', 'Director Prime'];
      enemies.push({
        id: `enemy_${floor}_${enemyIdCounter++}`,
        type: 'boss',
        name: `${bossTitles[(floor - 1) % bossTitles.length]} Mk.${floor}`,
        x: bx,
        y: by,
        hp: Math.round(bossSpec.hp * scaleFactor),
        maxHp: Math.round(bossSpec.hp * scaleFactor),
        atk: Math.round(bossSpec.atk * (1 + (floor - 1) * 0.16)),
        def: bossSpec.def + Math.floor(floor / 2),
        vision: bossSpec.vision,
        xp: bossSpec.xp + floor * 20,
        color: bossSpec.color,
        stunTurns: 0,
        fortified: false,
        alerted: false,
        cooldown: 0,
        turnCounter: 0,
        bossChargeReady: false,
        lastReason: 'Guarding the Echo Vault',
      });
      continue;
    }

    const count = room.type === 'shrine' ? 1 : 2 + (rng() < 0.45 ? 1 : 0);
    for (let c = 0; c < count; c++) {
      for (let tries = 0; tries < 12; tries++) {
        const ex = room.x + Math.floor(rng() * room.w);
        const ey = room.y + Math.floor(rng() * room.h);
        const k = `${ex},${ey}`;
        if (occupied.has(k)) continue;
        occupied.add(k);

        const archKey = director ? director.pickEnemyArchetype(rng) : ['flanker', 'shieldbearer', 'stalker', 'weaver'][c % 4];
        const spec = ENEMY_ARCHETYPES[archKey] || ENEMY_ARCHETYPES.flanker;
        enemies.push({
          id: `enemy_${floor}_${enemyIdCounter++}`,
          type: spec.type,
          name: spec.name,
          x: ex,
          y: ey,
          hp: Math.round(spec.hp * scaleFactor),
          maxHp: Math.round(spec.hp * scaleFactor),
          atk: Math.round(spec.atk * (1 + (floor - 1) * 0.15)),
          def: spec.def + Math.floor((floor - 1) / 2),
          vision: spec.vision,
          xp: spec.xp + floor * 4,
          color: spec.color,
          stunTurns: 0,
          fortified: false,
          alerted: false,
          cooldown: 0,
          turnCounter: 0,
          lastReason: 'Awaiting Director orders',
        });
        break;
      }
    }
  }

  // Final connectivity guarantee (should always be true, but enforce safety)
  if (!isReachableBFS(grid, startPos, stairsPos)) {
    carveCorridor(startPos.x, startPos.y, stairsPos.x, stairsPos.y);
  }

  return {
    width,
    height,
    floor,
    grid,
    rooms,
    startPos,
    stairsPos,
    shrinePos,
    shrineUsed: false,
    traps,
    items,
    enemies,
    visible: Array.from({ length: height }, () => new Uint8Array(width)),
    explored: Array.from({ length: height }, () => new Uint8Array(width)),
  };
}

/**
 * Main Game Engine Controller
 */
export class GameEngine {
  constructor({ seed = 'ECHO-2027', width = 36, height = 24 } = {}) {
    this.width = width;
    this.height = height;
    this.director = new AIDirector();
    this.events = [];
    this.logs = [];
    this.newGame(seed);
  }

  newGame(seed = 'ECHO-2027') {
    this.seed = String(seed || 'ECHO-2027').trim() || 'ECHO-2027';
    this.rng = createRng(hashSeed(`${this.seed}:runtime`));
    this.director.reset();
    this.events = [];
    this.logs = [];
    this.turn = 0;
    this.score = 0;
    this.kills = 0;
    this.status = 'playing'; // 'playing' | 'gameover' | 'victory'
    this.targetFloorVictory = 4;
    this.bossTauntedFloor = 0;

    this.hero = {
      x: 0,
      y: 0,
      facing: { x: 1, y: 0 },
      hp: 85,
      maxHp: 85,
      energy: 10,
      maxEnergy: 10,
      energyRegen: 1,
      atk: 11,
      def: 2,
      level: 1,
      xp: 0,
      xpToNext: 65,
      vision: 7,
      critChance: 0.12,
      lifestealOnKill: 0,
      trapResist: false,
      snareTurns: 0,
      relics: [],
      cooldowns: { slash: 0, dash: 0, pulse: 0 },
    };

    this._loadFloor(1);
    this.addLog('Welcome to EchoDungeon AI. Descend to Floor 4 and defeat Director Prime.', 'system');
  }

  _loadFloor(floorNum) {
    this.floor = floorNum;
    this.map = generateFloor({
      width: this.width,
      height: this.height,
      floor: floorNum,
      seed: this.seed,
      director: this.director,
    });
    this.hero.x = this.map.startPos.x;
    this.hero.y = this.map.startPos.y;
    this.hero.snareTurns = 0;
    this.updateVisibility();

    const narration = this.director.generateRoomNarration({
      floor: floorNum,
      roomType: 'start',
      rng: this.rng,
    });
    this.addLog(narration, 'narrator');
    this.pushEvent({ type: 'floor_change', floor: floorNum });
  }

  pushEvent(ev) {
    this.events.push(ev);
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  addLog(text, kind = 'info') {
    this.logs.unshift({ turn: this.turn, text, kind, id: `${this.turn}_${this.logs.length}` });
    if (this.logs.length > 40) this.logs.pop();
  }

  updateVisibility() {
    const { width, height, grid, visible, explored } = this.map;
    for (let y = 0; y < height; y++) {
      visible[y].fill(0);
    }

    const r = this.hero.vision;
    const minX = Math.max(0, this.hero.x - r);
    const maxX = Math.min(width - 1, this.hero.x + r);
    const minY = Math.max(0, this.hero.y - r);
    const maxY = Math.min(height - 1, this.hero.y + r);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const distSq = (x - this.hero.x) ** 2 + (y - this.hero.y) ** 2;
        if (distSq <= r * r + 1) {
          if (hasLineOfSightGrid(grid, this.hero.x, this.hero.y, x, y)) {
            visible[y][x] = 1;
            explored[y][x] = 1;
          }
        }
      }
    }

    // Check if hero entered a newly visited room for dynamic room narration
    const curRoom = this.getRoomAt(this.hero.x, this.hero.y);
    if (curRoom && !curRoom.visited) {
      curRoom.visited = true;
      const line = this.director.generateRoomNarration({
        floor: this.floor,
        roomType: curRoom.type,
        rng: this.rng,
      });
      this.addLog(line, 'narrator');
      this.pushEvent({ type: 'room_enter', roomType: curRoom.type, text: line });

      if (curRoom.type === 'boss' && this.bossTauntedFloor !== this.floor) {
        this.bossTauntedFloor = this.floor;
        const boss = this.map.enemies.find((e) => e.type === 'boss' && e.hp > 0);
        if (boss) {
          const taunt = this.director.generateBossTaunt({ floor: this.floor, bossName: boss.name });
          this.addLog(taunt, 'boss');
          this.pushEvent({ type: 'boss_taunt', text: taunt, bossName: boss.name });
        }
      }
    }
  }

  getRoomAt(x, y) {
    return this.map.rooms.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) || null;
  }

  getEnemyAt(x, y) {
    return this.map.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y) || null;
  }

  getItemAt(x, y) {
    return this.map.items.find((it) => it.x === x && it.y === y) || null;
  }

  _nearestVisibleEnemyDist() {
    let best = null;
    for (const e of this.map.enemies) {
      if (e.hp <= 0) continue;
      if (!this.map.visible[e.y][e.x]) continue;
      const d = Math.abs(e.x - this.hero.x) + Math.abs(e.y - this.hero.y);
      if (best === null || d < best) best = d;
    }
    return best;
  }

  _countVisibleEnemies() {
    let count = 0;
    for (const e of this.map.enemies) {
      if (e.hp > 0 && this.map.visible[e.y][e.x]) count++;
    }
    return count;
  }

  /**
   * Move hero by (dx, dy) or bump-attack an enemy on that tile.
   */
  moveHero(dx, dy) {
    if (this.status !== 'playing') return { ok: false, reason: 'Game not active' };
    if (dx === 0 && dy === 0) return this.waitTurn();

    this.hero.facing = { x: Math.sign(dx), y: Math.sign(dy) };
    const nx = this.hero.x + dx;
    const ny = this.hero.y + dy;

    if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) {
      return { ok: false, reason: 'Out of bounds' };
    }
    if (!isTileWalkable(this.map.grid[ny][nx])) {
      return { ok: false, reason: 'Blocked by wall' };
    }

    const distBefore = this._nearestVisibleEnemyDist();

    // Bump attack if enemy is at target
    const targetEnemy = this.getEnemyAt(nx, ny);
    if (targetEnemy) {
      const dmg = this._heroAttackEnemy(targetEnemy, 1.0, 'Strike');
      this._finishPlayerTurn({
        actionType: 'attack',
        distBefore,
        damageDealt: dmg,
      });
      return { ok: true, action: 'attack', damage: dmg };
    }

    // Snare check (from Weaver snare bolt)
    if (this.hero.snareTurns > 0) {
      this.hero.snareTurns--;
      this.addLog('Chrono snare restricts your movement this turn! (Attack or Phase Dash to break free)', 'warn');
      this.pushEvent({ type: 'float_text', x: this.hero.x, y: this.hero.y, text: 'SNARED!', color: '#eab308' });
      this._finishPlayerTurn({ actionType: 'wait', distBefore, damageDealt: 0 });
      return { ok: true, action: 'snared' };
    }

    // Execute step
    this.hero.x = nx;
    this.hero.y = ny;
    this.pushEvent({ type: 'step', x: nx, y: ny });

    this._handleTileInteraction(nx, ny);
    this._finishPlayerTurn({ actionType: 'move', distBefore, damageDealt: 0 });
    return { ok: true, action: 'move', x: nx, y: ny };
  }

  /**
   * Click-to-move: takes 1 optimal A* step toward (tx, ty), or attacks if adjacent enemy.
   */
  moveTowardTile(tx, ty) {
    if (this.status !== 'playing') return { ok: false };
    if (tx === this.hero.x && ty === this.hero.y) {
      if (this.map.grid[ty][tx] === TILE.STAIRS_DOWN) {
        return this.descendStairs();
      }
      return this.waitTurn();
    }

    const dist = Math.abs(tx - this.hero.x) + Math.abs(ty - this.hero.y);
    if (dist === 1) {
      return this.moveHero(tx - this.hero.x, ty - this.hero.y);
    }

    const path = findPathAStar({
      start: { x: this.hero.x, y: this.hero.y },
      goal: { x: tx, y: ty },
      width: this.width,
      height: this.height,
      isWalkable: (x, y) => isTileWalkable(this.map.grid[y][x]) && !this.getEnemyAt(x, y),
      getTileCost: (x, y) => {
        const t = this.map.grid[y][x];
        return t === TILE.TRAP_SPIKE || t === TILE.TRAP_PULSE ? 5 : 1;
      },
    });

    if (path.length === 0) return { ok: false, reason: 'Unreachable' };
    const next = path[0];
    return this.moveHero(next.x - this.hero.x, next.y - this.hero.y);
  }

  waitTurn() {
    if (this.status !== 'playing') return { ok: false };
    const distBefore = this._nearestVisibleEnemyDist();
    // Waiting recovers +1 extra energy
    this.hero.energy = Math.min(this.hero.maxEnergy, this.hero.energy + 1);
    this.pushEvent({ type: 'float_text', x: this.hero.x, y: this.hero.y, text: '+1 EN', color: '#38bdf8' });
    this._finishPlayerTurn({ actionType: 'wait', distBefore, damageDealt: 0 });
    return { ok: true, action: 'wait' };
  }

  /**
   * Execute one of the 3 hero tactical abilities: 'slash' | 'dash' | 'pulse'
   */
  useAbility(abilityId, dirOverride = null) {
    if (this.status !== 'playing') return { ok: false, reason: 'Game not active' };
    const spec = ABILITIES[abilityId];
    if (!spec) return { ok: false, reason: 'Unknown ability' };
    if (this.hero.cooldowns[abilityId] > 0) {
      this.addLog(`${spec.name} is on cooldown (${this.hero.cooldowns[abilityId]}t left).`, 'warn');
      return { ok: false, reason: 'Cooldown' };
    }
    if (this.hero.energy < spec.cost) {
      this.addLog(`Not enough Energy for ${spec.name} (need ${spec.cost}).`, 'warn');
      return { ok: false, reason: 'Low energy' };
    }

    const distBefore = this._nearestVisibleEnemyDist();
    let totalDamage = 0;

    if (abilityId === 'slash') {
      this.hero.energy -= spec.cost;
      this.hero.cooldowns.slash = spec.cooldown;
      const targets = this.map.enemies.filter(
        (e) => e.hp > 0 && Math.abs(e.x - this.hero.x) <= 1 && Math.abs(e.y - this.hero.y) <= 1
      );
      this.pushEvent({ type: 'ability_slash', x: this.hero.x, y: this.hero.y });
      if (targets.length === 0) {
        this.addLog('Arc Slash cuts through empty air!', 'info');
      } else {
        for (const e of targets) {
          totalDamage += this._heroAttackEnemy(e, 1.5, 'Arc Slash');
        }
        this.addLog(`Arc Slash cleaved ${targets.length} foe(s) for ${totalDamage} total damage!`, 'combat');
      }
    } else if (abilityId === 'dash') {
      const dir = dirOverride || this.hero.facing || { x: 1, y: 0 };
      const dx = Math.sign(dir.x);
      const dy = Math.sign(dir.y);
      if (dx === 0 && dy === 0) return { ok: false, reason: 'No direction' };
      this.hero.facing = { x: dx, y: dy };

      const fromX = this.hero.x;
      const fromY = this.hero.y;
      let landX = fromX;
      let landY = fromY;
      const passedEnemies = [];

      for (let step = 1; step <= 3; step++) {
        const cx = fromX + dx * step;
        const cy = fromY + dy * step;
        if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) break;
        if (!isTileWalkable(this.map.grid[cy][cx])) break;
        const en = this.getEnemyAt(cx, cy);
        if (en) {
          passedEnemies.push(en);
        } else {
          landX = cx;
          landY = cy;
        }
      }

      if (landX === fromX && landY === fromY) {
        this.addLog('Phase Dash blocked—no open landing tile in that direction.', 'warn');
        return { ok: false, reason: 'Blocked' };
      }

      this.hero.energy -= spec.cost;
      this.hero.cooldowns.dash = spec.cooldown;
      this.hero.snareTurns = 0; // Phase Dash breaks snares
      this.hero.x = landX;
      this.hero.y = landY;

      this.pushEvent({ type: 'ability_dash', fromX, fromY, toX: landX, toY: landY });
      for (const en of passedEnemies) {
        totalDamage += this._heroAttackEnemy(en, 0.9, 'Phase Dash');
      }
      this.addLog(
        passedEnemies.length > 0
          ? `Phase Dash warped through ${passedEnemies.length} enemy(s) for ${totalDamage} dmg!`
          : 'Phase Dash blinked cleanly across the grid!',
        'combat'
      );
      this._handleTileInteraction(landX, landY);
    } else if (abilityId === 'pulse') {
      this.hero.energy -= spec.cost;
      this.hero.cooldowns.pulse = spec.cooldown;
      this.pushEvent({ type: 'ability_pulse', x: this.hero.x, y: this.hero.y, radius: 3 });

      const affected = this.map.enemies.filter(
        (e) => e.hp > 0 && Math.abs(e.x - this.hero.x) + Math.abs(e.y - this.hero.y) <= 3
      );

      for (const e of affected) {
        totalDamage += this._heroAttackEnemy(e, 0.85, 'Chrono Pulse');
        if (e.hp > 0) {
          e.stunTurns = Math.max(e.stunTurns, 2);
          // Push back 1 tile away from hero if open
          const pdx = Math.sign(e.x - this.hero.x);
          const pdy = Math.sign(e.y - this.hero.y);
          const px = e.x + pdx;
          const py = e.y + pdy;
          if (
            px >= 0 &&
            py >= 0 &&
            px < this.width &&
            py < this.height &&
            isTileWalkable(this.map.grid[py][px]) &&
            !this.getEnemyAt(px, py) &&
            !(px === this.hero.x && py === this.hero.y)
          ) {
            e.x = px;
            e.y = py;
          }
        }
      }
      this.addLog(
        affected.length > 0
          ? `Chrono Pulse stunned ${affected.length} enemy(s) for 2 turns (${totalDamage} dmg)!`
          : 'Chrono Pulse rippled outward with no targets in range.',
        'combat'
      );
    }

    this._finishPlayerTurn({ actionType: abilityId, distBefore, damageDealt: totalDamage });
    return { ok: true, action: abilityId, damage: totalDamage };
  }

  descendStairs() {
    if (this.status !== 'playing') return { ok: false, reason: 'Game not active' };
    if (this.hero.x !== this.map.stairsPos.x || this.hero.y !== this.map.stairsPos.y) {
      return { ok: false, reason: 'Not standing on stairs' };
    }

    const bossAlive = this.map.enemies.some((e) => e.type === 'boss' && e.hp > 0);
    if (bossAlive) {
      this.addLog('The stairs are sealed by the Floor Boss! Defeat the Echo Warden first.', 'warn');
      this.pushEvent({ type: 'float_text', x: this.hero.x, y: this.hero.y, text: 'SEALED', color: '#f43f5e' });
      return { ok: false, reason: 'Boss alive' };
    }

    if (this.floor >= this.targetFloorVictory) {
      this.status = 'victory';
      this.score += 500;
      this.addLog('VICTORY! You outsmarted the Adaptive AI Director and conquered EchoDungeon!', 'victory');
      this.pushEvent({ type: 'victory' });
      return { ok: true, action: 'victory' };
    }

    const nextFloor = this.floor + 1;
    this.score += 150 * this.floor;
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 15);
    this.hero.energy = this.hero.maxEnergy;

    this.director.recordTurn({
      actionType: 'stairs',
      enemiesVisible: 0,
      hpRatio: this.hero.hp / this.hero.maxHp,
      floor: nextFloor,
      inBossChamber: false,
    });

    this._loadFloor(nextFloor);
    this.addLog(`Descended to Floor ${nextFloor}. Recovered +15 HP and full Energy.`, 'system');
    return { ok: true, action: 'descend', floor: nextFloor };
  }

  _heroAttackEnemy(enemy, multiplier, label) {
    const isCrit = this.rng() < this.hero.critChance;
    const raw = Math.round(this.hero.atk * multiplier * (isCrit ? 1.5 : 1.0));
    const effectiveDef = enemy.def + (enemy.fortified ? 3 : 0);
    const dmg = Math.max(2, raw - effectiveDef);

    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.alerted = true;
    this.pushEvent({
      type: 'hit',
      x: enemy.x,
      y: enemy.y,
      damage: dmg,
      crit: isCrit,
      color: isCrit ? '#facc15' : '#38bdf8',
      target: 'enemy',
    });

    if (enemy.hp <= 0) {
      this.kills++;
      this.score += enemy.xp * 2;
      this.addLog(`${label} destroyed ${enemy.name} (+${enemy.xp} XP)!`, 'combat');
      this.pushEvent({ type: 'death', x: enemy.x, y: enemy.y, color: enemy.color });
      if (this.hero.lifestealOnKill > 0) {
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.lifestealOnKill);
        this.pushEvent({
          type: 'float_text',
          x: this.hero.x,
          y: this.hero.y,
          text: `+${this.hero.lifestealOnKill} HP`,
          color: '#22c55e',
        });
      }
      this._grantXp(enemy.xp);
      if (enemy.type === 'boss') {
        this.addLog('Boss defeated! The Floor Stairs are now UNLOCKED — step on them & press E to descend.', 'victory');
      }
    } else {
      this.addLog(
        `${label} hit ${enemy.name} for ${dmg}${isCrit ? ' CRIT!' : ''} (${enemy.hp}/${enemy.maxHp} HP).`,
        'combat'
      );
    }

    return dmg;
  }

  _grantXp(amount) {
    this.hero.xp += amount;
    while (this.hero.xp >= this.hero.xpToNext) {
      this.hero.xp -= this.hero.xpToNext;
      this.hero.level++;
      this.hero.xpToNext = Math.round(this.hero.xpToNext * 1.38);
      this.hero.maxHp += 12;
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 18);
      this.hero.atk += 2;
      this.hero.def += 1;
      this.addLog(`LEVEL UP! Reached Level ${this.hero.level} (+12 Max HP, +2 ATK, +1 DEF).`, 'victory');
      this.pushEvent({ type: 'level_up', x: this.hero.x, y: this.hero.y });
    }
  }

  _handleTileInteraction(x, y) {
    const tile = this.map.grid[y][x];

    // Pick up item
    const itemIdx = this.map.items.findIndex((it) => it.x === x && it.y === y);
    if (itemIdx !== -1) {
      const item = this.map.items.splice(itemIdx, 1)[0];
      if (item.kind === 'heal') {
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + item.amount);
        this.addLog(`Picked up Nano-Medkit (+${item.amount} HP).`, 'loot');
        this.pushEvent({ type: 'pickup', x, y, text: `+${item.amount} HP`, color: '#22c55e' });
      } else if (item.kind === 'energy') {
        this.hero.energy = Math.min(this.hero.maxEnergy, this.hero.energy + item.amount);
        this.addLog(`Absorbed Aether Cell (+${item.amount} Energy).`, 'loot');
        this.pushEvent({ type: 'pickup', x, y, text: `+${item.amount} EN`, color: '#38bdf8' });
      } else if (item.kind === 'relic') {
        item.relic.apply(this.hero);
        this.hero.relics.push(item.relic);
        this.score += 75;
        this.addLog(`Equipped Relic: ${item.relic.name} (${item.relic.desc})!`, 'loot');
        this.pushEvent({ type: 'pickup', x, y, text: item.relic.name, color: item.relic.color });
      }
    }

    // Shrine blessing
    if (tile === TILE.SHRINE && !this.map.shrineUsed) {
      this.map.shrineUsed = true;
      const healAmt = Math.round(this.hero.maxHp * 0.45);
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt);
      this.hero.energy = this.hero.maxEnergy;
      this.addLog(`Resonant Shrine activated! Restored +${healAmt} HP & full Energy.`, 'loot');
      this.pushEvent({ type: 'shrine', x, y, text: 'SHRINE BLESSING', color: '#22d3ee' });
    }

    // Traps
    if (tile === TILE.TRAP_SPIKE || tile === TILE.TRAP_PULSE) {
      const trap = this.map.traps.find((t) => t.x === x && t.y === y && t.armed);
      if (trap) {
        trap.armed = false;
        const dmg = this.hero.trapResist ? 3 : 7 + this.floor;
        this.hero.hp = Math.max(0, this.hero.hp - dmg);
        if (tile === TILE.TRAP_PULSE) {
          this.hero.energy = Math.max(0, this.hero.energy - 2);
          this.addLog(`Triggered Chrono Trap! Took ${dmg} dmg and lost 2 Energy.`, 'danger');
        } else {
          this.addLog(`Triggered Laser Spike Trap! Took ${dmg} dmg.`, 'danger');
        }
        this.pushEvent({ type: 'hit', x, y, damage: dmg, color: '#f97316', target: 'hero' });
      }
    }

    // Stairs notification
    if (tile === TILE.STAIRS_DOWN) {
      const bossAlive = this.map.enemies.some((e) => e.type === 'boss' && e.hp > 0);
      if (!bossAlive) {
        this.addLog('Standing on unlocked Stairs! Press [E] or click Stairs again to descend.', 'system');
      } else {
        this.addLog('Stairs sealed until the Floor Boss is defeated.', 'warn');
      }
    }
  }

  _finishPlayerTurn({ actionType, distBefore, damageDealt }) {
    this.turn++;

    // Tick hero cooldowns & passive energy regen
    for (const key of Object.keys(this.hero.cooldowns)) {
      if (this.hero.cooldowns[key] > 0) this.hero.cooldowns[key]--;
    }
    this.hero.energy = Math.min(this.hero.maxEnergy, this.hero.energy + this.hero.energyRegen);

    this.updateVisibility();
    const distAfter = this._nearestVisibleEnemyDist();

    // Enemy tactical turn
    const damageTaken = this._runEnemyTurn();

    // Update visibility again after enemy movement
    this.updateVisibility();

    // Check game over
    if (this.hero.hp <= 0) {
      this.hero.hp = 0;
      this.status = 'gameover';
      this.addLog('SYSTEM FAILURE — Hero neutralized. The AI Director archives your tactical profile.', 'danger');
      this.pushEvent({ type: 'gameover' });
    }

    const curRoom = this.getRoomAt(this.hero.x, this.hero.y);
    this.director.recordTurn({
      actionType,
      distToNearestEnemyBefore: distBefore,
      distToNearestEnemyAfter: distAfter,
      enemiesVisible: this._countVisibleEnemies(),
      hpRatio: this.hero.hp / Math.max(1, this.hero.maxHp),
      damageDealt,
      damageTaken,
      floor: this.floor,
      inBossChamber: curRoom?.type === 'boss',
    });
  }

  _runEnemyTurn() {
    let totalDamageToHero = 0;
    const isTrapAt = (x, y) => {
      const t = this.map.grid[y]?.[x];
      if (t !== TILE.TRAP_SPIKE && t !== TILE.TRAP_PULSE) return false;
      return this.map.traps.some((tr) => tr.x === x && tr.y === y && tr.armed);
    };

    const isWalkableForEnemy = (x, y, selfId) => {
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
      if (!isTileWalkable(this.map.grid[y][x])) return false;
      if (x === this.hero.x && y === this.hero.y) return false;
      return !this.map.enemies.some((e) => e.hp > 0 && e.id !== selfId && e.x === x && e.y === y);
    };

    for (const enemy of this.map.enemies) {
      if (enemy.hp <= 0) continue;
      enemy.turnCounter++;
      enemy.fortified = false;
      if (enemy.cooldown > 0) enemy.cooldown--;

      if (enemy.stunTurns > 0) {
        enemy.stunTurns--;
        enemy.lastReason = 'Stunned by Chrono Pulse';
        this.pushEvent({ type: 'float_text', x: enemy.x, y: enemy.y, text: 'STUN', color: '#f59e0b' });
        continue;
      }

      const decision = this.director.decideEnemyAction(enemy, {
        hero: this.hero,
        enemies: this.map.enemies,
        width: this.width,
        height: this.height,
        isWalkableForEnemy,
        isTrapAt,
        hasLineOfSight: (x0, y0, x1, y1) => hasLineOfSightGrid(this.map.grid, x0, y0, x1, y1),
      });

      enemy.lastReason = decision.reason || 'Executing directive';

      if (decision.type === 'move') {
        enemy.x = decision.x;
        enemy.y = decision.y;
        if (decision.fortify) enemy.fortified = true;
      } else if (decision.type === 'lunge') {
        const fx = enemy.x;
        const fy = enemy.y;
        enemy.x = decision.x;
        enemy.y = decision.y;
        enemy.cooldown = 3;
        this.pushEvent({ type: 'enemy_lunge', fromX: fx, fromY: fy, toX: enemy.x, toY: enemy.y, color: enemy.color });
      } else if (decision.type === 'melee') {
        if (decision.fortify) enemy.fortified = true;
        const flankMult = decision.bonusFlank ? 1.4 : 1.0;
        const raw = Math.round(enemy.atk * flankMult);
        const dmg = Math.max(1, raw - this.hero.def);
        this.hero.hp = Math.max(0, this.hero.hp - dmg);
        totalDamageToHero += dmg;
        this.addLog(
          `${enemy.name} ${decision.bonusFlank ? 'FLANKED' : 'struck'} you for ${dmg} dmg!`,
          'danger'
        );
        this.pushEvent({
          type: 'hit',
          x: this.hero.x,
          y: this.hero.y,
          damage: dmg,
          flank: Boolean(decision.bonusFlank),
          color: '#f43f5e',
          target: 'hero',
        });
      } else if (decision.type === 'ranged') {
        const dmg = Math.max(1, Math.round(enemy.atk * 0.9) - Math.floor(this.hero.def / 2));
        this.hero.hp = Math.max(0, this.hero.hp - dmg);
        totalDamageToHero += dmg;
        if (decision.applySnare) {
          this.hero.snareTurns = 1;
        }
        this.addLog(
          `${enemy.name} fired a phase bolt for ${dmg} dmg${decision.applySnare ? ' + SNARE' : ''}!`,
          'danger'
        );
        this.pushEvent({
          type: 'projectile',
          fromX: enemy.x,
          fromY: enemy.y,
          toX: this.hero.x,
          toY: this.hero.y,
          color: enemy.color,
        });
        this.pushEvent({
          type: 'hit',
          x: this.hero.x,
          y: this.hero.y,
          damage: dmg,
          color: '#eab308',
          target: 'hero',
        });
      } else if (decision.type === 'boss_telegraph') {
        enemy.bossChargeReady = true;
        this.addLog(`WARNING: ${enemy.name} is charging Echo Nova (radius 2)! Move away!`, 'boss');
        this.pushEvent({ type: 'boss_telegraph', x: enemy.x, y: enemy.y, radius: 2 });
      } else if (decision.type === 'boss_nova') {
        enemy.bossChargeReady = false;
        this.pushEvent({ type: 'ability_pulse', x: enemy.x, y: enemy.y, radius: 2, color: '#fb7185' });
        const dist = Math.abs(enemy.x - this.hero.x) + Math.abs(enemy.y - this.hero.y);
        if (dist <= 2) {
          const dmg = Math.max(4, Math.round(enemy.atk * 1.65) - this.hero.def);
          this.hero.hp = Math.max(0, this.hero.hp - dmg);
          totalDamageToHero += dmg;
          this.addLog(`${enemy.name}'s Echo Nova blasted you for ${dmg} dmg!`, 'boss');
          this.pushEvent({ type: 'hit', x: this.hero.x, y: this.hero.y, damage: dmg, color: '#fb7185', target: 'hero' });
        } else {
          this.addLog(`You dodged ${enemy.name}'s Echo Nova!`, 'combat');
        }
      }
    }

    return totalDamageToHero;
  }

  getState() {
    return {
      seed: this.seed,
      floor: this.floor,
      targetFloorVictory: this.targetFloorVictory,
      turn: this.turn,
      score: this.score,
      kills: this.kills,
      status: this.status,
      hero: { ...this.hero, cooldowns: { ...this.hero.cooldowns }, relics: [...this.hero.relics] },
      map: this.map,
      director: this.director.getSnapshot(),
      logs: this.logs,
    };
  }
}
