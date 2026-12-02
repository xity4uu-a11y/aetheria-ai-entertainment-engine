import React, { useEffect, useRef } from 'react';
import type { Creation, GameUpgradeCard } from '../types';
import { soundEngine } from '../audio/soundEngine';

export interface LiveHudSnapshot {
  hp: number;
  maxHp: number;
  score: number;
  combo: number;
  phaseLabel: string;
  energy: number; // 0-100 for overdrive/cloak
  directorMessage: string;
  bossHpPct?: number;
  coresHacked?: number;
  coresTotal?: number;
  alertLevel?: number;
}

export interface GameRunSummary {
  victory: boolean;
  score: number;
  durationSec: number;
  playstyle: string;
}

interface GameCanvasProps {
  creation: Creation;
  isRunning: boolean;
  isPaused: boolean;
  autoAim: boolean;
  appliedUpgrades: GameUpgradeCard[];
  runSeed: number;
  onHudUpdate: (hud: LiveHudSnapshot) => void;
  onRequestUpgrade: () => void;
  onGameEnd: (summary: GameRunSummary) => void;
}

interface Vec2 {
  x: number;
  y: number;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  creation,
  isRunning,
  isPaused,
  autoAim,
  appliedUpgrades,
  runSeed,
  onHudUpdate,
  onRequestUpgrade,
  onGameEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(isPaused);
  const autoAimRef = useRef(autoAim);
  const upgradesRef = useRef(appliedUpgrades);
  pausedRef.current = isPaused;
  autoAimRef.current = autoAim;
  upgradesRef.current = appliedUpgrades;

  const callbacksRef = useRef({ onHudUpdate, onRequestUpgrade, onGameEnd });
  callbacksRef.current = { onHudUpdate, onRequestUpgrade, onGameEnd };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !creation.gameSpec) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const spec = creation.gameSpec;
    const theme = creation.visualTheme;
    const W = 960;
    const H = 540;
    canvas.width = W;
    canvas.height = H;

    if (!isRunning) {
      // Render atmospheric live standby preview frame
      ctx.fillStyle = theme.bgColor;
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 360);
      grad.addColorStop(0, `${theme.primaryColor}33`);
      grad.addColorStop(0.6, `${theme.secondaryColor}15`);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `${theme.primaryColor}22`;
      for (let x = 0; x < W; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y < H; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      return;
    }

    // Core shared live state
    const keys = new Set<string>();
    const mouse: Vec2 = { x: W * 0.65, y: H * 0.5 };
    let mouseDown = false;
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let hudTimer = 0;
    let finished = false;
    let upgradeTriggered = false;
    let appliedUpgradeCount = 0;
    let screenShake = 0;

    const player = {
      x: spec.archetype === 'shadow_heist' ? 88 : W * 0.28,
      y: H / 2,
      vx: 0,
      vy: 0,
      radius: 14,
      hp: 100,
      maxHp: 100,
      energy: 100,
      invuln: 0,
      cloakTimer: 0,
      dashCooldown: 0,
      fireCooldown: 0,
      angle: 0,
      trail: [] as Array<{ x: number; y: number; a: number }>,
    };

    let score = 0;
    let combo = 1;
    let shotsFired = 0;
    let dashesUsed = 0;
    let stealthSeconds = 0;
    let directorMessage = `AI DIRECTOR: Compiled ${spec.worldTitle} for ${spec.protagonistCallsign}`;

    type Bullet = { x: number; y: number; vx: number; vy: number; fromEnemy: boolean; color: string; r: number; dmg: number };
    type Enemy = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      hp: number;
      maxHp: number;
      kind: 'chaser' | 'sniper' | 'boss' | 'rift' | 'sentinel';
      fireCd: number;
      angle: number;
      patrolOriginX?: number;
      patrolOriginY?: number;
      patrolRange?: number;
      patrolSpeed?: number;
      disabledTimer?: number;
    };
    type Particle = { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size: number };
    type Pickup = { x: number; y: number; r: number; kind: 'shard' | 'heal' | 'core'; progress: number; hacked: boolean };

    const bullets: Bullet[] = [];
    const enemies: Enemy[] = [];
    const particles: Particle[] = [];
    const pickups: Pickup[] = [];
    const obstacles: Array<{ x: number; y: number; w: number; h: number }> = [];

    // Archetype-specific level setup
    let wave = 1;
    let waveKills = 0;
    let spawnTimer = 0;
    let alertLevel = 0;
    let bossSpawned = false;
    const extractionZone = { x: W - 90, y: H / 2, r: 34 };

    const bgStars = Array.from({ length: 85 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      speed: 24 + Math.random() * 75,
      r: 0.8 + Math.random() * 1.8,
    }));

    const spawnBurst = (x: number, y: number, color: string, count = 14) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 190;
        particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.35 + Math.random() * 0.4,
          maxLife: 0.75,
          color,
          size: 2 + Math.random() * 3.5,
        });
      }
    };

    if (spec.archetype === 'shadow_heist') {
      // Architectural cover walls + 4 Neural Data Cores + 5 Patrolling AI Sentinels
      obstacles.push(
        { x: 220, y: 90, w: 32, h: 150 },
        { x: 220, y: 310, w: 32, h: 150 },
        { x: 450, y: 175, w: 120, h: 32 },
        { x: 450, y: 335, w: 120, h: 32 },
        { x: 690, y: 80, w: 32, h: 145 },
        { x: 690, y: 320, w: 32, h: 145 }
      );
      const coreCoords = [
        { x: 335, y: 110 },
        { x: 335, y: 430 },
        { x: 585, y: 110 },
        { x: 585, y: 430 },
      ];
      coreCoords.forEach((c) => {
        pickups.push({ x: c.x, y: c.y, r: 18, kind: 'core', progress: 0, hacked: false });
      });

      const sentinelDefs = [
        { x: 340, y: 265, range: 130, speed: 1.25 },
        { x: 510, y: 265, range: 95, speed: 1.5 },
        { x: 615, y: 265, range: 140, speed: 1.35 },
        { x: 785, y: 180, range: 100, speed: 1.45 },
        { x: 785, y: 365, range: 100, speed: 1.45 },
      ];
      sentinelDefs.forEach((s, idx) => {
        enemies.push({
          x: s.x,
          y: s.y,
          vx: 0,
          vy: 0,
          r: 15,
          hp: 50,
          maxHp: 50,
          kind: 'sentinel',
          fireCd: 0,
          angle: idx * 1.3,
          patrolOriginX: s.x,
          patrolOriginY: s.y,
          patrolRange: s.range,
          patrolSpeed: s.speed * spec.enemySpeedScale,
          disabledTimer: 0,
        });
      });
    } else if (spec.archetype === 'cosmic_drift') {
      // Seed initial harmonic star-shards
      for (let i = 0; i < 7; i++) {
        pickups.push({
          x: 240 + Math.random() * (W - 300),
          y: 60 + Math.random() * (H - 120),
          r: 11,
          kind: 'shard',
          progress: 0,
          hacked: false,
        });
      }
    }

    const triggerOverdrive = () => {
      if (player.energy < 45) return;
      player.energy = Math.max(0, player.energy - 55);
      soundEngine.playSfx('nova');
      screenShake = 11;
      const hasNovaUpgrade = upgradesRef.current.some((u) => u.statBoost === 'overdrive');
      const radius = hasNovaUpgrade ? 280 : 195;

      spawnBurst(player.x, player.y, theme.accentColor, 34);

      if (spec.archetype === 'shadow_heist') {
        player.cloakTimer = hasNovaUpgrade ? 4.8 : 3.4;
        enemies.forEach((e) => {
          const d = Math.hypot(e.x - player.x, e.y - player.y);
          if (d < radius) {
            e.disabledTimer = hasNovaUpgrade ? 4.5 : 3.0;
            spawnBurst(e.x, e.y, theme.primaryColor, 14);
          }
        });
        alertLevel = Math.max(0, alertLevel - 20);
        directorMessage = 'OPTICAL CLOAK + EMP BLOOM: Nearby sentinels blinded!';
      } else {
        // Clear enemy bullets & deal massive radial damage
        for (let i = bullets.length - 1; i >= 0; i--) {
          if (bullets[i].fromEnemy && Math.hypot(bullets[i].x - player.x, bullets[i].y - player.y) < radius) {
            bullets.splice(i, 1);
          }
        }
        enemies.forEach((e) => {
          const d = Math.hypot(e.x - player.x, e.y - player.y);
          if (d < radius) {
            e.hp -= hasNovaUpgrade ? 95 : 60;
            spawnBurst(e.x, e.y, theme.secondaryColor, 12);
          }
        });
        directorMessage = 'NOVA OVERDRIVE UNLEASHED · Shockwave destabilized hostile grid!';
      }
    };

    const triggerDashOrCloak = () => {
      if (spec.archetype === 'shadow_heist') {
        triggerOverdrive();
        return;
      }
      if (player.dashCooldown > 0) return;
      const hasSpeedUpgrade = upgradesRef.current.some((u) => u.statBoost === 'speed');
      player.dashCooldown = hasSpeedUpgrade ? 0.55 : 0.95;
      player.invuln = 0.28;
      dashesUsed += 1;
      soundEngine.playSfx('dash');
      const dx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const dy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const len = Math.hypot(dx, dy) || 1;
      const dirX = dx === 0 && dy === 0 ? Math.cos(player.angle) : dx / len;
      const dirY = dx === 0 && dy === 0 ? Math.sin(player.angle) : dy / len;
      player.vx = dirX * 560;
      player.vy = dirY * 560;
      spawnBurst(player.x, player.y, theme.primaryColor, 10);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keys.add(e.code);
      if (pausedRef.current || finished) return;
      if (e.code === 'Space') {
        if (spec.archetype === 'cosmic_drift') {
          mouseDown = true;
        } else {
          triggerDashOrCloak();
        }
      }
      if (e.code === 'KeyE') {
        triggerOverdrive();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'Space' && spec.archetype === 'cosmic_drift') {
        mouseDown = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * W;
      mouse.y = ((e.clientY - rect.top) / rect.height) * H;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        triggerOverdrive();
      } else {
        mouseDown = true;
      }
    };

    const onMouseUp = () => {
      mouseDown = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('contextmenu', onContextMenu);

    const endGame = (victory: boolean) => {
      if (finished) return;
      finished = true;
      soundEngine.playSfx(victory ? 'victory' : 'hit');
      const playstyle =
        spec.archetype === 'shadow_heist'
          ? alertLevel < 35
            ? 'Ghost Infiltrator'
            : 'Daring Saboteur'
          : dashesUsed >= 6
            ? 'Kinetic Phantom'
            : shotsFired > 45
              ? 'Relentless Striker'
              : 'Harmonic Tactician';
      callbacksRef.current.onGameEnd({
        victory,
        score: Math.round(score),
        durationSec: Math.max(1, Math.round(elapsed)),
        playstyle,
      });
    };

    const spawnArenaEnemy = () => {
      const side = Math.floor(Math.random() * 4);
      let x = W + 24;
      let y = Math.random() * H;
      if (side === 0) {
        x = Math.random() * W;
        y = -24;
      } else if (side === 1) {
        x = Math.random() * W;
        y = H + 24;
      } else if (side === 2) {
        x = -24;
        y = Math.random() * H;
      }
      const isSniper = Math.random() < (wave >= 2 ? 0.36 : 0.18);
      enemies.push({
        x,
        y,
        vx: 0,
        vy: 0,
        r: isSniper ? 15 : 13,
        hp: (isSniper ? 38 : 26) * spec.difficultyScale,
        maxHp: (isSniper ? 38 : 26) * spec.difficultyScale,
        kind: isSniper ? 'sniper' : 'chaser',
        fireCd: 1.2 + Math.random(),
        angle: 0,
      });
    };

    const spawnBoss = () => {
      if (bossSpawned) return;
      bossSpawned = true;
      soundEngine.playSfx('alert');
      screenShake = 12;
      const bossHp = Math.round(420 * spec.difficultyScale);
      enemies.push({
        x: W - 120,
        y: H / 2,
        vx: 0,
        vy: 85,
        r: 34,
        hp: bossHp,
        maxHp: bossHp,
        kind: 'boss',
        fireCd: 1.1,
        angle: 0,
      });
      directorMessage = `BOSS BREACH: ${spec.nemesisName} has entered ${spec.worldTitle}!`;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000);
      lastTs = now;

      // Apply newly picked roguelite upgrade bonuses instantaneously
      if (upgradesRef.current.length > appliedUpgradeCount) {
        const newest = upgradesRef.current[upgradesRef.current.length - 1];
        appliedUpgradeCount = upgradesRef.current.length;
        if (newest.statBoost === 'shield') {
          player.maxHp += 25;
          player.hp = Math.min(player.maxHp, player.hp + 40);
        }
        directorMessage = `UPGRADE INSTALLED: ${newest.title} synced to neural rig!`;
        spawnBurst(player.x, player.y, theme.primaryColor, 24);
      }

      if (!pausedRef.current && !finished) {
        elapsed += dt;
        player.invuln = Math.max(0, player.invuln - dt);
        player.cloakTimer = Math.max(0, player.cloakTimer - dt);
        player.dashCooldown = Math.max(0, player.dashCooldown - dt);
        player.fireCooldown = Math.max(0, player.fireCooldown - dt);
        player.energy = Math.min(100, player.energy + dt * 11);
        screenShake = Math.max(0, screenShake - dt * 28);

        const hasFireUpgrade = upgradesRef.current.some((u) => u.statBoost === 'firepower');
        const hasSpeedUpgrade = upgradesRef.current.some((u) => u.statBoost === 'speed');

        // Movement input
        const ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        const iy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
        const inputLen = Math.hypot(ix, iy) || 1;
        const moveSpeed = (spec.archetype === 'shadow_heist' ? 235 : 275) * (hasSpeedUpgrade ? 1.24 : 1);

        if (spec.archetype === 'cosmic_drift') {
          // Silky inertial space drift
          player.vx += (ix / inputLen) * (ix || iy ? moveSpeed * 4.5 * dt : 0);
          player.vy += (iy / inputLen) * (ix || iy ? moveSpeed * 4.5 * dt : 0);
          player.vx *= Math.pow(0.08, dt);
          player.vy *= Math.pow(0.08, dt);
        } else {
          player.vx = player.vx * 0.78 + (ix ? (ix / inputLen) * moveSpeed * 0.22 : 0);
          player.vy = player.vy * 0.78 + (iy ? (iy / inputLen) * moveSpeed * 0.22 : 0);
        }

        const nextX = Math.max(22, Math.min(W - 22, player.x + player.vx * dt));
        const nextY = Math.max(22, Math.min(H - 22, player.y + player.vy * dt));

        // Obstacle collision (shadow_heist cover pillars)
        const collidesRect = (cx: number, cy: number, r: number) =>
          obstacles.some((o) => cx + r > o.x && cx - r < o.x + o.w && cy + r > o.y && cy - r < o.y + o.h);

        if (!collidesRect(nextX, player.y, player.radius)) player.x = nextX;
        if (!collidesRect(player.x, nextY, player.radius)) player.y = nextY;

        player.trail.push({ x: player.x, y: player.y, a: 0.75 });
        if (player.trail.length > 14) player.trail.shift();
        player.trail.forEach((tr) => (tr.a *= 0.88));

        // Aiming + Auto-Aim assistance
        if (spec.archetype !== 'shadow_heist') {
          let aimX = mouse.x;
          let aimY = mouse.y;
          if (autoAimRef.current && enemies.length > 0) {
            let closest = enemies[0];
            let bestDist = Infinity;
            for (const e of enemies) {
              const d = Math.hypot(e.x - player.x, e.y - player.y);
              if (d < bestDist) {
                bestDist = d;
                closest = e;
              }
            }
            aimX = closest.x;
            aimY = closest.y;
          }
          player.angle = Math.atan2(aimY - player.y, aimX - player.x);

          const shouldFire = mouseDown || (autoAimRef.current && enemies.length > 0);
          if (shouldFire && player.fireCooldown <= 0) {
            player.fireCooldown = hasFireUpgrade ? 0.14 : 0.2;
            shotsFired += 1;
            soundEngine.playSfx('shoot');
            const angles = hasFireUpgrade
              ? [player.angle - 0.14, player.angle, player.angle + 0.14]
              : [player.angle];
            angles.forEach((a) => {
              bullets.push({
                x: player.x + Math.cos(a) * 16,
                y: player.y + Math.sin(a) * 16,
                vx: Math.cos(a) * 580,
                vy: Math.sin(a) * 580,
                fromEnemy: false,
                color: theme.primaryColor,
                r: hasFireUpgrade ? 5 : 4,
                dmg: hasFireUpgrade ? 18 : 16,
              });
            });
          }
        } else if (ix || iy) {
          player.angle = Math.atan2(iy, ix);
        }

        // === ARCHETYPE 1: NEON ARENA ===
        if (spec.archetype === 'neon_arena') {
          spawnTimer -= dt * 1000;
          if (!bossSpawned && spawnTimer <= 0 && enemies.length < 7 + wave * 2) {
            spawnArenaEnemy();
            spawnTimer = Math.max(460, spec.spawnCadence - wave * 120);
          }
          if (wave === 1 && waveKills >= 8 && !upgradeTriggered) {
            upgradeTriggered = true;
            wave = 2;
            callbacksRef.current.onRequestUpgrade();
          } else if (wave === 2 && waveKills >= 17 && !bossSpawned) {
            wave = 3;
            spawnBoss();
          }
        }

        // === ARCHETYPE 2: SHADOW HEIST ===
        if (spec.archetype === 'shadow_heist') {
          let spotted = false;
          enemies.forEach((e) => {
            if (e.disabledTimer && e.disabledTimer > 0) {
              e.disabledTimer = Math.max(0, e.disabledTimer - dt);
              return;
            }
            const t = elapsed * (e.patrolSpeed || 1.2);
            e.y = (e.patrolOriginY || H / 2) + Math.sin(t) * (e.patrolRange || 90);
            e.angle = Math.sin(t * 0.85) * 1.4 + Math.PI;

            // Vision cone detection
            if (player.cloakTimer <= 0) {
              const dx = player.x - e.x;
              const dy = player.y - e.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 165) {
                const angToPlayer = Math.atan2(dy, dx);
                let diff = angToPlayer - e.angle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                if (Math.abs(diff) < 0.42) {
                  spotted = true;
                }
              }
            }
          });

          if (spotted) {
            alertLevel = Math.min(100, alertLevel + dt * 44 * spec.difficultyScale);
            player.hp = Math.max(0, player.hp - dt * 18);
            screenShake = 3;
            directorMessage = `SENTINEL LOCK! Press [SPACE] for Optical Cloak / EMP!`;
            if (alertLevel >= 100 || player.hp <= 0) {
              endGame(false);
            }
          } else {
            stealthSeconds += dt;
            alertLevel = Math.max(0, alertLevel - dt * 10);
          }

          // Decrypt neural data cores when standing nearby
          let hackedCount = 0;
          pickups.forEach((p) => {
            if (p.hacked) {
              hackedCount++;
              return;
            }
            const d = Math.hypot(p.x - player.x, p.y - player.y);
            if (d < 46) {
              p.progress = Math.min(1, p.progress + dt * 0.85);
              if (p.progress >= 1) {
                p.hacked = true;
                hackedCount++;
                score += 850;
                soundEngine.playSfx('pickup');
                spawnBurst(p.x, p.y, theme.primaryColor, 22);
                directorMessage = `DATA CORE DECRYPTED (${hackedCount}/4) · Security lattice weakening!`;
                if (hackedCount === 2 && !upgradeTriggered) {
                  upgradeTriggered = true;
                  callbacksRef.current.onRequestUpgrade();
                }
              }
            }
          });

          // Extraction portal check once all 4 cores are hacked
          if (hackedCount === pickups.length) {
            directorMessage = `ALL CORES DECRYPTED! Reach the glowing Extraction Portal on the right!`;
            if (Math.hypot(player.x - extractionZone.x, player.y - extractionZone.y) < extractionZone.r + 14) {
              score += 1200 + Math.round((100 - alertLevel) * 12);
              endGame(true);
            }
          }
        }

        // === ARCHETYPE 3: COSMIC DRIFT ===
        if (spec.archetype === 'cosmic_drift') {
          spawnTimer -= dt * 1000;
          if (spawnTimer <= 0 && enemies.length < 6 && !bossSpawned) {
            enemies.push({
              x: W + 30,
              y: 50 + Math.random() * (H - 100),
              vx: -(95 + Math.random() * 85) * spec.enemySpeedScale,
              vy: (Math.random() - 0.5) * 60,
              r: 18 + Math.random() * 10,
              hp: 34 * spec.difficultyScale,
              maxHp: 34 * spec.difficultyScale,
              kind: 'rift',
              fireCd: 2.0,
              angle: 0,
            });
            spawnTimer = 950;
          }
          // Replenish luminous star-shards
          if (pickups.length < 6) {
            pickups.push({
              x: W + 15,
              y: 50 + Math.random() * (H - 100),
              r: 11,
              kind: 'shard',
              progress: 0,
              hacked: false,
            });
          }
          for (let i = pickups.length - 1; i >= 0; i--) {
            const p = pickups[i];
            p.x -= 65 * dt;
            const d = Math.hypot(p.x - player.x, p.y - player.y);
            if (d < (hasSpeedUpgrade ? 120 : 65)) {
              p.x += ((player.x - p.x) / (d || 1)) * 220 * dt;
              p.y += ((player.y - p.y) / (d || 1)) * 220 * dt;
            }
            if (d < player.radius + p.r + 4) {
              score += 180 * combo;
              combo = Math.min(8, combo + 1);
              player.energy = Math.min(100, player.energy + 14);
              soundEngine.playSfx('pickup');
              spawnBurst(p.x, p.y, theme.secondaryColor, 12);
              pickups.splice(i, 1);
            } else if (p.x < -30) {
              pickups.splice(i, 1);
            }
          }
          if (score >= 1100 && !upgradeTriggered) {
            upgradeTriggered = true;
            callbacksRef.current.onRequestUpgrade();
          }
          if (score >= 2200 && !bossSpawned) {
            spawnBoss();
          }
        }

        // Enemy Updates (Arena + Cosmic + Boss)
        if (spec.archetype !== 'shadow_heist') {
          for (let i = enemies.length - 1; i >= 0; i--) {
            const e = enemies[i];
            const dx = player.x - e.x;
            const dy = player.y - e.y;
            const dist = Math.hypot(dx, dy) || 1;
            e.angle = Math.atan2(dy, dx);

            if (e.kind === 'chaser') {
              const spd = 128 * spec.enemySpeedScale;
              e.x += (dx / dist) * spd * dt;
              e.y += (dy / dist) * spd * dt;
            } else if (e.kind === 'sniper') {
              const spd = dist > 230 ? 92 : dist < 150 ? -70 : 0;
              e.x += (dx / dist) * spd * dt;
              e.y += (dy / dist) * spd * dt;
              e.fireCd -= dt;
              if (e.fireCd <= 0) {
                e.fireCd = 2.0 / spec.difficultyScale;
                bullets.push({
                  x: e.x,
                  y: e.y,
                  vx: (dx / dist) * 265,
                  vy: (dy / dist) * 265,
                  fromEnemy: true,
                  color: theme.accentColor,
                  r: 5,
                  dmg: 14,
                });
              }
            } else if (e.kind === 'rift') {
              e.x += e.vx * dt;
              e.y += e.vy * dt;
              if (e.y < 30 || e.y > H - 30) e.vy *= -1;
              if (e.x < -40) {
                enemies.splice(i, 1);
                continue;
              }
            } else if (e.kind === 'boss') {
              e.x += (W * 0.78 - e.x) * 1.4 * dt;
              e.y += e.vy * dt;
              if (e.y < 80 || e.y > H - 80) e.vy *= -1;
              e.fireCd -= dt;
              if (e.fireCd <= 0) {
                e.fireCd = 1.25 / spec.difficultyScale;
                const spread = 5;
                for (let b = 0; b < spread; b++) {
                  const a = e.angle + (b - (spread - 1) / 2) * 0.24;
                  bullets.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 270,
                    vy: Math.sin(a) * 270,
                    fromEnemy: true,
                    color: theme.accentColor,
                    r: 6,
                    dmg: 14,
                  });
                }
              }
            }

            // Player contact damage
            if (player.invuln <= 0 && dist < player.radius + e.r) {
              player.hp -= e.kind === 'boss' ? 20 : 14;
              player.invuln = 0.7;
              combo = 1;
              screenShake = 9;
              soundEngine.playSfx('hit');
              spawnBurst(player.x, player.y, '#ef4444', 18);
              if (e.kind !== 'boss') e.hp = 0;
              if (player.hp <= 0) endGame(false);
            }

            if (e.hp <= 0) {
              const isBoss = e.kind === 'boss';
              spawnBurst(e.x, e.y, isBoss ? theme.accentColor : theme.secondaryColor, isBoss ? 48 : 16);
              score += (isBoss ? 1800 : 160) * combo;
              combo = Math.min(10, combo + 1);
              waveKills += 1;
              enemies.splice(i, 1);
              if (isBoss) {
                directorMessage = `VICTORY! ${spec.nemesisName} neutralized — ${spec.relicName} secured!`;
                endGame(true);
              }
            }
          }
        }

        // Bullets update & collision
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) {
            bullets.splice(i, 1);
            continue;
          }
          if (b.fromEnemy) {
            if (player.invuln <= 0 && Math.hypot(b.x - player.x, b.y - player.y) < player.radius + b.r) {
              player.hp -= b.dmg;
              player.invuln = 0.55;
              combo = 1;
              screenShake = 7;
              soundEngine.playSfx('hit');
              spawnBurst(player.x, player.y, '#ef4444', 14);
              bullets.splice(i, 1);
              if (player.hp <= 0) endGame(false);
            }
          } else {
            let hit = false;
            for (const e of enemies) {
              if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.r) {
                e.hp -= b.dmg;
                hit = true;
                spawnBurst(b.x, b.y, theme.primaryColor, 5);
                break;
              }
            }
            if (hit) bullets.splice(i, 1);
          }
        }

        // Particles update
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= 0.94;
          pt.vy *= 0.94;
          pt.life -= dt;
          if (pt.life <= 0) particles.splice(i, 1);
        }

        // Push HUD telemetry every ~100ms
        hudTimer += dt;
        if (hudTimer >= 0.1) {
          hudTimer = 0;
          const boss = enemies.find((e) => e.kind === 'boss');
          const coresHacked = pickups.filter((p) => p.kind === 'core' && p.hacked).length;
          callbacksRef.current.onHudUpdate({
            hp: Math.max(0, Math.round(player.hp)),
            maxHp: player.maxHp,
            score: Math.round(score),
            combo,
            phaseLabel:
              spec.archetype === 'shadow_heist'
                ? `INFILTRATION · ${coresHacked}/4 CORES`
                : boss
                  ? `BOSS · ${spec.nemesisName.toUpperCase()}`
                  : spec.archetype === 'cosmic_drift'
                    ? `DRIFT RESONANCE · ${Math.min(100, Math.round((score / 2200) * 100))}%`
                    : `WAVE ${wave} / 3`,
            energy: Math.round(player.energy),
            directorMessage,
            bossHpPct: boss ? Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)) : undefined,
            coresHacked: spec.archetype === 'shadow_heist' ? coresHacked : undefined,
            coresTotal: spec.archetype === 'shadow_heist' ? 4 : undefined,
            alertLevel: spec.archetype === 'shadow_heist' ? Math.round(alertLevel) : undefined,
          });
        }
      }

      // === RENDER 60FPS PLAYABLE CANVAS ===
      ctx.save();
      if (screenShake > 0.2) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
      }

      ctx.fillStyle = theme.bgColor;
      ctx.fillRect(0, 0, W, H);

      // Ambient radial aura
      const bgGlow = ctx.createRadialGradient(player.x, player.y, 15, player.x, player.y, 380);
      bgGlow.addColorStop(0, `${theme.primaryColor}1d`);
      bgGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, W, H);

      // Parallax stars or cyber grid
      if (spec.archetype === 'cosmic_drift') {
        bgStars.forEach((s) => {
          if (!pausedRef.current) {
            s.x -= s.speed * dt;
            if (s.x < 0) {
              s.x = W;
              s.y = Math.random() * H;
            }
          }
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        ctx.strokeStyle = `${theme.primaryColor}18`;
        ctx.lineWidth = 1;
        for (let x = 0; x <= W; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();
        }
        for (let y = 0; y <= H; y += 48) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
      }

      // Shadow Heist Obstacles & Extraction Portal
      if (spec.archetype === 'shadow_heist') {
        obstacles.forEach((o) => {
          ctx.fillStyle = 'rgba(14, 18, 34, 0.95)';
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.strokeStyle = `${theme.primaryColor}55`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(o.x, o.y, o.w, o.h);
        });

        const allHacked = pickups.every((p) => p.hacked);
        ctx.save();
        ctx.strokeStyle = allHacked ? '#34d399' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = allHacked ? 3 : 1.5;
        ctx.beginPath();
        ctx.arc(extractionZone.x, extractionZone.y, extractionZone.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = allHacked ? 'rgba(52, 211, 153, 0.2)' : 'rgba(255,255,255,0.03)';
        ctx.fill();
        ctx.fillStyle = allHacked ? '#6ee7b7' : '#71717a';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(allHacked ? 'EXTRACT' : 'LOCKED', extractionZone.x, extractionZone.y + 4);
        ctx.restore();
      }

      // Pickups (Data Cores / Star Shards)
      pickups.forEach((p) => {
        if (p.kind === 'core') {
          ctx.save();
          ctx.strokeStyle = p.hacked ? '#34d399' : theme.primaryColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.stroke();
          if (p.progress > 0 && !p.hacked) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.progress);
            ctx.stroke();
          }
          ctx.fillStyle = p.hacked ? '#34d39944' : `${theme.primaryColor}33`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r - 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Glowing star-shard diamond
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(elapsed * 2.5);
          ctx.fillStyle = theme.secondaryColor;
          ctx.shadowColor = theme.secondaryColor;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(0, -p.r);
          ctx.lineTo(p.r * 0.7, 0);
          ctx.lineTo(0, p.r);
          ctx.lineTo(-p.r * 0.7, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });

      // Enemies + Sentinel Vision Cones + Boss
      enemies.forEach((e) => {
        ctx.save();
        if (e.kind === 'sentinel') {
          // Draw rotating red/amber laser vision cone if active
          if (!e.disabledTimer || e.disabledTimer <= 0) {
            ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.arc(e.x, e.y, 165, e.angle - 0.42, e.angle + 0.42);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = e.disabledTimer && e.disabledTimer > 0 ? '#52525b' : '#f43f5e';
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.kind === 'boss') {
          ctx.translate(e.x, e.y);
          ctx.rotate(elapsed * 1.4);
          ctx.strokeStyle = theme.accentColor;
          ctx.lineWidth = 3;
          ctx.shadowColor = theme.accentColor;
          ctx.shadowBlur = 20;
          ctx.strokeRect(-e.r, -e.r, e.r * 2, e.r * 2);
          ctx.rotate(-elapsed * 2.6);
          ctx.fillStyle = '#18091c';
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = theme.secondaryColor;
          ctx.stroke();
        } else {
          ctx.translate(e.x, e.y);
          ctx.rotate(e.angle);
          ctx.fillStyle = e.kind === 'sniper' ? theme.accentColor : e.kind === 'rift' ? '#a855f7' : theme.secondaryColor;
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(e.r, 0);
          ctx.lineTo(-e.r * 0.85, -e.r * 0.85);
          ctx.lineTo(-e.r * 0.45, 0);
          ctx.lineTo(-e.r * 0.85, e.r * 0.85);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      });

      // Bullets
      bullets.forEach((b) => {
        ctx.save();
        ctx.fillStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Player afterimage trail
      player.trail.forEach((tr, i) => {
        ctx.fillStyle = `${theme.primaryColor}${Math.floor((i / player.trail.length) * 55).toString(16).padStart(2, '0')}`;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, player.radius * (0.4 + (i / player.trail.length) * 0.5), 0, Math.PI * 2);
        ctx.fill();
      });

      // Player Vessel / Agent Avatar
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.angle);
      ctx.globalAlpha = player.cloakTimer > 0 ? 0.35 : player.invuln > 0 ? 0.65 : 1;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = theme.primaryColor;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = theme.primaryColor;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(player.radius + 4, 0);
      ctx.lineTo(-player.radius, -player.radius * 0.82);
      ctx.lineTo(-player.radius * 0.45, 0);
      ctx.lineTo(-player.radius, player.radius * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Particles
      particles.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [creation.id, isRunning, runSeed]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block rounded-2xl cursor-crosshair select-none"
      aria-label="Playable real-time procedural AI video game canvas"
    />
  );
};
