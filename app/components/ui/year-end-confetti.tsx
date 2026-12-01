"use client";

import { useEffect, useRef, useState } from "react";

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tiltAngle: number;
  tiltSpeed: number;
  shape: "rect" | "circle";
}

const CONFETTI_COLORS = [
  "#5a58ab", // brand indigo
  "#caa42b", // warm gold
  "#10b981", // emerald
  "#f59e0b", // amber
  "#f43f5e", // rose
  "#3b82f6", // sky blue
  "#605dba", // light indigo
];

/**
 * Celebratory bottom-corner confetti cannons triggered once on mount.
 * Respects `prefers-reduced-motion` and unmounts automatically once finished.
 */
export default function YearEndConfetti({ durationMs = 5200 }: { durationMs?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setVisible(false);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const pieces: ConfettiPiece[] = [];

    const spawnCornerCannon = (
      side: "left" | "right",
      count: number,
      powerScale = 1,
    ) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const originX = side === "left" ? 10 : vw - 10;
      const originY = vh - 6;
      // Scale launch velocity with viewport size so arcs reach the upper-middle nicely
      const baseSpeed = Math.max(15, Math.min(28, Math.hypot(vw * 0.45, vh * 0.85) * 0.025)) * powerScale;
      const angleMin = side === "left" ? -Math.PI * 0.46 : -Math.PI * 0.84;
      const angleMax = side === "left" ? -Math.PI * 0.16 : -Math.PI * 0.54;

      for (let i = 0; i < count; i++) {
        const angle = angleMin + Math.random() * (angleMax - angleMin);
        const speed = baseSpeed * (0.62 + Math.random() * 0.52);
        const isStreamer = i % 6 === 0;
        pieces.push({
          x: originX + (side === "left" ? Math.random() * 16 : -Math.random() * 16),
          y: originY + Math.random() * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          width: isStreamer ? 5 + Math.random() * 4 : 7 + Math.random() * 6,
          height: isStreamer ? 12 + Math.random() * 8 : 5 + Math.random() * 5,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.22,
          tiltAngle: Math.random() * Math.PI * 2,
          tiltSpeed: 0.07 + Math.random() * 0.09,
          shape: i % 5 === 0 ? "circle" : "rect",
        });
      }
    };

    // Wave 1: twin heavy cannons from bottom-left and bottom-right corners
    spawnCornerCannon("left", 95, 1);
    spawnCornerCannon("right", 95, 1);

    // Wave 2: staggered second burst from both bottom corners for fuller celebratory feel
    const wave2Timer = window.setTimeout(() => {
      spawnCornerCannon("left", 55, 0.92);
      spawnCornerCannon("right", 55, 0.92);
    }, 260);

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const fadeProgress = Math.max(0, (elapsed - (durationMs - 1000)) / 1000);
      const globalAlpha = Math.max(0, 1 - fadeProgress);

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      if (elapsed >= durationMs || globalAlpha <= 0) {
        setVisible(false);
        return;
      }

      ctx.globalAlpha = globalAlpha;

      for (const p of pieces) {
        p.vx *= 0.985; // horizontal air drag
        p.vy = p.vy * 0.992 + 0.27; // vertical drag + natural gravity
        p.x += p.vx + Math.sin(p.tiltAngle) * 0.55;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.tiltAngle += p.tiltSpeed;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.width * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const scaleY = Math.cos(p.tiltAngle);
          ctx.scale(1, Math.abs(scaleY) < 0.2 ? 0.2 : scaleY);
          ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      clearTimeout(wave2Timer);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [durationMs]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}
