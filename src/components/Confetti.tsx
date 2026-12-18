import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/motion';

const COLORS = ['#ffc23d', '#ffd978', '#5b44e8', '#9b7bff', '#ff4f6a', '#35d49a', '#4cc4f2', '#ffffff'];

interface Piece {
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; rot: number; vr: number; tilt: number; color: string;
}

/** One burst of confetti from both bottom corners of the screen. Draws nothing when reduced motion is on. */
export function Confetti({ count = 180, durationMs = 5000 }: { count?: number; durationMs?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || prefersReducedMotion()) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const W = () => window.innerWidth;
    const H = () => window.innerHeight;
    const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
      const left = i % 2 === 0;
      const angle = -Math.PI / 2 + (left ? 1 : -1) * (0.2 + Math.random() * 0.5); // up and towards the middle
      const speed = (0.9 + Math.random() * 0.7) * Math.min(H(), 900) * 0.022;
      return {
        x: left ? -10 : W() + 10,
        y: H() * (0.75 + Math.random() * 0.2),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        tilt: Math.random() * Math.PI * 2,
        color: COLORS[i % COLORS.length],
      };
    });

    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const elapsed = now - t0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W(), H());
      const fade = Math.max(0, Math.min(1, (durationMs - elapsed) / 800));
      for (const p of pieces) {
        p.vy += 0.32; // gravity
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.tilt += 0.12;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.tilt)); // flutter
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (elapsed < durationMs) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W(), H());
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [count, durationMs]);

  return <canvas ref={canvasRef} className="confetti" aria-hidden="true" />;
}
