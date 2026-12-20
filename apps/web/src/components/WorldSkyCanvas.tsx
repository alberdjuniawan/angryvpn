"use client";

import { useEffect, useRef } from "react";
import { useCanHover, usePrefersReducedMotion } from "@/hooks/useMotion";
import { buildNaturalCloudLayer, type SkyLayerSpec } from "./skyCloudPainter";

interface ActiveSkyStratum {
  spec: SkyLayerSpec;
  speed: number;
  depth: number;
  sheet: HTMLCanvasElement | null;
}

const SKY_STRATA: Omit<ActiveSkyStratum, "sheet">[] = [
  {
    // High wind-sheared cirrus ribbons along upper sky wash
    spec: {
      seed: 11,
      freqX: 4,
      freqY: 6,
      threshold: 0.34,
      softness: 0.30,
      verticalCenter: 0.24,
      verticalSpread: 0.34,
      tintR: 230,
      tintG: 241,
      tintB: 255,
      maxAlpha: 0.78,
    },
    speed: 0.0045,
    depth: 0.18,
  },
  {
    // Mid-altitude soft sunlit cumulus haze floating near horizon
    spec: {
      seed: 29,
      freqX: 3,
      freqY: 5,
      threshold: 0.31,
      softness: 0.28,
      verticalCenter: 0.56,
      verticalSpread: 0.44,
      tintR: 222,
      tintG: 236,
      tintB: 254,
      maxAlpha: 0.88,
    },
    speed: 0.0072,
    depth: 0.32,
  },
];

export function WorldSkyCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const canHover = useCanHover();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const layers: ActiveSkyStratum[] = SKY_STRATA.map((item) => ({
      ...item,
      sheet: buildNaturalCloudLayer(280, 148, item.spec),
    }));

    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;

    const resize = () => {
      const w = Math.max(1, Math.floor(window.innerWidth * 0.55));
      const h = Math.max(1, Math.floor(window.innerHeight * 0.55));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    window.addEventListener("resize", resize);

    const onPointerMove = (e: PointerEvent) => {
      if (!canHover) return;
      pointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const renderFrame = (t: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const scrollY = window.scrollY || 0;
      const skyFade = Math.max(0.45, 1 - scrollY / 1600);

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      for (const layer of layers) {
        if (!layer.sheet) continue;
        const tileW = Math.max(w * 1.15, h * 1.9);
        const shiftPx = ((t * layer.speed) % 1) * tileW;
        const pxOffset = -shiftPx - smoothX * layer.depth * 18;
        const pyOffset = -smoothY * layer.depth * 10 - Math.min(scrollY, 700) * 0.04 * layer.depth;

        ctx.globalAlpha = skyFade;
        // Seamless dual-tile composite across full viewport width
        for (let drawX = pxOffset; drawX < w; drawX += tileW) {
          ctx.drawImage(layer.sheet, drawX, pyOffset - 24, tileW, h + 48);
        }
        if (pxOffset > 0) {
          ctx.drawImage(layer.sheet, pxOffset - tileW, pyOffset - 24, tileW, h + 48);
        }
      }

      ctx.restore();
    };

    if (reduced) {
      renderFrame(0);
      return () => {
        window.removeEventListener("resize", resize);
        window.removeEventListener("pointermove", onPointerMove);
      };
    }

    let rafId = 0;
    let last = performance.now();
    const start = last;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        const ease = 1 - Math.exp(-4.0 * dt);
        smoothX += (pointerX - smoothX) * ease;
        smoothY += (pointerY - smoothY) * ease;
        renderFrame((now - start) / 1000);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [reduced, canHover]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          "linear-gradient(180deg, #d7e8ff 0%, #ebf3ff 26%, #f6faff 58%, #f8fafc 100%)",
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
