/**
 * EchoDungeon AI — Adaptive AI Dungeon Director, A* Pathfinding,
 * Utility-Based Squad Tactical AI, and Local/BYOK Narrator.
 */

export const DIRECTIVES = {
  BALANCED_PROBE: {
    id: 'BALANCED_PROBE',
    name: 'Adaptive Probe',
    badge: 'OBSERVING',
    color: '#38bdf8',
    summary: 'Collecting tactical telemetry with a balanced vanguard.',
    tacticalModifiers: { flankWeight: 1.0, guardWeight: 1.0, chaseWeight: 1.0, disruptWeight: 1.0 },
    spawnWeights: { flanker: 0.3, shieldbearer: 0.25, stalker: 0.25, weaver: 0.2 },
    lootBias: { heal: 0.35, relic: 0.35, energy: 0.3 },
  },
  PHALANX_WALL: {
    id: 'PHALANX_WALL',
    name: 'Phalanx Counter-Rush',
    badge: 'ANTI-RUSHER',
    color: '#f97316',
    summary: 'Player is rushing into melee. Deploying Shieldbearers to lock lanes and Flankers to punish tunnel vision.',
    tacticalModifiers: { flankWeight: 1.45, guardWeight: 1.5, chaseWeight: 0.9, disruptWeight: 1.0 },
    spawnWeights: { flanker: 0.35, shieldbearer: 0.4, stalker: 0.1, weaver: 0.15 },
    lootBias: { heal: 0.3, relic: 0.45, energy: 0.25 },
  },
  BLINK_PURSUIT: {
    id: 'BLINK_PURSUIT',
    name: 'Pincer Pursuit',
    badge: 'ANTI-KITER',
    color: '#c084fc',
    summary: 'Player is kiting and retreating. Unleashing Stalkers to close gaps and Weavers to cut off escape vectors.',
    tacticalModifiers: { flankWeight: 1.25, guardWeight: 0.75, chaseWeight: 1.6, disruptWeight: 1.35 },
    spawnWeights: { flanker: 0.2, shieldbearer: 0.1, stalker: 0.45, weaver: 0.25 },
    lootBias: { heal: 0.3, relic: 0.35, energy: 0.35 },
  },
  ANTI_PULSE_DISRUPTION: {
    id: 'ANTI_PULSE_DISRUPTION',
    name: 'Aether Dampening',
    badge: 'ANTI-SPAM',
    color: '#ec4899',
    summary: 'Heavy ability cycling detected. Spacing out squads and prioritizing Weavers to disrupt clustered AoE combos.',
    tacticalModifiers: { flankWeight: 1.15, guardWeight: 0.9, chaseWeight: 1.1, disruptWeight: 1.65 },
    spawnWeights: { flanker: 0.25, shieldbearer: 0.15, stalker: 0.2, weaver: 0.4 },
    lootBias: { heal: 0.3, relic: 0.4, energy: 0.3 },
  },
  PINCER_AMBUSH: {
    id: 'PINCER_AMBUSH',
    name: 'Shadow Encirclement',
    badge: 'ANTI-STEALTH',
    color: '#eab308',
    summary: 'Cautious, slow advance detected. Coordinating Flankers and Stalkers to collapse around chokepoints.',
    tacticalModifiers: { flankWeight: 1.55, guardWeight: 1.0, chaseWeight: 1.35, disruptWeight: 1.1 },
    spawnWeights: { flanker: 0.4, shieldbearer: 0.15, stalker: 0.35, weaver: 0.1 },
    lootBias: { heal: 0.25, relic: 0.5, energy: 0.25 },
  },
  MERCY_SUPPLY: {
    id: 'MERCY_SUPPLY',
    name: 'Tactical Respite',
    badge: 'PACING RELIEF',
    color: '#22c55e',
    summary: 'Hero vitality is critically strained under high tension. Easing encirclement pressure and boosting recovery drops.',
    tacticalModifiers: { flankWeight: 0.75, guardWeight: 1.15, chaseWeight: 0.75, disruptWeight: 0.8 },
    spawnWeights: { flanker: 0.25, shieldbearer: 0.35, stalker: 0.15, weaver: 0.25 },
    lootBias: { heal: 0.65, relic: 0.15, energy: 0.2 },
  },
};

/**
 * Grid A* Pathfinding with Manhattan heuristic and soft tactical costs.
 *
 * @param {object} params
 * @param {{x:number,y:number}} params.start
 * @param {{x:number,y:number}} params.goal
 * @param {number} params.width
 * @param {number} params.height
 * @param {(x:number,y:number)=>boolean} params.isWalkable
 * @param {(x:number,y:number)=>number} [params.getTileCost]
 * @param {number} [params.maxNodes=600]
 * @returns {Array<{x:number,y:number}>} Path excluding start, including goal. Empty if unreachable.
 */
export function findPathAStar({
  start,
  goal,
  width,
  height,
  isWalkable,
  getTileCost = () => 1,
  maxNodes = 600,
}) {
  if (!start || !goal) return [];
  if (start.x === goal.x && start.y === goal.y) return [];

  const key = (x, y) => y * width + x;
  const heuristic = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);

  const startKey = key(start.x, start.y);
  const goalKey = key(goal.x, goal.y);

  const openSet = new Map();
  openSet.set(startKey, { x: start.x, y: start.y, g: 0, f: heuristic(start.x, start.y) });

  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);
  const closed = new Set();

  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  let explored = 0;

  while (openSet.size > 0 && explored < maxNodes) {
    // Pick lowest f-score node
    let currentKey = null;
    let current = null;
    for (const [k, node] of openSet.entries()) {
      if (!current || node.f < current.f) {
        current = node;
        currentKey = k;
      }
    }

    if (currentKey === goalKey) {
      const path = [];
      let curK = goalKey;
      while (curK !== startKey) {
        const y = Math.floor(curK / width);
        const x = curK % width;
        path.push({ x, y });
        curK = cameFrom.get(curK);
        if (curK === undefined) break;
      }
      return path.reverse();
    }

    openSet.delete(currentKey);
    closed.add(currentKey);
    explored++;

    for (const d of dirs) {
      const nx = current.x + d.x;
      const ny = current.y + d.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;

      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;

      const isGoalTile = nx === goal.x && ny === goal.y;
      if (!isGoalTile && !isWalkable(nx, ny)) continue;

      const stepCost = Math.max(1, getTileCost(nx, ny));
      const tentativeG = current.g + stepCost;

      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, currentKey);
        gScore.set(nKey, tentativeG);
        openSet.set(nKey, {
          x: nx,
          y: ny,
          g: tentativeG,
          f: tentativeG + heuristic(nx, ny),
        });
      }
    }
  }

  return [];
}

/**
 * Adaptive AI Dungeon Director
 */
export class AIDirector {
  constructor() {
    this.reset();
  }

  reset() {
    this.turnCount = 0;
    this.windowSize = 18;
    this.recentActions = []; // { type, distDelta, hpRatio, usedAbility, damageDealt, damageTaken }
    this.hpHistory = [];

    this.metrics = {
      aggressionIndex: 50,
      kitingRatio: 20,
      abilitySpam: 15,
      tension: 25,
      hpTrend: 'stable', // 'rising' | 'stable' | 'falling'
      hpDelta: 0,
      playstyle: 'BALANCED', // 'RUSHER' | 'KITER' | 'SPELLCASTER' | 'CAUTIOUS' | 'BALANCED'
    };

    this.activeDirective = DIRECTIVES.BALANCED_PROBE;
    this.directiveReasons = [
      'Initial floor reconnaissance active.',
      'Monitoring movement vectors and ability cadence.',
    ];
    this.historyLog = [];
    this.llmConfig = {
      enabled: false,
      provider: 'openai', // 'openai' | 'gemini'
      apiKey: '',
      model: '',
    };
  }

  configureLLM({ enabled = false, provider = 'openai', apiKey = '', model = '' } = {}) {
    this.llmConfig = {
      enabled: Boolean(enabled && apiKey && apiKey.trim().length > 0),
      provider: provider === 'gemini' ? 'gemini' : 'openai',
      apiKey: apiKey.trim(),
      model: model.trim(),
    };
  }

  /**
   * Record a player turn action and recompute adaptive telemetry + counter-tactic directive.
   */
  recordTurn({
    actionType, // 'move' | 'attack' | 'slash' | 'dash' | 'pulse' | 'wait' | 'shrine' | 'stairs'
    distToNearestEnemyBefore = null,
    distToNearestEnemyAfter = null,
    enemiesVisible = 0,
    hpRatio = 1,
    damageDealt = 0,
    damageTaken = 0,
    floor = 1,
    inBossChamber = false,
  }) {
    this.turnCount++;
    let distDelta = 0;
    if (distToNearestEnemyBefore !== null && distToNearestEnemyAfter !== null) {
      distDelta = distToNearestEnemyAfter - distToNearestEnemyBefore; // negative = closing in, positive = kiting away
    }

    const usedAbility = actionType === 'slash' || actionType === 'dash' || actionType === 'pulse';
    const isAttack = actionType === 'attack' || actionType === 'slash' || actionType === 'pulse';

    this.recentActions.push({
      actionType,
      distDelta,
      enemiesVisible,
      hpRatio,
      usedAbility,
      isAttack,
      damageDealt,
      damageTaken,
    });
    if (this.recentActions.length > this.windowSize) {
      this.recentActions.shift();
    }

    this.hpHistory.push(hpRatio);
    if (this.hpHistory.length > 10) {
      this.hpHistory.shift();
    }

    this._recomputeTelemetry({ enemiesVisible, hpRatio, floor, inBossChamber });
    this._selectDirective({ hpRatio });
  }

  _recomputeTelemetry({ enemiesVisible, hpRatio, floor, inBossChamber }) {
    const n = Math.max(1, this.recentActions.length);

    let aggressiveScore = 0;
    let kiteEvents = 0;
    let combatTurns = 0;
    let abilityCount = 0;
    let waitOrCautiousCount = 0;

    for (const act of this.recentActions) {
      if (act.enemiesVisible > 0 || act.isAttack || act.damageTaken > 0) {
        combatTurns++;
      }
      if (act.isAttack) aggressiveScore += 1.4;
      if (act.distDelta < 0 && act.enemiesVisible > 0) aggressiveScore += 1.0;
      if (act.actionType === 'dash' && act.distDelta < 0) aggressiveScore += 0.8;

      if (act.distDelta > 0 && act.enemiesVisible > 0) kiteEvents += 1.25;
      if (act.actionType === 'dash' && act.distDelta >= 0) kiteEvents += 1.0;
      if (act.actionType === 'pulse' && act.enemiesVisible > 0) kiteEvents += 0.5;

      if (act.usedAbility) abilityCount++;
      if (act.actionType === 'wait' || (act.enemiesVisible === 0 && !act.usedAbility)) {
        waitOrCautiousCount++;
      }
    }

    const combatDenom = Math.max(2, combatTurns);
    const aggressionIndex = Math.round(Math.min(100, Math.max(0, (aggressiveScore / combatDenom) * 62)));
    const kitingRatio = Math.round(Math.min(100, Math.max(0, (kiteEvents / combatDenom) * 70)));
    const abilitySpam = Math.round(Math.min(100, Math.max(0, (abilityCount / n) * 165)));

    // HP trend over recent window
    let hpDelta = 0;
    if (this.hpHistory.length >= 2) {
      hpDelta = this.hpHistory[this.hpHistory.length - 1] - this.hpHistory[0];
    }
    let hpTrend = 'stable';
    if (hpDelta <= -0.12) hpTrend = 'falling';
    else if (hpDelta >= 0.08) hpTrend = 'rising';

    // Dynamic tension calculation
    const targetTension = Math.min(
      100,
      Math.max(
        10,
        15 +
          floor * 7 +
          enemiesVisible * 12 +
          (1 - hpRatio) * 35 +
          (inBossChamber ? 25 : 0)
      )
    );
    const smoothedTension = Math.round(this.metrics.tension * 0.65 + targetTension * 0.35);

    // Determine playstyle classification
    let playstyle = 'BALANCED';
    if (this.recentActions.length >= 3) {
      if (abilitySpam >= 58 && abilitySpam >= aggressionIndex - 10) {
        playstyle = 'SPELLCASTER';
      } else if (kitingRatio >= 48 && kitingRatio > aggressionIndex) {
        playstyle = 'KITER';
      } else if (aggressionIndex >= 58 && kitingRatio < 40) {
        playstyle = 'RUSHER';
      } else if (waitOrCautiousCount / n >= 0.55 && aggressionIndex < 35) {
        playstyle = 'CAUTIOUS';
      }
    }

    this.metrics = {
      aggressionIndex,
      kitingRatio,
      abilitySpam,
      tension: smoothedTension,
      hpTrend,
      hpDelta: Number(hpDelta.toFixed(2)),
      playstyle,
    };
  }

  _selectDirective({ hpRatio }) {
    const prevId = this.activeDirective.id;
    const { aggressionIndex, kitingRatio, abilitySpam, tension, hpTrend, playstyle } = this.metrics;

    let chosen = DIRECTIVES.BALANCED_PROBE;
    const reasons = [];

    if (hpRatio <= 0.34 && (hpTrend === 'falling' || tension >= 60)) {
      chosen = DIRECTIVES.MERCY_SUPPLY;
      reasons.push(`Hero HP critical (${Math.round(hpRatio * 100)}%) with ${hpTrend} trend.`);
      reasons.push(`Floor tension reached ${tension}%; boosting heal drop weight to 65%.`);
    } else if (playstyle === 'SPELLCASTER' || abilitySpam >= 60) {
      chosen = DIRECTIVES.ANTI_PULSE_DISRUPTION;
      reasons.push(`Ability cadence spiked to ${abilitySpam}% (Slash/Dash/Pulse cycling).`);
      reasons.push('Prioritizing Weavers (40%) to punish clustered ability cooldown windows.');
    } else if (playstyle === 'KITER' || kitingRatio >= 48) {
      chosen = DIRECTIVES.BLINK_PURSUIT;
      reasons.push(`Kiting ratio at ${kitingRatio}% — hero repeatedly disengaging.`);
      reasons.push('Deploying Stalkers (45%) & high chase weight (1.6x) to close distance.');
    } else if (playstyle === 'RUSHER' || aggressionIndex >= 58) {
      chosen = DIRECTIVES.PHALANX_WALL;
      reasons.push(`Aggression index at ${aggressionIndex}% — direct melee rush detected.`);
      reasons.push('Deploying Shieldbearers (40%) to block lanes while Flankers encircle.');
    } else if (playstyle === 'CAUTIOUS') {
      chosen = DIRECTIVES.PINCER_AMBUSH;
      reasons.push(`Measured, cautious advance (Aggression ${aggressionIndex}%).`);
      reasons.push('Coordinating Flanker + Stalker ambushes to pressure static positions.');
    } else {
      chosen = DIRECTIVES.BALANCED_PROBE;
      reasons.push(`Balanced telemetry (Agg ${aggressionIndex}% / Kite ${kitingRatio}% / Cast ${abilitySpam}%).`);
      reasons.push('Maintaining mixed squad composition while probing weak points.');
    }

    this.activeDirective = chosen;
    this.directiveReasons = reasons;

    if (prevId !== chosen.id) {
      this.historyLog.unshift({
        turn: this.turnCount,
        directive: chosen.name,
        badge: chosen.badge,
        reason: reasons[0],
      });
      if (this.historyLog.length > 8) this.historyLog.pop();
    }
  }

  getSnapshot() {
    return {
      turnCount: this.turnCount,
      metrics: { ...this.metrics },
      directive: { ...this.activeDirective },
      reasons: [...this.directiveReasons],
      recentChanges: [...this.historyLog],
    };
  }

  /**
   * Pick an enemy archetype weighted by the active Director directive.
   */
  pickEnemyArchetype(rng) {
    const weights = this.activeDirective.spawnWeights;
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = rng() * total;
    for (const [type, w] of entries) {
      roll -= w;
      if (roll <= 0) return type;
    }
    return 'flanker';
  }

  /**
   * Pick loot type weighted by the active Director loot bias.
   */
  pickLootCategory(rng) {
    const weights = this.activeDirective.lootBias;
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = rng() * total;
    for (const [cat, w] of entries) {
      roll -= w;
      if (roll <= 0) return cat;
    }
    return 'relic';
  }

  /**
   * Utility-based tactical AI decision for a single enemy unit.
   * Coordinates with allies for flanking, shielding, stalking, and ranged weaving.
   */
  decideEnemyAction(enemy, state) {
    const { hero, enemies, width, height, isWalkableForEnemy, isTrapAt, hasLineOfSight } = state;
    const mods = this.activeDirective.tacticalModifiers;

    const dist = Math.abs(enemy.x - hero.x) + Math.abs(enemy.y - hero.y);
    const canSeeHero = dist <= enemy.vision && hasLineOfSight(enemy.x, enemy.y, hero.x, hero.y);

    // If enemy hasn't detected hero yet, patrol or hold position
    if (!canSeeHero && !enemy.alerted) {
      return { type: 'wait', reason: 'Patrolling sector' };
    }

    // Mark alerted if seen
    enemy.alerted = true;
    enemy.lastKnownHero = { x: hero.x, y: hero.y };

    // Helper: check if another ally is adjacent to hero (for flank detection)
    const adjacentAllies = enemies.filter(
      (e) =>
        e.id !== enemy.id &&
        e.hp > 0 &&
        Math.abs(e.x - hero.x) + Math.abs(e.y - hero.y) === 1
    );

    // 1. BOSS TACTICAL AI
    if (enemy.type === 'boss') {
      if (enemy.bossChargeReady) {
        return {
          type: 'boss_nova',
          reason: 'Unleashing Echo Nova shockwave',
        };
      }
      if (dist <= 3 && (enemy.turnCounter % 4 === 3)) {
        return {
          type: 'boss_telegraph',
          reason: 'Charging Echo Nova — clear radius 2!',
        };
      }
      if (dist === 1) {
        return { type: 'melee', target: hero, bonusFlank: adjacentAllies.length > 0, reason: 'Boss cleave strike' };
      }
      if (dist <= 4 && canSeeHero && enemy.turnCounter % 2 === 0) {
        return { type: 'ranged', target: hero, reason: 'Boss phase lance' };
      }
    }

    // 2. WEAVER (Mid-range tactical disruptor)
    if (enemy.type === 'weaver') {
      if (canSeeHero && dist >= 2 && dist <= 4) {
        // Prefer ranged bolt or snare
        return {
          type: 'ranged',
          target: hero,
          applySnare: mods.disruptWeight >= 1.3 && enemy.turnCounter % 2 === 0,
          reason: mods.disruptWeight >= 1.3 ? 'Disrupting ability rhythm with snare bolt' : 'Firing phase bolt',
        };
      }
      if (dist === 1) {
        // Try to step back to optimal distance (kiting the player!)
        const retreatTile = this._findBestRetreatTile(enemy, hero, width, height, isWalkableForEnemy, isTrapAt);
        if (retreatTile) {
          return { type: 'move', x: retreatTile.x, y: retreatTile.y, reason: 'Repositioning to ranged firing arc' };
        }
        return { type: 'melee', target: hero, reason: 'Point-blank defensive pulse' };
      }
    }

    // 3. STALKER (Gap-closing ambusher)
    if (enemy.type === 'stalker') {
      if (dist === 1) {
        return {
          type: 'melee',
          target: hero,
          bonusFlank: adjacentAllies.length > 0,
          reason: 'Ambush strike',
        };
      }
      if (canSeeHero && dist >= 2 && dist <= 3 && mods.chaseWeight >= 1.1 && (enemy.cooldown ?? 0) <= 0) {
        // Shadow lunge: move 2 steps along A* path toward hero
        const path = findPathAStar({
          start: { x: enemy.x, y: enemy.y },
          goal: { x: hero.x, y: hero.y },
          width,
          height,
          isWalkable: (x, y) => isWalkableForEnemy(x, y, enemy.id),
          getTileCost: (x, y) => (isTrapAt(x, y) ? 6 : 1),
        });
        if (path.length >= 2) {
          const dest = path[path.length - 1].x === hero.x && path[path.length - 1].y === hero.y
            ? path[Math.min(1, path.length - 2)]
            : path[1];
          if (dest && isWalkableForEnemy(dest.x, dest.y, enemy.id)) {
            return {
              type: 'lunge',
              x: dest.x,
              y: dest.y,
              reason: 'Shadow Lunge to punish distance',
            };
          }
        }
      }
    }

    // 4. SHIELDBEARER (Phalanx blocker & protector)
    if (enemy.type === 'shieldbearer') {
      if (dist === 1) {
        return {
          type: 'melee',
          target: hero,
          fortify: true,
          reason: 'Phalanx bash + shield brace',
        };
      }
      // If high guard weight, brace when 2 tiles away in direct line
      if (dist === 2 && mods.guardWeight >= 1.3 && !enemy.fortified) {
        const path = findPathAStar({
          start: { x: enemy.x, y: enemy.y },
          goal: { x: hero.x, y: hero.y },
          width,
          height,
          isWalkable: (x, y) => isWalkableForEnemy(x, y, enemy.id),
          getTileCost: (x, y) => (isTrapAt(x, y) ? 8 : 1),
        });
        if (path.length > 0 && isWalkableForEnemy(path[0].x, path[0].y, enemy.id)) {
          return { type: 'move', x: path[0].x, y: path[0].y, fortify: true, reason: 'Advancing Phalanx shield wall' };
        }
      }
    }

    // 5. FLANKER (Coordinated encirclement)
    if (enemy.type === 'flanker') {
      if (dist === 1) {
        const isFlanking = this._isOppositeAlly(enemy, hero, adjacentAllies);
        return {
          type: 'melee',
          target: hero,
          bonusFlank: isFlanking || adjacentAllies.length > 0,
          reason: isFlanking ? 'Coordinated pincer flank strike!' : 'Close-quarters slash',
        };
      }
      // Aim for the opposite side of the hero from an existing ally if possible
      if (adjacentAllies.length > 0 && mods.flankWeight >= 1.0) {
        const ally = adjacentAllies[0];
        const oppX = hero.x + (hero.x - ally.x);
        const oppY = hero.y + (hero.y - ally.y);
        if (
          oppX >= 0 &&
          oppY >= 0 &&
          oppX < width &&
          oppY < height &&
          isWalkableForEnemy(oppX, oppY, enemy.id)
        ) {
          const flankPath = findPathAStar({
            start: { x: enemy.x, y: enemy.y },
            goal: { x: oppX, y: oppY },
            width,
            height,
            isWalkable: (x, y) => isWalkableForEnemy(x, y, enemy.id),
            getTileCost: (x, y) => (isTrapAt(x, y) ? 6 : 1),
          });
          if (flankPath.length > 0) {
            return {
              type: 'move',
              x: flankPath[0].x,
              y: flankPath[0].y,
              reason: 'Maneuvering to opposite flank tile',
            };
          }
        }
      }
    }

    // Default melee if adjacent
    if (dist === 1) {
      return { type: 'melee', target: hero, bonusFlank: adjacentAllies.length > 0, reason: 'Engaging hero' };
    }

    // Default A* advance toward hero (or last known hero position)
    const goal = canSeeHero ? { x: hero.x, y: hero.y } : (enemy.lastKnownHero || { x: hero.x, y: hero.y });
    const path = findPathAStar({
      start: { x: enemy.x, y: enemy.y },
      goal,
      width,
      height,
      isWalkable: (x, y) => isWalkableForEnemy(x, y, enemy.id),
      getTileCost: (x, y) => (isTrapAt(x, y) ? 7 : 1),
    });

    if (path.length > 0) {
      const next = path[0];
      if (next.x === hero.x && next.y === hero.y) {
        return { type: 'melee', target: hero, bonusFlank: adjacentAllies.length > 0, reason: 'Striking hero' };
      }
      if (isWalkableForEnemy(next.x, next.y, enemy.id)) {
        return { type: 'move', x: next.x, y: next.y, reason: 'Advancing via A* tactical path' };
      }
    }

    return { type: 'wait', reason: 'Holding formation' };
  }

  _isOppositeAlly(enemy, hero, adjacentAllies) {
    const dx = enemy.x - hero.x;
    const dy = enemy.y - hero.y;
    return adjacentAllies.some((a) => {
      const adx = a.x - hero.x;
      const ady = a.y - hero.y;
      return adx === -dx && ady === -dy;
    });
  }

  _findBestRetreatTile(enemy, hero, width, height, isWalkableForEnemy, isTrapAt) {
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    let best = null;
    let bestScore = -Infinity;
    for (const d of dirs) {
      const nx = enemy.x + d.x;
      const ny = enemy.y + d.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (!isWalkableForEnemy(nx, ny, enemy.id)) continue;
      const newDist = Math.abs(nx - hero.x) + Math.abs(ny - hero.y);
      const trapPenalty = isTrapAt(nx, ny) ? -5 : 0;
      const score = newDist * 2 + trapPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = { x: nx, y: ny };
      }
    }
    return best;
  }

  /**
   * Deterministic local AI Narrator for room entry, directives, and boss taunts.
   */
  generateRoomNarration({ floor, roomType, rng = Math.random }) {
    const { playstyle, tension } = this.metrics;
    const directiveName = this.activeDirective.name;

    const templates = {
      start: [
        `Sector ${floor} airlock cycles open. The Echo Director hums in the walls, calibrating to your cadence.`,
        `Neon conduits flicker across Floor ${floor}. Somewhere ahead, the dungeon reshapes its vanguard.`,
      ],
      shrine: [
        `A Resonant Shrine pulses with cyan light—an oasis left by the Director to test your greed or grant respite.`,
        `Static clears around an ancient Aether Conduit. Its warmth contrasts the ${tension}% tension in the dark.`,
      ],
      boss: [
        `The vault doors seal behind you. The Floor ${floor} Echo Warden locks onto your ${playstyle.toLowerCase()} signature!`,
        `Warning: Sovereign Core online. Directive "${directiveName}" feeds tactical telemetry straight to the Boss.`,
      ],
      combat: [
        `Footsteps echo in sync—the squad is executing "${directiveName}" to counter your ${playstyle.toLowerCase()} approach.`,
        `Laser trip-lines shimmer in the haze. The Director's sensors predict your next vector.`,
      ],
    };

    const pool = templates[roomType] || templates.combat;
    return pool[Math.floor(rng() * pool.length)];
  }

  generateBossTaunt({ floor, bossName }) {
    const { playstyle, aggressionIndex, kitingRatio, abilitySpam } = this.metrics;
    if (playstyle === 'RUSHER' || aggressionIndex >= 60) {
      return `${bossName}: "Reckless charge logged (${aggressionIndex}% aggression). Let my aegis shatter your momentum on Floor ${floor}!"`;
    }
    if (playstyle === 'KITER' || kitingRatio >= 48) {
      return `${bossName}: "You retreat like a shadow (${kitingRatio}% kite ratio), yet there is nowhere left to run in this chamber!"`;
    }
    if (playstyle === 'SPELLCASTER' || abilitySpam >= 55) {
      return `${bossName}: "Your chrono-circuits burn bright (${abilitySpam}% ability cadence). Watch me outlast your cooldowns!"`;
    }
    return `${bossName}: "The Director has studied every step you took to reach Floor ${floor}. Now face the Echo."`;
  }

  /**
   * Optional browser-only BYOK LLM enhancement (OpenAI or Gemini).
   * Falls back cleanly to local deterministic text if disabled or if network fails.
   */
  async enhanceNarrationWithLLM({ prompt, fallbackText }) {
    if (!this.llmConfig.enabled || !this.llmConfig.apiKey || typeof fetch !== 'function') {
      return fallbackText;
    }

    const systemPrompt =
      'You are the adaptive AI Dungeon Director of EchoDungeon, a retro-neon tactical roguelike. Reply in 1-2 punchy, atmospheric sentences (max 32 words). No markdown.';

    try {
      if (this.llmConfig.provider === 'gemini') {
        const model = this.llmConfig.model || 'gemini-2.0-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(this.llmConfig.apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nEvent: ${prompt}` }] }],
            generationConfig: { maxOutputTokens: 70, temperature: 0.8 },
          }),
        });
        if (!res.ok) return fallbackText;
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        return text || fallbackText;
      }

      // OpenAI Chat Completions
      const model = this.llmConfig.model || 'gpt-4o-mini';
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.llmConfig.apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 70,
          temperature: 0.8,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok) return fallbackText;
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      return text || fallbackText;
    } catch {
      return fallbackText;
    }
  }
}
