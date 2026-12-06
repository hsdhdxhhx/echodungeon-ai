import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GameEngine,
  TILE,
  generateFloor,
  isReachableBFS,
} from '../src/game-engine.js';
import { AIDirector, findPathAStar } from '../src/ai-director.js';

test('Procedural dungeon connectivity: start-to-stairs is always reachable via BFS across 25 seeds', () => {
  for (let i = 0; i < 25; i++) {
    const floorNum = (i % 4) + 1;
    const map = generateFloor({
      width: 36,
      height: 24,
      floor: floorNum,
      seed: `SEED-TEST-${i}`,
    });

    assert.ok(map.rooms.length >= 2, 'Should generate at least 2 rooms');
    assert.equal(
      isReachableBFS(map.grid, map.startPos, map.stairsPos),
      true,
      `Seed SEED-TEST-${i} floor ${floorNum} must have a valid path from start to stairs`
    );

    if (map.shrinePos) {
      assert.equal(
        isReachableBFS(map.grid, map.startPos, map.shrinePos),
        true,
        `Seed SEED-TEST-${i} shrine must be reachable`
      );
    }
  }
});

test('Seeded dungeon generator is deterministic for identical seed and floor', () => {
  const m1 = generateFloor({ seed: 'DETERMINISTIC-42', floor: 2 });
  const m2 = generateFloor({ seed: 'DETERMINISTIC-42', floor: 2 });
  assert.deepEqual(m1.startPos, m2.startPos);
  assert.deepEqual(m1.stairsPos, m2.stairsPos);
  assert.deepEqual(m1.grid, m2.grid);
});

test('A* pathfinding routes around wall obstacles and avoids high-cost traps', () => {
  // 7x5 grid with a vertical wall barrier at x=3, y=0..3 (opening at y=4)
  const width = 7;
  const height = 5;
  const grid = Array.from({ length: height }, () => Array(width).fill(TILE.FLOOR));
  grid[0][3] = TILE.WALL;
  grid[1][3] = TILE.WALL;
  grid[2][3] = TILE.WALL;
  grid[3][3] = TILE.WALL;

  const path = findPathAStar({
    start: { x: 1, y: 1 },
    goal: { x: 5, y: 1 },
    width,
    height,
    isWalkable: (x, y) => grid[y][x] !== TILE.WALL,
  });

  assert.ok(path.length > 0, 'A* should find a path through the gap');
  assert.deepEqual(path[path.length - 1], { x: 5, y: 1 });
  assert.ok(
    path.some((p) => p.x === 3 && p.y === 4),
    'Path should route through the only opening at (3, 4)'
  );

  // Trap avoidance test: straight line has a trap at (2, 2) with cost 10
  const openGrid = Array.from({ length: 5 }, () => Array(5).fill(TILE.FLOOR));
  const safePath = findPathAStar({
    start: { x: 1, y: 2 },
    goal: { x: 3, y: 2 },
    width: 5,
    height: 5,
    isWalkable: () => true,
    getTileCost: (x, y) => (x === 2 && y === 2 ? 10 : 1),
  });
  assert.ok(safePath.length > 0);
  assert.equal(
    safePath.some((p) => p.x === 2 && p.y === 2),
    false,
    'A* should detour around the high-cost trap tile'
  );
});

test('Combat resolution and Hero abilities (Arc Slash, Phase Dash, Chrono Pulse)', () => {
  const engine = new GameEngine({ seed: 'COMBAT-CHECK' });
  const hx = engine.hero.x;
  const hy = engine.hero.y;

  // Clear nearby enemies and place a controlled enemy adjacent to hero
  engine.map.enemies = [
    {
      id: 'dummy_1',
      type: 'flanker',
      name: 'Test Flanker',
      x: hx + 1,
      y: hy,
      hp: 40,
      maxHp: 40,
      atk: 4,
      def: 1,
      vision: 7,
      xp: 30,
      color: '#f43f5e',
      stunTurns: 0,
      fortified: false,
      alerted: true,
      cooldown: 0,
      turnCounter: 0,
    },
  ];
  engine.map.grid[hy][hx + 1] = TILE.FLOOR;
  engine.map.grid[hy][hx + 2] = TILE.FLOOR;

  // 1. Bump attack
  const atkRes = engine.moveHero(1, 0);
  assert.equal(atkRes.ok, true);
  assert.equal(atkRes.action, 'attack');
  assert.ok(atkRes.damage >= 2);
  assert.ok(engine.map.enemies[0].hp < 40);

  // 2. Arc Slash
  const hpBeforeSlash = engine.map.enemies[0].hp;
  const slashRes = engine.useAbility('slash');
  assert.equal(slashRes.ok, true);
  assert.ok(engine.map.enemies[0].hp < hpBeforeSlash);
  assert.ok(engine.hero.cooldowns.slash > 0);

  // 3. Chrono Pulse (stuns enemy)
  engine.hero.energy = engine.hero.maxEnergy;
  engine.map.enemies[0].hp = 50;
  engine.map.enemies[0].x = hx + 1;
  engine.map.enemies[0].y = hy;
  const pulseRes = engine.useAbility('pulse');
  assert.equal(pulseRes.ok, true);
  assert.ok(engine.map.enemies[0].stunTurns >= 1, 'Chrono Pulse should stun nearby enemy');

  // 4. Phase Dash
  engine.hero.energy = engine.hero.maxEnergy;
  engine.map.grid[hy][hx + 1] = TILE.FLOOR;
  engine.map.grid[hy][hx + 2] = TILE.FLOOR;
  engine.map.grid[hy][hx + 3] = TILE.FLOOR;
  const dashRes = engine.useAbility('dash', { x: 1, y: 0 });
  assert.equal(dashRes.ok, true);
  assert.ok(engine.hero.x > hx, 'Phase Dash should advance hero position');
});

test('AI Director adapts directives to Aggressive Rush, Kiting, Ability Spam, and Low HP', () => {
  // 1. Aggressive rusher
  const dirRush = new AIDirector();
  for (let i = 0; i < 6; i++) {
    dirRush.recordTurn({
      actionType: 'attack',
      distToNearestEnemyBefore: 2,
      distToNearestEnemyAfter: 1,
      enemiesVisible: 2,
      hpRatio: 0.9,
      damageDealt: 12,
      damageTaken: 2,
      floor: 1,
    });
  }
  assert.equal(dirRush.activeDirective.id, 'PHALANX_WALL');
  assert.ok(dirRush.activeDirective.spawnWeights.shieldbearer >= 0.35);

  // 2. Defensive kiter
  const dirKite = new AIDirector();
  for (let i = 0; i < 6; i++) {
    dirKite.recordTurn({
      actionType: 'move',
      distToNearestEnemyBefore: 2,
      distToNearestEnemyAfter: 4,
      enemiesVisible: 2,
      hpRatio: 0.85,
      damageDealt: 0,
      damageTaken: 0,
      floor: 1,
    });
  }
  assert.equal(dirKite.activeDirective.id, 'BLINK_PURSUIT');
  assert.ok(dirKite.activeDirective.spawnWeights.stalker >= 0.4);

  // 3. Ability spammer
  const dirSpam = new AIDirector();
  for (let i = 0; i < 6; i++) {
    dirSpam.recordTurn({
      actionType: i % 2 === 0 ? 'pulse' : 'slash',
      distToNearestEnemyBefore: 2,
      distToNearestEnemyAfter: 2,
      enemiesVisible: 2,
      hpRatio: 0.9,
      damageDealt: 15,
      damageTaken: 0,
      floor: 2,
    });
  }
  assert.equal(dirSpam.activeDirective.id, 'ANTI_PULSE_DISRUPTION');
  assert.ok(dirSpam.activeDirective.spawnWeights.weaver >= 0.35);

  // 4. Critical falling HP triggers Mercy Supply
  const dirMercy = new AIDirector();
  dirMercy.recordTurn({ actionType: 'move', enemiesVisible: 2, hpRatio: 0.8, floor: 2 });
  dirMercy.recordTurn({ actionType: 'move', enemiesVisible: 3, hpRatio: 0.5, floor: 2 });
  dirMercy.recordTurn({ actionType: 'move', enemiesVisible: 3, hpRatio: 0.25, floor: 2 });
  assert.equal(dirMercy.activeDirective.id, 'MERCY_SUPPLY');
  assert.ok(dirMercy.activeDirective.lootBias.heal >= 0.6);
});

test('Floor progression: stairs locked while Boss lives, unlocked after Boss defeat', () => {
  const engine = new GameEngine({ seed: 'FLOOR-PROGRESS-99' });
  assert.equal(engine.floor, 1);

  // Teleport hero to stairs while boss is alive
  engine.hero.x = engine.map.stairsPos.x;
  engine.hero.y = engine.map.stairsPos.y;
  const blocked = engine.descendStairs();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'Boss alive');

  // Defeat the Floor Boss
  for (const e of engine.map.enemies) {
    if (e.type === 'boss') e.hp = 0;
  }

  const descended = engine.descendStairs();
  assert.equal(descended.ok, true);
  assert.equal(descended.action, 'descend');
  assert.equal(engine.floor, 2);
  assert.equal(
    isReachableBFS(engine.map.grid, engine.map.startPos, engine.map.stairsPos),
    true,
    'Floor 2 must also be fully connected'
  );
});
