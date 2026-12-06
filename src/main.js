/**
 * EchoDungeon AI — Main Browser Entrypoint
 * Connects GameEngine, DungeonRenderer, SynthAudio, Keyboard/Mouse Controls,
 * Live AI Director Telemetry HUD, and Optional BYOK LLM DM.
 */

import { GameEngine, TILE } from './game-engine.js';
import { DungeonRenderer } from './renderer.js';
import { SynthAudio } from './audio.js';

const engine = new GameEngine({ seed: 'ECHO-2027' });
const audio = new SynthAudio(); // muted by default

const canvas = document.getElementById('game-canvas');
const minimapCanvas = document.getElementById('minimap-canvas');
const renderer = new DungeonRenderer(canvas, minimapCanvas);

// DOM references
const elFloor = document.getElementById('hud-floor');
const elTurn = document.getElementById('hud-turn');
const elScore = document.getElementById('hud-score');
const elKills = document.getElementById('hud-kills');
const elSeedInput = document.getElementById('seed-input');

const elBarHp = document.getElementById('bar-hp');
const elTxtHp = document.getElementById('txt-hp');
const elBarEn = document.getElementById('bar-en');
const elTxtEn = document.getElementById('txt-en');
const elTxtLvl = document.getElementById('txt-lvl');
const elTxtAtk = document.getElementById('txt-atk');
const elTxtDef = document.getElementById('txt-def');
const elTxtXp = document.getElementById('txt-xp');
const elRelics = document.getElementById('relics-strip');

const btnSlash = document.getElementById('ab-slash');
const btnDash = document.getElementById('ab-dash');
const btnPulse = document.getElementById('ab-pulse');
const btnWait = document.getElementById('btn-wait');
const btnDescend = document.getElementById('btn-descend');

const elDirPlaystyle = document.getElementById('dir-playstyle');
const elDirCard = document.getElementById('directive-card');
const elDirName = document.getElementById('dir-name');
const elDirBadge = document.getElementById('dir-badge');
const elDirSummary = document.getElementById('dir-summary');
const elDirReasons = document.getElementById('dir-reasons');
const elSquadWeights = document.getElementById('squad-weights');
const elHpTrend = document.getElementById('hp-trend-badge');
const elEventLog = document.getElementById('event-log');

const elEndOverlay = document.getElementById('end-overlay');
const elEndBadge = document.getElementById('end-badge');
const elEndTitle = document.getElementById('end-title');
const elEndSummary = document.getElementById('end-summary');
const elEndStats = document.getElementById('end-stats');

const btnAudio = document.getElementById('btn-audio');
const btnLlm = document.getElementById('btn-llm');
const llmModal = document.getElementById('llm-modal');
const llmProvider = document.getElementById('llm-provider');
const llmKey = document.getElementById('llm-key');

let dashAimMode = false;

function randomSeed() {
  const words = ['ECHO', 'NEON', 'PULSE', 'AEGIS', 'CHRONO', 'NOVA'];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Math.floor(1000 + Math.random() * 9000);
  return `${w}-${n}`;
}

function setDashAim(active) {
  dashAimMode = active;
  renderer.dashAimMode = active;
  btnDash.classList.toggle('active-aim', active);
}

async function processAfterAction() {
  const events = engine.drainEvents();
  renderer.ingestEvents(events, audio);
  syncHUD();

  // Optional browser-only BYOK LLM enhancement for room narration / boss taunts
  if (engine.director.llmConfig.enabled) {
    for (const ev of events) {
      if (ev.type === 'room_enter' || ev.type === 'boss_taunt') {
        const snap = engine.director.getSnapshot();
        const prompt =
          ev.type === 'boss_taunt'
            ? `Boss ${ev.bossName} taunts a ${snap.metrics.playstyle} player on Floor ${engine.floor} (Aggression ${snap.metrics.aggressionIndex}%, Kiting ${snap.metrics.kitingRatio}%).`
            : `Player enters a ${ev.roomType} room on Floor ${engine.floor}. Active Director Directive: ${snap.directive.name}.`;
        const enhanced = await engine.director.enhanceNarrationWithLLM({
          prompt,
          fallbackText: ev.text,
        });
        if (enhanced && enhanced !== ev.text) {
          engine.addLog(`[AI DM] ${enhanced}`, ev.type === 'boss_taunt' ? 'boss' : 'narrator');
          syncHUD();
        }
      }
    }
  }
}

function syncHUD() {
  const state = engine.getState();
  const { hero, director, map } = state;

  elFloor.textContent = `${state.floor} / ${state.targetFloorVictory}`;
  elTurn.textContent = String(state.turn);
  elScore.textContent = String(state.score);
  elKills.textContent = String(state.kills);

  // Vitals
  const hpPct = Math.max(0, Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100));
  const enPct = Math.max(0, Math.min(100, (hero.energy / Math.max(1, hero.maxEnergy)) * 100));
  elBarHp.style.width = `${hpPct}%`;
  elTxtHp.textContent = `${hero.hp}/${hero.maxHp}`;
  elBarEn.style.width = `${enPct}%`;
  elTxtEn.textContent = `${hero.energy}/${hero.maxEnergy}`;
  elTxtLvl.textContent = String(hero.level);
  elTxtAtk.textContent = String(hero.atk);
  elTxtDef.textContent = String(hero.def);
  elTxtXp.textContent = `XP ${hero.xp}/${hero.xpToNext}`;

  // Abilities cooldowns & energy availability
  const updateAb = (btn, cdId, cost, cd) => {
    const cdEl = document.getElementById(cdId);
    if (cd > 0) {
      cdEl.textContent = `${cd}t`;
      cdEl.classList.remove('hidden');
      btn.disabled = true;
    } else {
      cdEl.classList.add('hidden');
      btn.disabled = state.status !== 'playing' || hero.energy < cost;
    }
  };
  updateAb(btnSlash, 'cd-slash', 2, hero.cooldowns.slash);
  updateAb(btnDash, 'cd-dash', 3, hero.cooldowns.dash);
  updateAb(btnPulse, 'cd-pulse', 4, hero.cooldowns.pulse);

  // Descend button visibility
  const onStairs = hero.x === map.stairsPos.x && hero.y === map.stairsPos.y;
  const bossAlive = map.enemies.some((e) => e.type === 'boss' && e.hp > 0);
  btnDescend.classList.toggle('hidden', !onStairs || bossAlive || state.status !== 'playing');

  // Relics
  if (hero.relics.length === 0) {
    elRelics.innerHTML = '<span class="relic-empty">No relics yet</span>';
  } else {
    elRelics.innerHTML = hero.relics
      .map(
        (r) =>
          `<span class="relic-pill" style="border-color:${r.color}" title="${r.desc}">${r.name}</span>`
      )
      .join('');
  }

  // AI Director Telemetry Panel
  const m = director.metrics;
  const d = director.directive;
  elDirPlaystyle.textContent = m.playstyle;
  elDirName.textContent = d.name;
  elDirBadge.textContent = d.badge;
  elDirSummary.textContent = d.summary;
  elDirCard.style.borderLeftColor = d.color;
  elDirReasons.innerHTML = director.reasons.map((r) => `<li>${r}</li>`).join('');

  document.getElementById('m-agg').textContent = `${m.aggressionIndex}%`;
  document.getElementById('mf-agg').style.width = `${m.aggressionIndex}%`;
  document.getElementById('m-kite').textContent = `${m.kitingRatio}%`;
  document.getElementById('mf-kite').style.width = `${m.kitingRatio}%`;
  document.getElementById('m-spam').textContent = `${m.abilitySpam}%`;
  document.getElementById('mf-spam').style.width = `${m.abilitySpam}%`;
  document.getElementById('m-tension').textContent = `${m.tension}%`;
  document.getElementById('mf-tension').style.width = `${m.tension}%`;

  const sw = d.spawnWeights;
  elSquadWeights.innerHTML = `
    <span>Flank ${Math.round(sw.flanker * 100)}%</span>
    <span>Shield ${Math.round(sw.shieldbearer * 100)}%</span>
    <span>Stalk ${Math.round(sw.stalker * 100)}%</span>
    <span>Weave ${Math.round(sw.weaver * 100)}%</span>
  `;

  elHpTrend.textContent = `HP: ${m.hpTrend.toUpperCase()}`;

  // Event Log
  elEventLog.innerHTML = state.logs
    .slice(0, 18)
    .map((l) => `<div class="log-item ${l.kind}">[T${l.turn}] ${l.text}</div>`)
    .join('');

  // End Overlay
  if (state.status === 'gameover' || state.status === 'victory') {
    elEndOverlay.classList.remove('hidden');
    elEndBadge.textContent = state.status === 'victory' ? 'DIRECTOR OUTSMARTED' : 'SIGNAL LOST';
    elEndTitle.textContent = state.status === 'victory' ? 'Victory in EchoDungeon!' : 'System Neutralized';
    elEndSummary.textContent =
      state.status === 'victory'
        ? `You conquered all ${state.targetFloorVictory} floors despite the AI Director profiling you as a ${m.playstyle} and countering with "${d.name}".`
        : `Fallen on Floor ${state.floor}. The AI Director classified your style as ${m.playstyle} and countered with "${d.name}".`;
    elEndStats.innerHTML = `
      <div class="end-stat">Final Score<strong>${state.score}</strong></div>
      <div class="end-stat">Enemies Defeated<strong>${state.kills}</strong></div>
      <div class="end-stat">Hero Level<strong>LVL ${hero.level}</strong></div>
      <div class="end-stat">Director Profile<strong>${m.playstyle}</strong></div>
    `;
  } else {
    elEndOverlay.classList.add('hidden');
  }
}

function startNewRun(seed) {
  setDashAim(false);
  elSeedInput.value = seed;
  engine.newGame(seed);
  processAfterAction();
}

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (document.activeElement === elSeedInput || !llmModal.classList.contains('hidden')) return;

  const key = e.key.toLowerCase();
  let dir = null;
  if (key === 'w' || key === 'arrowup') dir = { x: 0, y: -1 };
  else if (key === 's' || key === 'arrowdown') dir = { x: 0, y: 1 };
  else if (key === 'a' || key === 'arrowleft') dir = { x: -1, y: 0 };
  else if (key === 'd' || key === 'arrowright') dir = { x: 1, y: 0 };

  if (dir) {
    e.preventDefault();
    if (dashAimMode) {
      setDashAim(false);
      engine.useAbility('dash', dir);
    } else {
      engine.moveHero(dir.x, dir.y);
    }
    processAfterAction();
    return;
  }

  if (key === '1') {
    setDashAim(false);
    engine.useAbility('slash');
    processAfterAction();
  } else if (key === '2') {
    // Toggle directional aim or dash immediately on second press
    if (dashAimMode) {
      setDashAim(false);
      engine.useAbility('dash');
      processAfterAction();
    } else {
      setDashAim(true);
      engine.addLog('Phase Dash armed: press a direction (WASD/Arrows) or click a tile to blink!', 'info');
      syncHUD();
    }
  } else if (key === '3') {
    setDashAim(false);
    engine.useAbility('pulse');
    processAfterAction();
  } else if (key === ' ') {
    e.preventDefault();
    setDashAim(false);
    engine.waitTurn();
    processAfterAction();
  } else if (key === 'e') {
    setDashAim(false);
    engine.descendStairs();
    processAfterAction();
  } else if (key === 'r') {
    startNewRun(elSeedInput.value || randomSeed());
  } else if (key === 'escape') {
    setDashAim(false);
  }
});

// Mouse Controls (Hover + Click-to-Move / Attack / Dash)
canvas.addEventListener('mousemove', (e) => {
  renderer.hoverTile = renderer.screenToTile(e.clientX, e.clientY);
});

canvas.addEventListener('mouseleave', () => {
  renderer.hoverTile = null;
});

canvas.addEventListener('click', (e) => {
  const tile = renderer.screenToTile(e.clientX, e.clientY);
  if (tile.x < 0 || tile.y < 0 || tile.x >= engine.width || tile.y >= engine.height) return;

  if (dashAimMode) {
    const dx = tile.x - engine.hero.x;
    const dy = tile.y - engine.hero.y;
    const dir = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
    setDashAim(false);
    engine.useAbility('dash', dir);
    processAfterAction();
    return;
  }

  engine.moveTowardTile(tile.x, tile.y);
  processAfterAction();
});

// HUD Button Listeners
btnSlash.addEventListener('click', () => {
  setDashAim(false);
  engine.useAbility('slash');
  processAfterAction();
});

btnDash.addEventListener('click', () => {
  if (dashAimMode) {
    setDashAim(false);
    engine.useAbility('dash');
    processAfterAction();
  } else {
    setDashAim(true);
    engine.addLog('Phase Dash armed: press WASD/Arrows or click target direction!', 'info');
    syncHUD();
  }
});

btnPulse.addEventListener('click', () => {
  setDashAim(false);
  engine.useAbility('pulse');
  processAfterAction();
});

btnWait.addEventListener('click', () => {
  setDashAim(false);
  engine.waitTurn();
  processAfterAction();
});

btnDescend.addEventListener('click', () => {
  setDashAim(false);
  engine.descendStairs();
  processAfterAction();
});

document.getElementById('btn-new-run').addEventListener('click', () => {
  startNewRun(elSeedInput.value.trim() || randomSeed());
});

document.getElementById('btn-play-again').addEventListener('click', () => {
  startNewRun(randomSeed());
});

document.getElementById('btn-replay-seed').addEventListener('click', () => {
  startNewRun(elSeedInput.value.trim() || 'ECHO-2027');
});

btnAudio.addEventListener('click', () => {
  const muted = audio.toggleMute();
  btnAudio.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
});

// BYOK LLM Modal
btnLlm.addEventListener('click', () => llmModal.classList.remove('hidden'));
document.getElementById('llm-close').addEventListener('click', () => llmModal.classList.add('hidden'));
document.getElementById('llm-disable').addEventListener('click', () => {
  llmKey.value = '';
  engine.director.configureLLM({ enabled: false });
  btnLlm.textContent = 'AI DM: Local';
  llmModal.classList.add('hidden');
});
document.getElementById('llm-save').addEventListener('click', () => {
  const key = llmKey.value.trim();
  const provider = llmProvider.value;
  engine.director.configureLLM({ enabled: Boolean(key), provider, apiKey: key });
  btnLlm.textContent = key ? `AI DM: ${provider.toUpperCase()}` : 'AI DM: Local';
  llmModal.classList.add('hidden');
});

// Render Loop
window.addEventListener('resize', () => renderer.resize());
renderer.resize();
syncHUD();

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  renderer.render(engine.getState(), dt, now / 1000);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
