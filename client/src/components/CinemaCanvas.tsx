import React, { useEffect, useRef } from 'react';
import type { CastMember, DialogueBeat, VisualTheme } from '../types';

interface CinemaCanvasProps {
  theme: VisualTheme;
  tension: number;
  activeBeat?: DialogueBeat;
  cast: CastMember[];
  isPlaying: boolean;
  sceneKey: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export const CinemaCanvas: React.FC<CinemaCanvasProps> = ({
  theme,
  tension,
  activeBeat,
  cast,
  isPlaying,
  sceneKey,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ theme, tension, activeBeat, cast, isPlaying });
  propsRef.current = { theme, tension, activeBeat, cast, isPlaying };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let time = 0;
    let sceneFlash = 1.0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(640, Math.floor(rect.width * dpr));
      canvas.height = Math.max(300, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Deterministic visual seed from sceneKey
    let seed = 0;
    for (let i = 0; i < sceneKey.length; i++) {
      seed = (seed * 31 + sceneKey.charCodeAt(i)) >>> 0;
    }
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const particles: Particle[] = Array.from({ length: 95 }, () => ({
      x: rand() * 1400,
      y: rand() * 700,
      vx: (rand() - 0.5) * 1.4,
      vy: 0.6 + rand() * 2.4,
      size: 1 + rand() * 2.8,
      alpha: 0.2 + rand() * 0.65,
      phase: rand() * Math.PI * 2,
    }));

    const buildings = Array.from({ length: 26 }, (_, i) => ({
      x: i * 62 - 40,
      w: 36 + rand() * 54,
      h: 90 + rand() * 250,
      litRows: Math.floor(4 + rand() * 10),
      accent: rand() > 0.55,
      depth: i % 2 === 0 ? 0.5 : 1,
    }));

    const stars = Array.from({ length: 130 }, () => ({
      x: rand(),
      y: rand() * 0.78,
      r: 0.6 + rand() * 1.9,
      twinkle: rand() * Math.PI * 2,
    }));

    const drawFrame = () => {
      const { theme: t, tension: tens, activeBeat: beat, cast: members, isPlaying: playing } = propsRef.current;
      const w = canvas.clientWidth || 960;
      const h = canvas.clientHeight || 420;

      if (playing) {
        time += 0.016 * (0.85 + tens / 180);
      } else {
        time += 0.004;
      }
      sceneFlash = Math.max(0, sceneFlash - 0.032);

      // Camera Choreography (dolly push-in, pan, tension tremor)
      ctx.save();
      const cue = beat?.cameraCue || 'wide';
      const zoom =
        cue === 'closeup'
          ? 1.07 + Math.sin(time * 0.5) * 0.01
          : cue === 'push_in'
            ? 1.0 + Math.min(0.1, (time % 14) * 0.007)
            : 1.02 + Math.sin(time * 0.3) * 0.015;
      const panX = cue === 'pan' ? Math.sin(time * 0.45) * 24 : Math.sin(time * 0.2) * 8;
      const shakeMag = cue === 'shake' ? (tens / 100) * 4.5 : tens > 80 ? 1.1 : 0;
      const shakeX = shakeMag ? (Math.sin(time * 43) * shakeMag) : 0;
      const shakeY = shakeMag ? (Math.cos(time * 37) * shakeMag) : 0;

      ctx.translate(w / 2 + panX + shakeX, h / 2 + shakeY);
      ctx.scale(zoom, zoom);
      ctx.translate(-w / 2, -h / 2);

      // 1. Atmospheric Sky Backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, t.bgColor);
      sky.addColorStop(0.58, `${t.primaryColor}24`);
      sky.addColorStop(1, '#03040a');
      ctx.fillStyle = sky;
      ctx.fillRect(-40, -40, w + 80, h + 80);

      // 2. Volumetric Celestial / Ambient Orbs
      const orbX = w * 0.68 + Math.sin(time * 0.25) * 35;
      const orbY = h * 0.34 + Math.cos(time * 0.2) * 16;
      const orbRadius = Math.min(w, h) * (t.biome === 'cosmic_void' ? 0.36 : 0.28);
      const orbGrad = ctx.createRadialGradient(orbX, orbY, orbRadius * 0.06, orbX, orbY, orbRadius * 2.1);
      orbGrad.addColorStop(0, `${t.primaryColor}88`);
      orbGrad.addColorStop(0.4, `${t.secondaryColor}33`);
      orbGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = orbGrad;
      ctx.fillRect(0, 0, w, h);

      // Second subtle counterweight glow
      const glow2 = ctx.createRadialGradient(w * 0.22, h * 0.55, 10, w * 0.22, h * 0.55, w * 0.42);
      glow2.addColorStop(0, `${t.accentColor}30`);
      glow2.addColorStop(1, 'transparent');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, w, h);

      // 3. Biome-Specific Procedural Scenery
      if (t.biome === 'cosmic_void' || t.biome === 'cyber_sanctum' || t.biome === 'abyssal_ocean') {
        stars.forEach((s) => {
          const a = 0.28 + 0.65 * Math.abs(Math.sin(time * 1.4 + s.twinkle));
          ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (t.biome === 'neon_metropolis' || t.biome === 'noir_rain') {
        // Parallax rain-slicked skyline
        buildings.forEach((b) => {
          const bx = ((b.x - time * 8 * b.depth) % (w + 180) + (w + 180)) % (w + 180) - 90;
          const by = h - b.h * (h / 460);
          ctx.fillStyle = b.depth < 1 ? 'rgba(9, 12, 24, 0.72)' : 'rgba(6, 8, 16, 0.94)';
          ctx.fillRect(bx, by, b.w, h - by + 20);

          // Neon edge rim light
          ctx.strokeStyle = b.accent ? `${t.primaryColor}55` : `${t.secondaryColor}35`;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, b.w - 1, h - by);

          // Lit architectural windows
          for (let r = 0; r < b.litRows; r++) {
            const wy = by + 16 + r * 18;
            if (wy > h - 30) break;
            ctx.fillStyle = (r + Math.floor(b.x)) % 3 === 0 ? `${t.primaryColor}66` : 'rgba(255, 224, 178, 0.22)';
            ctx.fillRect(bx + 7, wy, b.w - 14, 3);
          }
        });

        // Distant flying traffic streaks
        for (let i = 0; i < 4; i++) {
          const lx = ((time * (140 + i * 45) + i * 260) % (w + 200)) - 100;
          const ly = h * (0.28 + i * 0.11);
          const streak = ctx.createLinearGradient(lx - 70, ly, lx + 12, ly);
          streak.addColorStop(0, 'transparent');
          streak.addColorStop(1, i % 2 === 0 ? t.primaryColor : t.secondaryColor);
          ctx.strokeStyle = streak;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lx - 70, ly);
          ctx.lineTo(lx + 12, ly);
          ctx.stroke();
        }
      } else if (t.biome === 'cosmic_void') {
        // Eclipse Planet + Orbital Rings
        ctx.save();
        ctx.translate(orbX, orbY);
        ctx.rotate(-0.22 + Math.sin(time * 0.15) * 0.04);
        ctx.strokeStyle = `${t.primaryColor}66`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, orbRadius * 1.8, orbRadius * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `${t.accentColor}44`;
        ctx.beginPath();
        ctx.ellipse(0, 0, orbRadius * 2.15, orbRadius * 0.48, 0.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Dark planet eclipse core
        ctx.fillStyle = '#050611';
        ctx.beginPath();
        ctx.arc(orbX, orbY, orbRadius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `${t.primaryColor}cc`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (t.biome === 'solar_canyon') {
        // Twin Suns + Layered Desert Monoliths
        ctx.fillStyle = `${t.secondaryColor}cc`;
        ctx.beginPath();
        ctx.arc(orbX, orbY, orbRadius * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `${t.primaryColor}99`;
        ctx.beginPath();
        ctx.arc(orbX - orbRadius * 0.75, orbY + 26, orbRadius * 0.28, 0, Math.PI * 2);
        ctx.fill();

        // Layered canyon mesas
        for (let layer = 0; layer < 3; layer++) {
          ctx.beginPath();
          const baseY = h * (0.62 + layer * 0.11);
          ctx.moveTo(-20, h + 20);
          for (let x = -20; x <= w + 40; x += 60) {
            const ridge =
              Math.sin(x * 0.008 + layer * 2.1) * 32 +
              Math.cos(x * 0.019 - layer) * 16;
            ctx.lineTo(x, baseY + ridge);
          }
          ctx.lineTo(w + 40, h + 20);
          ctx.closePath();
          ctx.fillStyle = layer === 0 ? 'rgba(38, 16, 12, 0.65)' : layer === 1 ? 'rgba(24, 10, 8, 0.82)' : 'rgba(12, 6, 7, 0.96)';
          ctx.fill();
        }
      } else if (t.biome === 'abyssal_ocean') {
        // Volumetric underwater light shafts + sunken arches
        for (let i = 0; i < 6; i++) {
          const sx = w * (0.12 + i * 0.16) + Math.sin(time * 0.35 + i) * 28;
          const beam = ctx.createLinearGradient(sx, 0, sx + 70, h * 0.85);
          beam.addColorStop(0, `${t.primaryColor}28`);
          beam.addColorStop(1, 'transparent');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(sx - 25, 0);
          ctx.lineTo(sx + 25, 0);
          ctx.lineTo(sx + 95, h);
          ctx.lineTo(sx + 10, h);
          ctx.closePath();
          ctx.fill();
        }
        // Sunken glass cathedral arches
        ctx.strokeStyle = `${t.secondaryColor}44`;
        ctx.lineWidth = 2;
        for (let a = 0; a < 4; a++) {
          const ax = w * (0.18 + a * 0.22);
          ctx.beginPath();
          ctx.arc(ax, h * 0.88, 70 + a * 10, Math.PI, 0);
          ctx.stroke();
        }
      } else {
        // cyber_sanctum — Floating Quantum Prisms & Sacred Geometric Rings
        ctx.save();
        ctx.translate(w * 0.5, h * 0.44);
        for (let r = 1; r <= 3; r++) {
          ctx.rotate(time * (r % 2 === 0 ? -0.18 : 0.14));
          ctx.strokeStyle = r === 1 ? `${t.primaryColor}70` : r === 2 ? `${t.secondaryColor}45` : `${t.accentColor}40`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-r * 54, -r * 54, r * 108, r * 108);
        }
        ctx.restore();
      }

      // 4. Reflective Floor Horizon & Perspective Grid
      const horizonY = h * 0.78;
      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      floorGrad.addColorStop(0, `${t.primaryColor}16`);
      floorGrad.addColorStop(1, 'rgba(3, 4, 9, 0.96)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      ctx.strokeStyle = `${t.primaryColor}22`;
      ctx.lineWidth = 1;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * 36, horizonY);
        ctx.lineTo(w / 2 + i * 160, h);
        ctx.stroke();
      }

      // 5. Stylized Cinematic Character Presence (Silhouettes + Active Speaker Aura)
      const speakerLower = (beat?.speaker || '').toLowerCase();
      members.slice(0, 3).forEach((member, idx) => {
        const isSpeaking = speakerLower === member.name.toLowerCase();
        const cx = idx === 0 ? w * 0.24 : idx === 1 ? w * 0.5 : w * 0.76;
        const cy = h * 0.69 + Math.sin(time * 1.4 + idx * 2) * 3;
        const scale = isSpeaking ? 1.12 : 0.9;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);

        // Speaker halo aura
        const haloR = isSpeaking ? 76 + Math.sin(time * 6) * 6 : 42;
        const halo = ctx.createRadialGradient(0, -28, 6, 0, -28, haloR);
        halo.addColorStop(0, `${member.accentColor}${isSpeaking ? '55' : '22'}`);
        halo.addColorStop(1, 'transparent');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, -28, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Stylized cinema silhouette (head + shoulders + rim highlight)
        ctx.fillStyle = isSpeaking ? 'rgba(12, 16, 28, 0.94)' : 'rgba(8, 10, 18, 0.76)';
        ctx.strokeStyle = isSpeaking ? member.accentColor : `${member.accentColor}44`;
        ctx.lineWidth = isSpeaking ? 2 : 1;

        // Shoulders
        ctx.beginPath();
        ctx.moveTo(-34, 48);
        ctx.quadraticCurveTo(-30, 0, 0, -4);
        ctx.quadraticCurveTo(30, 0, 34, 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Head
        ctx.beginPath();
        ctx.arc(0, -24, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Subtle animated voice waveform ring if currently speaking
        if (isSpeaking && playing) {
          ctx.strokeStyle = `${member.accentColor}aa`;
          ctx.lineWidth = 1.5;
          for (let bar = -3; bar <= 3; bar++) {
            const barH = 4 + Math.abs(Math.sin(time * 11 + bar * 0.9)) * 11;
            ctx.beginPath();
            ctx.moveTo(bar * 6, 20 - barH / 2);
            ctx.lineTo(bar * 6, 20 + barH / 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      });

      // 6. Weather & Atmospheric Particles (Rain, Embers, Stardust, Spores, Data Streams)
      particles.forEach((p) => {
        if (t.weather === 'rain') {
          p.y += p.vy * 4.5;
          p.x -= 1.2;
          if (p.y > h) {
            p.y = -20;
            p.x = Math.random() * (w + 100);
          }
          ctx.strokeStyle = `${t.primaryColor}${Math.floor(p.alpha * 110).toString(16).padStart(2, '0')}`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + 15);
          ctx.stroke();
        } else if (t.weather === 'data_streams') {
          p.y += p.vy * 2.1;
          if (p.y > h) {
            p.y = -30;
            p.x = Math.random() * w;
          }
          ctx.fillStyle = `${t.secondaryColor}88`;
          ctx.fillRect(p.x, p.y, 1.5, 14);
        } else if (t.weather === 'embers') {
          p.y -= p.vy * 0.95;
          p.x += Math.sin(time * 2 + p.phase) * 0.8;
          if (p.y < -10) {
            p.y = h + 10;
            p.x = Math.random() * w;
          }
          ctx.fillStyle = `${t.primaryColor}bb`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // stardust / spores / fog motes
          p.y -= p.vy * 0.35;
          p.x += Math.sin(time + p.phase) * 0.5;
          if (p.y < -10) {
            p.y = h + 10;
            p.x = Math.random() * w;
          }
          ctx.fillStyle = `${t.primaryColor}${Math.floor(p.alpha * 160).toString(16).padStart(2, '0')}`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.restore();

      // 7. Anamorphic Cinemascope Letterbox Bars & Scene-Cut Flash
      const barH = Math.max(20, h * 0.075);
      ctx.fillStyle = 'rgba(3, 4, 8, 0.92)';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      if (sceneFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(sceneFlash * 0.22).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [sceneKey]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block rounded-2xl"
      aria-label="Real-time procedural AI cinema renderer"
    />
  );
};
