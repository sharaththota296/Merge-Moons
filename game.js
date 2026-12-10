(() => {
  'use strict';

  // =========================================================================
  // 1. YOUTUBE PLAYABLES SDK WRAPPER (Safe fallback for standalone browsers)
  // =========================================================================
  const hasYT = () => typeof window.ytgame !== 'undefined' && window.ytgame !== null;

  const YT = {
    isAudioEnabled: true,
    firstFrameSent: false,
    gameReadySent: false,

    init(onPauseCb, onResumeCb, onAudioChangeCb) {
      if (!hasYT()) return;
      try {
        if (window.ytgame.system) {
          if (typeof window.ytgame.system.isAudioEnabled === 'function') {
            this.isAudioEnabled = Boolean(window.ytgame.system.isAudioEnabled());
          }
          if (typeof window.ytgame.system.onAudioEnabledChange === 'function') {
            window.ytgame.system.onAudioEnabledChange((enabled) => {
              this.isAudioEnabled = Boolean(enabled);
              onAudioChangeCb(this.isAudioEnabled);
            });
          }
          if (typeof window.ytgame.system.onPause === 'function') {
            window.ytgame.system.onPause(() => onPauseCb());
          }
          if (typeof window.ytgame.system.onResume === 'function') {
            window.ytgame.system.onResume(() => onResumeCb());
          }
        }
      } catch (e) {
        // Ignore SDK errors in local testing
      }
    },

    firstFrameReady() {
      if (this.firstFrameSent) return;
      this.firstFrameSent = true;
      if (!hasYT()) return;
      try {
        if (window.ytgame.game && typeof window.ytgame.game.firstFrameReady === 'function') {
          window.ytgame.game.firstFrameReady();
        }
      } catch (e) {}
    },

    gameReady() {
      if (this.gameReadySent) return;
      this.gameReadySent = true;
      if (!hasYT()) return;
      try {
        if (window.ytgame.game && typeof window.ytgame.game.gameReady === 'function') {
          window.ytgame.game.gameReady();
        }
      } catch (e) {}
    },

    sendScore(scoreValue) {
      const value = Math.max(0, Math.floor(scoreValue));
      if (!hasYT()) return;
      try {
        if (window.ytgame.engagement && typeof window.ytgame.engagement.sendScore === 'function') {
          window.ytgame.engagement.sendScore({ value });
        }
      } catch (e) {}
    },

    async saveData(obj) {
      const serialized = JSON.stringify(obj);
      try {
        localStorage.setItem('merge_moons_save', serialized);
      } catch (e) {}

      if (!hasYT()) return;
      try {
        if (window.ytgame.game && typeof window.ytgame.game.saveData === 'function') {
          await window.ytgame.game.saveData(serialized);
        }
      } catch (e) {}
    },

    async loadData() {
      let data = null;
      if (hasYT()) {
        try {
          if (window.ytgame.game && typeof window.ytgame.game.loadData === 'function') {
            const raw = await window.ytgame.game.loadData();
            if (raw && typeof raw === 'string' && raw.length > 0) {
              data = JSON.parse(raw);
            }
          }
        } catch (e) {}
      }
      if (!data) {
        try {
          const localRaw = localStorage.getItem('merge_moons_save');
          if (localRaw) data = JSON.parse(localRaw);
        } catch (e) {}
      }
      return data || { bestScore: 0 };
    }
  };

  // =========================================================================
  // 2. WEBAUDIO SYNTHESIZER (Zero external audio files)
  // =========================================================================
  const Sound = {
    ctx: null,
    muted: false,

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    canPlay() {
      return !this.muted && YT.isAudioEnabled && this.ctx && this.ctx.state === 'running';
    },

    playDrop() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    },

    playBounce(intensity) {
      if (!this.canPlay() || intensity < 0.12) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 95 + Math.min(intensity, 1) * 65;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
      gain.gain.setValueAtTime(Math.min(0.09, intensity * 0.09), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    },

    playMerge(tier) {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const notes = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
      const root = notes[Math.min(tier, notes.length - 1)];

      [root, root * 1.5].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq * 0.92, now);
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.08);
        gain.gain.setValueAtTime(idx === 0 ? 0.16 : 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + tier * 0.02);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.3 + tier * 0.02);
      });
    },

    playBlackHoleSupernova() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const freqs = [130.81, 196.00, 261.63, 392.00, 523.25];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + i * 0.03);
        osc.frequency.exponentialRampToValueAtTime(f * 2, now + 0.65);
        gain.gain.setValueAtTime(0.11, now + i * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.03);
        osc.stop(now + 0.72);
      });
    },

    playGameOver() {
      if (!this.canPlay()) return;
      const now = this.ctx.currentTime;
      const freqs = [311.13, 277.18, 233.08, 174.61];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + i * 0.12);
        gain.gain.setValueAtTime(0.08, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.26);
      });
    }
  };

  // =========================================================================
  // 3. TIER DEFINITIONS (Asteroid -> Moon -> Planet -> Gas Giant -> Star -> Black Hole)
  // =========================================================================
  // Radii are defined in virtual world units (World Width = 400, World Height = 640)
  const TIERS = [
    { name: 'Pebble',      group: 'Asteroid',  r: 16,  points: 2,   c1: '#B8B2A6', c2: '#6B655E', type: 'asteroid' },
    { name: 'Asteroid',    group: 'Asteroid',  r: 23,  points: 5,   c1: '#D49A6A', c2: '#7D4E2D', type: 'asteroid' },
    { name: 'Moonlet',     group: 'Moon',      r: 31,  points: 10,  c1: '#DCE6F2', c2: '#7F91A8', type: 'moon' },
    { name: 'Lunar Orb',   group: 'Moon',      r: 40,  points: 20,  c1: '#F7E7B4', c2: '#A88E56', type: 'moon' },
    { name: 'Terra',       group: 'Planet',    r: 50,  points: 35,  c1: '#4CC9F0', c2: '#1D4ED8', type: 'planet' },
    { name: 'Crimson',     group: 'Planet',    r: 61,  points: 55,  c1: '#FB7185', c2: '#9F1239', type: 'planet' },
    { name: 'Gas Giant',   group: 'Gas Giant', r: 74,  points: 85,  c1: '#FBBF24', c2: '#B45309', type: 'gas' },
    { name: 'Ringed Giant',group: 'Gas Giant', r: 88,  points: 125, c1: '#A78BFA', c2: '#5B21B6', type: 'gas_ring' },
    { name: 'Star',        group: 'Star',      r: 104, points: 200, c1: '#FFFBEB', c2: '#F59E0B', type: 'star' },
    { name: 'Black Hole',  group: 'Black Hole',r: 120, points: 350, c1: '#1E1B4B', c2: '#000000', type: 'blackhole' }
  ];

  // Virtual container coordinate system (scales smoothly to any screen aspect ratio)
  const WORLD_W = 400;
  const WORLD_H = 620;
  const DANGER_Y = 98;
  const SPAWN_Y = 44;
  const GRAVITY = 1350;
  const RESTITUTION = 0.24;
  const WALL_FRICTION = 0.985;
  const SUBSTEPS = 8;

  // =========================================================================
  // 4. GAME STATE & ENTITIES
  // =========================================================================
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Responsive transform metrics
  let scale = 1;
  let boxX = 0;
  let boxY = 0;
  let boxW = 400;
  let boxH = 620;

  let isPaused = false;
  let isGameOver = false;
  let score = 0;
  let bestScore = 0;
  let lastSubmittedScore = 0;

  let bodies = [];
  let particles = [];
  let floatingTexts = [];
  let shockwaves = [];
  let starsBg = [];

  let currentTier = 0;
  let nextTier = 1;
  let aimX = WORLD_W * 0.5;
  let isDragging = false;
  let dropCooldown = 0;
  let dangerTimer = 0;
  let screenShake = 0;
  let totalTime = 0;
  let lastFrameTime = performance.now();

  // UI Hitboxes (in screen pixels)
  let muteBtnRect = { x: 0, y: 0, w: 40, h: 40 };
  let restartBtnRect = { x: 0, y: 0, w: 180, h: 52 };

  // =========================================================================
  // 5. INITIALIZATION & RESPONSIVE LAYOUT
  // =========================================================================
  function generateStarfield() {
    starsBg = [];
    for (let i = 0; i < 85; i++) {
      starsBg.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.7 + Math.random() * 1.9,
        alpha: 0.2 + Math.random() * 0.7,
        speed: 0.6 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Reserve clean top header space & bottom breathing room across portrait, square, and ultra-wide screens
    const isLandscape = viewW > viewH * 1.05;
    const topHudHeight = isLandscape ? Math.max(54, viewH * 0.11) : Math.max(76, viewH * 0.13);
    const bottomPad = Math.max(16, viewH * 0.03);
    const sidePad = Math.max(16, viewW * 0.04);

    const availW = Math.max(180, viewW - sidePad * 2);
    const availH = Math.max(240, viewH - topHudHeight - bottomPad);

    scale = Math.min(availW / WORLD_W, availH / WORLD_H);
    boxW = WORLD_W * scale;
    boxH = WORLD_H * scale;
    boxX = (viewW - boxW) * 0.5;
    boxY = topHudHeight + (availH - boxH) * 0.5;
  }

  function rollSpawnTier() {
    // First 4 tiers can spawn so gameplay immediately creates chain reactions
    const weights = [0.36, 0.30, 0.20, 0.14];
    const r = Math.random();
    let acc = 0;
    for (let i = 0; i < weights.length; i++) {
      acc += weights[i];
      if (r <= acc) return i;
    }
    return 0;
  }

  function resetGame() {
    bodies = [];
    particles = [];
    floatingTexts = [];
    shockwaves = [];
    score = 0;
    isGameOver = false;
    dangerTimer = 0;
    dropCooldown = 0;
    screenShake = 0;
    currentTier = 0; // Start with a clean Pebble ready to drop immediately
    nextTier = rollSpawnTier();
    aimX = WORLD_W * 0.5;
  }

  function addScore(pts, worldX, worldY, color) {
    score += pts;
    if (score > bestScore) {
      bestScore = score;
      YT.saveData({ bestScore });
    }
    if (score - lastSubmittedScore >= 50) {
      lastSubmittedScore = score;
      YT.sendScore(score);
    }
    floatingTexts.push({
      x: worldX,
      y: worldY,
      vy: -55,
      text: `+${pts}`,
      color: color || '#FFFFFF',
      life: 0.85,
      maxLife: 0.85
    });
  }

  // =========================================================================
  // 6. CUSTOM 2D CIRCLE PHYSICS ENGINE
  // =========================================================================
  function createBody(tier, x, y, vx = 0, vy = 0) {
    const def = TIERS[tier];
    return {
      id: Math.random(),
      tier,
      x,
      y,
      vx,
      vy,
      r: def.r,
      mass: def.r * def.r,
      angle: (Math.random() - 0.5) * 0.6,
      angVel: (Math.random() - 0.5) * 1.2,
      scaleAnim: 0.25,
      age: 0,
      aboveTimer: 0,
      merged: false
    };
  }

  function spawnParticles(x, y, c1, c2, count, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = (60 + Math.random() * 190) * speedScale;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 4.2,
        color: i % 2 === 0 ? c1 : c2,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8
      });
    }
  }

  function dropCurrentBody() {
    if (isGameOver || isPaused || dropCooldown > 0) return;
    const def = TIERS[currentTier];
    const clampedX = Math.max(def.r + 3, Math.min(WORLD_W - def.r - 3, aimX));
    const b = createBody(currentTier, clampedX, SPAWN_Y, 0, 120);
    b.scaleAnim = 1;
    bodies.push(b);

    Sound.playDrop();
    currentTier = nextTier;
    nextTier = rollSpawnTier();
    dropCooldown = 0.36;
  }

  function stepPhysics(dt) {
    if (dropCooldown > 0) dropCooldown = Math.max(0, dropCooldown - dt);
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 28);

    // Update ambient & visual effects
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += sw.speed * dt;
      sw.life -= dt;
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }

    for (const b of bodies) {
      b.age += dt;
      if (b.scaleAnim < 1) {
        b.scaleAnim = Math.min(1, b.scaleAnim + dt * 7.5);
      }
    }

    const subDt = dt / SUBSTEPS;
    const pendingMerges = [];

    for (let step = 0; step < SUBSTEPS; step++) {
      // 1. Integrate forces & wall collisions
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.merged) continue;

        b.vy += GRAVITY * subDt;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.angle += b.angVel * subDt;

        // Air damping
        b.vx *= 0.9992;
        b.vy *= 0.9992;
        b.angVel *= 0.995;

        // Left wall
        if (b.x - b.r < 0) {
          b.x = b.r;
          if (b.vx < 0) {
            if (step === 0 && Math.abs(b.vx) > 140) Sound.playBounce(Math.abs(b.vx) / 600);
            b.vx = -b.vx * RESTITUTION;
            b.angVel = b.vy * 0.008;
          }
        }
        // Right wall
        if (b.x + b.r > WORLD_W) {
          b.x = WORLD_W - b.r;
          if (b.vx > 0) {
            if (step === 0 && Math.abs(b.vx) > 140) Sound.playBounce(Math.abs(b.vx) / 600);
            b.vx = -b.vx * RESTITUTION;
            b.angVel = -b.vy * 0.008;
          }
        }
        // Floor
        if (b.y + b.r > WORLD_H) {
          b.y = WORLD_H - b.r;
          if (b.vy > 0) {
            if (step === 0 && Math.abs(b.vy) > 160) Sound.playBounce(Math.abs(b.vy) / 650);
            b.vy = -b.vy * RESTITUTION;
            b.vx *= WALL_FRICTION;
            b.angVel = b.vx * 0.012;
          }
        }
      }

      // 2. Circle-vs-circle collision & same-tier merge detection
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.merged) continue;

        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          if (b.merged) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            // Check same-tier merge
            if (a.tier === b.tier) {
              a.merged = true;
              b.merged = true;
              pendingMerges.push({ a, b });
              break;
            }

            const dist = Math.sqrt(distSq) || 0.0001;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            // Positional correction weighted by inverse mass
            const totalMass = a.mass + b.mass;
            const ratioA = b.mass / totalMass;
            const ratioB = a.mass / totalMass;
            const slop = 0.85;

            a.x -= nx * overlap * ratioA * slop;
            a.y -= ny * overlap * ratioA * slop;
            b.x += nx * overlap * ratioB * slop;
            b.y += ny * overlap * ratioB * slop;

            // Relative velocity along normal
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal < 0) {
              if (step === 0 && Math.abs(velAlongNormal) > 180) {
                Sound.playBounce(Math.abs(velAlongNormal) / 700);
              }
              const impulse = -(1 + RESTITUTION) * velAlongNormal / (1 / a.mass + 1 / b.mass);
              const ix = impulse * nx;
              const iy = impulse * ny;

              a.vx -= ix / a.mass;
              a.vy -= iy / a.mass;
              b.vx += ix / b.mass;
              b.vy += iy / b.mass;

              // Subtle tangential friction + spin
              const tx = -ny;
              const ty = nx;
              const vt = rvx * tx + rvy * ty;
              const frictionImpulse = -vt * 0.08 / (1 / a.mass + 1 / b.mass);
              a.vx -= (frictionImpulse * tx) / a.mass;
              a.vy -= (frictionImpulse * ty) / a.mass;
              b.vx += (frictionImpulse * tx) / b.mass;
              b.vy += (frictionImpulse * ty) / b.mass;

              a.angVel += (vt * 0.0015) / (a.r * 0.05);
              b.angVel -= (vt * 0.0015) / (b.r * 0.05);
            }
          }
        }
      }
    }

    // 3. Process merges
    if (pendingMerges.length > 0) {
      bodies = bodies.filter((b) => !b.merged);

      for (const pair of pendingMerges) {
        const mx = (pair.a.x + pair.b.x) * 0.5;
        const my = (pair.a.y + pair.b.y) * 0.5;
        const mvx = (pair.a.vx + pair.b.vx) * 0.35;
        const mvy = Math.min(0, (pair.a.vy + pair.b.vy) * 0.35) - 45;
        const currentDef = TIERS[pair.a.tier];

        if (pair.a.tier < TIERS.length - 1) {
          const nextIdx = pair.a.tier + 1;
          const nextDef = TIERS[nextIdx];
          const clampedX = Math.max(nextDef.r + 1, Math.min(WORLD_W - nextDef.r - 1, mx));
          const clampedY = Math.min(WORLD_H - nextDef.r - 1, my);
          const mergedBody = createBody(nextIdx, clampedX, clampedY, mvx, mvy);
          bodies.push(mergedBody);

          addScore(nextDef.points, clampedX, clampedY - nextDef.r * 0.4, nextDef.c1);
          spawnParticles(clampedX, clampedY, nextDef.c1, nextDef.c2, 14 + nextIdx * 2, 1 + nextIdx * 0.08);
          shockwaves.push({
            x: clampedX,
            y: clampedY,
            r: nextDef.r * 0.4,
            maxR: nextDef.r * 2.1,
            speed: 260,
            color: nextDef.c1,
            life: 0.35,
            maxLife: 0.35
          });
          screenShake = Math.min(10, 2.5 + nextIdx * 0.8);
          Sound.playMerge(nextIdx);
        } else {
          // Two Black Holes merge into a Supernova! Clears nearby small bodies & awards huge bonus
          const bonus = 1000;
          addScore(bonus, mx, my, '#FDE047');
          spawnParticles(mx, my, '#A855F7', '#FDE047', 42, 1.8);
          shockwaves.push({
            x: mx,
            y: my,
            r: 20,
            maxR: 260,
            speed: 520,
            color: '#E879F9',
            life: 0.55,
            maxLife: 0.55
          });
          screenShake = 14;
          Sound.playBlackHoleSupernova();
        }
      }
    }

    // 4. Check Danger Line (Game over if any settled body stays above DANGER_Y for 3.0 seconds)
    let maxBodyTimer = 0;
    for (const b of bodies) {
      // Give newly dropped bodies 1.1s grace period so falling past the line doesn't trip the timer
      if (b.age > 1.1 && b.y - b.r < DANGER_Y) {
        b.aboveTimer += dt;
        if (b.aboveTimer > maxBodyTimer) maxBodyTimer = b.aboveTimer;
      } else {
        b.aboveTimer = Math.max(0, b.aboveTimer - dt * 2.5);
      }
    }
    dangerTimer = maxBodyTimer;

    if (dangerTimer >= 3.0) {
      triggerGameOver();
    }
  }

  function triggerGameOver() {
    if (isGameOver) return;
    isGameOver = true;
    Sound.playGameOver();
    YT.sendScore(score);
    YT.saveData({ bestScore });
  }

  // =========================================================================
  // 7. PROCEDURAL CELESTIAL BODY & UI RENDERING
  // =========================================================================
  function drawCelestialBody(ctx, tierIdx, x, y, r, angle, alpha = 1) {
    const def = TIERS[tierIdx];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    // Outer aura for Star and Black Hole
    if (def.type === 'star') {
      const aura = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.45);
      aura.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
      aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (def.type === 'blackhole') {
      const disk = ctx.createRadialGradient(0, 0, r * 0.65, 0, 0, r * 1.38);
      disk.addColorStop(0, 'rgba(168, 85, 247, 0.9)');
      disk.addColorStop(0.5, 'rgba(236, 72, 153, 0.45)');
      disk.addColorStop(1, 'rgba(30, 27, 75, 0)');
      ctx.fillStyle = disk;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(angle);

    // Base sphere gradient
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.1, 0, 0, r);
    grad.addColorStop(0, def.c1);
    grad.addColorStop(1, def.c2);

    ctx.fillStyle = grad;
    ctx.beginPath();
    if (def.type === 'asteroid') {
      // Slightly faceted lumpy silhouette inside collision radius
      const pts = 10;
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const mod = 0.9 + ((i * 7 + tierIdx * 3) % 5) * 0.025;
        const px = Math.cos(a) * r * mod;
        const py = Math.sin(a) * r * mod;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    ctx.fill();

    // Rim highlight
    ctx.lineWidth = Math.max(1.2, r * 0.04);
    ctx.strokeStyle = def.type === 'blackhole' ? '#C084FC' : 'rgba(255,255,255,0.22)';
    ctx.stroke();

    // Surface details by celestial class
    ctx.save();
    ctx.clip();

    if (def.type === 'asteroid' || def.type === 'moon') {
      // Craters
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      const craters = [
        { cx: -0.32, cy: -0.2, cr: 0.22 },
        { cx: 0.28, cy: 0.25, cr: 0.27 },
        { cx: 0.15, cy: -0.38, cr: 0.14 },
        { cx: -0.22, cy: 0.36, cr: 0.15 }
      ];
      for (const c of craters) {
        ctx.beginPath();
        ctx.arc(c.cx * r, c.cy * r, c.cr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (def.type === 'planet') {
      // Continents / bands
      ctx.fillStyle = tierIdx === 4 ? 'rgba(52, 211, 153, 0.55)' : 'rgba(253, 186, 116, 0.35)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, -r * 0.15, r * 0.42, r * 0.24, 0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.3, r * 0.25, r * 0.35, r * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (def.type === 'gas' || def.type === 'gas_ring') {
      // Atmospheric stripes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(-r, -r * 0.45, r * 2, r * 0.16);
      ctx.fillRect(-r, r * 0.05, r * 2, r * 0.22);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(-r, -r * 0.18, r * 2, r * 0.14);
      ctx.fillRect(-r, r * 0.38, r * 2, r * 0.15);
    } else if (def.type === 'star') {
      // Solar flare core
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.75);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    } else if (def.type === 'blackhole') {
      // Event horizon void + photon ring
      ctx.fillStyle = '#03010A';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F0ABFC';
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Planetary ring overlay for Ringed Gas Giant
    if (def.type === 'gas_ring') {
      ctx.strokeStyle = 'rgba(233, 213, 255, 0.78)';
      ctx.lineWidth = Math.max(3, r * 0.11);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.24, r * 0.32, -0.28, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Specular glossy highlight
    if (def.type !== 'blackhole') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.22, r * 0.12, -0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function render() {
    // 1. Deep Space Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    bgGrad.addColorStop(0, '#070A19');
    bgGrad.addColorStop(1, '#111633');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Twinkling stars
    for (const s of starsBg) {
      const twinkle = 0.55 + 0.45 * Math.sin(totalTime * s.speed + s.phase);
      ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(s.x * viewW, s.y * viewH, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Top HUD Bar (Adapts seamlessly to portrait & landscape)
    const padX = Math.max(16, viewW * 0.035);
    const hudCenterY = boxY * 0.5;

    // Score & Best
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('SCORE', padX, hudCenterY - 14);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(score.toLocaleString(), padX, hudCenterY + 9);

    const bestX = padX + Math.max(105, viewW * 0.14);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('BEST', bestX, hudCenterY - 14);

    ctx.fillStyle = '#FBBF24';
    ctx.font = '800 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(bestScore.toLocaleString(), bestX, hudCenterY + 9);

    // Next Celestial Preview & Mute Button on Top Right
    const btnSize = 38;
    muteBtnRect = {
      x: viewW - padX - btnSize,
      y: hudCenterY - btnSize * 0.5,
      w: btnSize,
      h: btnSize
    };

    // Draw Mute Button
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    drawRoundRect(ctx, muteBtnRect.x, muteBtnRect.y, muteBtnRect.w, muteBtnRect.h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Speaker Icon
    ctx.save();
    ctx.translate(muteBtnRect.x + btnSize * 0.5, muteBtnRect.y + btnSize * 0.5);
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(-7, -4);
    ctx.lineTo(-2, -4);
    ctx.lineTo(4, -9);
    ctx.lineTo(4, 9);
    ctx.lineTo(-2, 4);
    ctx.lineTo(-7, 4);
    ctx.closePath();
    ctx.fill();

    const isMuted = Sound.muted || !YT.isAudioEnabled;
    ctx.strokeStyle = isMuted ? '#F87171' : '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (isMuted) {
      ctx.moveTo(7, -4);
      ctx.lineTo(13, 4);
      ctx.moveTo(13, -4);
      ctx.lineTo(7, 4);
    } else {
      ctx.arc(5, 0, 5, -0.6, 0.6);
    }
    ctx.stroke();
    ctx.restore();

    // Next Preview Pill
    const nextBoxX = muteBtnRect.x - 76;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    drawRoundRect(ctx, nextBoxX, hudCenterY - 21, 66, 42, 12);
    ctx.fill();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NEXT', nextBoxX + 8, hudCenterY);
    drawCelestialBody(ctx, nextTier, nextBoxX + 48, hudCenterY, 12, 0, 1);

    // 3. Containment Chamber (Scaled World Space)
    const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
    const shakeY = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;

    ctx.save();
    ctx.translate(boxX + shakeX, boxY + shakeY);
    ctx.scale(scale, scale);

    // Container Glass Backplate
    const boxGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    boxGrad.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
    boxGrad.addColorStop(1, 'rgba(30, 41, 59, 0.88)');
    ctx.fillStyle = boxGrad;
    drawRoundRect(ctx, 0, 0, WORLD_W, WORLD_H, 16);
    ctx.fill();

    // Subtle vertical grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let gx = 80; gx < WORLD_W; gx += 80) {
      ctx.beginPath();
      ctx.moveTo(gx, DANGER_Y);
      ctx.lineTo(gx, WORLD_H);
      ctx.stroke();
    }

    // Danger Threshold Line
    const dangerRatio = Math.min(1, dangerTimer / 3.0);
    const pulseAlpha = dangerRatio > 0 ? 0.45 + 0.55 * Math.abs(Math.sin(totalTime * 10)) : 0.35;
    ctx.strokeStyle = dangerRatio > 0
      ? `rgba(248, 113, 113, ${pulseAlpha})`
      : `rgba(148, 163, 184, ${pulseAlpha})`;
    ctx.lineWidth = dangerRatio > 0 ? 3 : 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(6, DANGER_Y);
    ctx.lineTo(WORLD_W - 6, DANGER_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3-Second Countdown Warning Indicator
    if (dangerTimer > 0.25 && !isGameOver) {
      const remaining = Math.max(0, 3.0 - dangerTimer).toFixed(1);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
      drawRoundRect(ctx, WORLD_W * 0.5 - 46, DANGER_Y - 15, 92, 26, 13);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 14px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚠ ${remaining}s`, WORLD_W * 0.5, DANGER_Y - 2);
    }

    // Aiming Guide Line & Ghost Celestial Body
    if (!isGameOver && dropCooldown <= 0) {
      const curDef = TIERS[currentTier];
      const clampedAimX = Math.max(curDef.r + 3, Math.min(WORLD_W - curDef.r - 3, aimX));

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(clampedAimX, SPAWN_Y + curDef.r + 4);
      ctx.lineTo(clampedAimX, WORLD_H - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      drawCelestialBody(ctx, currentTier, clampedAimX, SPAWN_Y, curDef.r, 0, 0.95);
    }

    // Shockwaves
    for (const sw of shockwaves) {
      const a = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = a * 0.75;
      ctx.lineWidth = 4 * a;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Active Celestial Bodies
    for (const b of bodies) {
      const drawR = b.r * b.scaleAnim;
      drawCelestialBody(ctx, b.tier, b.x, b.y, drawR, b.angle, 1);

      // Flash red tint on individual body violating danger line
      if (b.aboveTimer > 0.3 && !isGameOver) {
        const warnAlpha = 0.2 + 0.25 * Math.abs(Math.sin(totalTime * 12));
        ctx.fillStyle = `rgba(239, 68, 68, ${warnAlpha})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, drawR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating Score Popups
    for (const ft of floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Container U-Wall Neon Rim (Left, Bottom, Right)
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, WORLD_H - 16);
    ctx.quadraticCurveTo(0, WORLD_H, 16, WORLD_H);
    ctx.lineTo(WORLD_W - 16, WORLD_H);
    ctx.quadraticCurveTo(WORLD_W, WORLD_H, WORLD_W, WORLD_H - 16);
    ctx.lineTo(WORLD_W, 12);
    ctx.stroke();

    ctx.restore();

    // 4. Compact Tier Evolution Legend along bottom margin (if space permits)
    const bottomSpace = viewH - (boxY + boxH);
    if (bottomSpace >= 22) {
      const stripY = boxY + boxH + bottomSpace * 0.5;
      const stepW = Math.min(34, (boxW - 20) / TIERS.length);
      const startX = viewW * 0.5 - (stepW * (TIERS.length - 1)) * 0.5;
      for (let i = 0; i < TIERS.length; i++) {
        const iconR = 5 + i * 0.65;
        drawCelestialBody(ctx, i, startX + i * stepW, stripY, iconR, 0, 0.85);
      }
    }

    // 5. Game Over Overlay
    if (isGameOver) {
      ctx.fillStyle = 'rgba(6, 8, 18, 0.82)';
      ctx.fillRect(0, 0, viewW, viewH);

      const cardW = Math.min(320, viewW - 36);
      const cardH = 260;
      const cardX = (viewW - cardW) * 0.5;
      const cardY = (viewH - cardH) * 0.5;

      ctx.fillStyle = '#131A36';
      drawRoundRect(ctx, cardX, cardY, cardW, cardH, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#F87171';
      ctx.font = '900 28px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('ORBIT FULL', viewW * 0.5, cardY + 46);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('FINAL SCORE', viewW * 0.5, cardY + 86);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 36px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(score.toLocaleString(), viewW * 0.5, cardY + 118);

      ctx.fillStyle = '#FBBF24';
      ctx.font = '700 14px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`BEST: ${bestScore.toLocaleString()}`, viewW * 0.5, cardY + 154);

      // Play Again Button
      const btnW = cardW - 48;
      const btnH = 50;
      restartBtnRect = {
        x: (viewW - btnW) * 0.5,
        y: cardY + cardH - btnH - 22,
        w: btnW,
        h: btnH
      };

      const btnGrad = ctx.createLinearGradient(restartBtnRect.x, 0, restartBtnRect.x + btnW, 0);
      btnGrad.addColorStop(0, '#38BDF8');
      btnGrad.addColorStop(1, '#818CF8');
      ctx.fillStyle = btnGrad;
      drawRoundRect(ctx, restartBtnRect.x, restartBtnRect.y, restartBtnRect.w, restartBtnRect.h, 14);
      ctx.fill();

      ctx.fillStyle = '#060812';
      ctx.font = '900 17px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('PLAY AGAIN', viewW * 0.5, restartBtnRect.y + btnH * 0.5 + 1);
    }
  }

  // =========================================================================
  // 8. ONE-TAP / TOUCH-FIRST INPUT HANDLING
  // =========================================================================
  function isInsideRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  function screenToWorldX(clientX) {
    return (clientX - boxX) / scale;
  }

  function handlePointerDown(clientX, clientY) {
    Sound.unlock();

    // Mute toggle
    if (isInsideRect(clientX, clientY, muteBtnRect)) {
      Sound.muted = !Sound.muted;
      return;
    }

    // Game Over restart
    if (isGameOver) {
      if (isInsideRect(clientX, clientY, restartBtnRect)) {
        resetGame();
      }
      return;
    }

    if (isPaused) return;
    isDragging = true;
    aimX = screenToWorldX(clientX);
  }

  function handlePointerMove(clientX) {
    if (isGameOver || isPaused) return;
    // Allow aiming on hover (desktop) or drag (touch)
    aimX = screenToWorldX(clientX);
  }

  function handlePointerUp(clientX) {
    if (!isDragging) return;
    isDragging = false;
    if (isGameOver || isPaused) return;
    aimX = screenToWorldX(clientX);
    dropCurrentBody();
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handlePointerDown(e.clientX, e.clientY);
  }, { passive: false });

  window.addEventListener('pointermove', (e) => {
    handlePointerMove(e.clientX);
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    handlePointerUp(e.clientX);
  }, { passive: true });

  window.addEventListener('pointercancel', () => {
    isDragging = false;
  });

  window.addEventListener('resize', resize);

  // =========================================================================
  // 9. MAIN LOOP & LIFECYCLE HOOKS
  // =========================================================================
  function gameLoop(now) {
    const rawDt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (!isPaused) {
      totalTime += dt;
      if (!isGameOver) {
        stepPhysics(dt);
      }
    }

    render();
    YT.firstFrameReady();
    requestAnimationFrame(gameLoop);
  }

  async function boot() {
    generateStarfield();
    resize();
    resetGame();

    YT.init(
      () => {
        isPaused = true;
      },
      () => {
        isPaused = false;
        lastFrameTime = performance.now();
      },
      (enabled) => {
        if (enabled) Sound.unlock();
      }
    );

    const saved = await YT.loadData();
    if (saved && typeof saved.bestScore === 'number') {
      bestScore = saved.bestScore;
    }

    // Draw first frame immediately and notify YouTube Playables SDK
    render();
    YT.firstFrameReady();
    YT.gameReady();

    lastFrameTime = performance.now();
    requestAnimationFrame(gameLoop);
  }

  boot();
})();
