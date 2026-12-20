"use client";

import { useEffect, useRef, useState } from "react";

const GUARDIAN_PATHS = {
  wifi3:
    "M348.5 15.0 Q376.0 11.0 401.0 11.0 Q426.0 11.0 440.5 12.5 Q455.0 14.0 473.5 17.5 Q492.0 21.0 510.5 26.5 Q529.0 32.0 548.5 40.0 Q568.0 48.0 587.5 58.5 Q607.0 69.0 623.5 80.5 Q640.0 92.0 653.5 103.5 L667.0 115.0 L646.0 135.5 Q625.0 156.0 623.0 156.5 L621.0 157.0 L604.5 143.5 Q588.0 130.0 573.5 121.0 Q559.0 112.0 546.5 106.0 Q534.0 100.0 516.5 93.5 Q499.0 87.0 485.5 83.5 Q472.0 80.0 453.5 77.0 Q435.0 74.0 402.5 74.0 Q370.0 74.0 355.5 76.0 Q341.0 78.0 324.5 82.0 Q308.0 86.0 284.5 95.0 Q261.0 104.0 238.0 117.5 Q215.0 131.0 198.5 144.5 L182.0 158.0 L159.5 136.5 L137.0 115.0 L148.0 105.5 Q159.0 96.0 170.5 87.5 Q182.0 79.0 197.5 69.5 Q213.0 60.0 242.5 46.5 Q272.0 33.0 296.5 26.0 Q321.0 19.0 348.5 15.0 Z",
  wifi2:
    "M374.5 124.5 Q400.0 122.0 424.5 124.0 Q449.0 126.0 473.0 132.0 Q497.0 138.0 508.5 142.5 Q520.0 147.0 534.5 154.5 Q549.0 162.0 567.0 175.5 L585.0 189.0 L562.5 210.5 L540.0 232.0 L527.0 222.0 Q514.0 212.0 498.0 204.0 Q482.0 196.0 463.5 190.5 Q445.0 185.0 430.5 183.0 Q416.0 181.0 396.5 181.5 Q377.0 182.0 353.5 187.5 Q330.0 193.0 311.0 202.0 Q292.0 211.0 278.0 221.5 L264.0 232.0 L242.0 211.0 L220.0 190.0 L224.0 185.5 Q228.0 181.0 244.0 170.0 Q260.0 159.0 282.0 149.0 Q304.0 139.0 326.5 133.0 Q349.0 127.0 374.5 124.5 Z",
  wifi1:
    "M378.5 230.5 Q388.0 229.0 402.5 229.0 Q417.0 229.0 432.5 232.0 Q448.0 235.0 464.5 242.0 Q481.0 249.0 487.5 253.0 Q494.0 257.0 498.5 261.5 L503.0 266.0 L482.5 285.5 L462.0 305.0 L449.0 296.5 Q436.0 288.0 428.5 285.5 Q421.0 283.0 412.5 282.0 Q404.0 281.0 389.0 283.5 Q374.0 286.0 366.5 289.5 Q359.0 293.0 351.0 299.0 L343.0 305.0 L322.5 285.0 L302.0 265.0 L309.0 259.5 Q316.0 254.0 330.5 246.5 Q345.0 239.0 357.0 235.5 Q369.0 232.0 378.5 230.5 Z",
  wifiDot:
    "M392.0 312.5 Q396.0 311.0 403.0 311.0 Q410.0 311.0 413.5 312.5 Q417.0 314.0 421.0 317.0 Q425.0 320.0 428.0 325.5 Q431.0 331.0 431.5 337.0 Q432.0 343.0 430.0 349.0 Q428.0 355.0 425.0 358.5 Q422.0 362.0 415.5 365.0 Q409.0 368.0 402.5 368.0 Q396.0 368.0 392.0 366.5 Q388.0 365.0 383.5 361.0 Q379.0 357.0 376.5 351.5 Q374.0 346.0 374.0 339.5 Q374.0 333.0 375.5 329.0 Q377.0 325.0 382.5 319.5 Q388.0 314.0 392.0 312.5 Z",
  browL:
    "M29.0 232.0 L11.0 202.0 L33.0 213.5 Q55.0 225.0 195.5 292.0 Q336.0 359.0 351.5 379.0 Q367.0 399.0 376.5 415.0 Q386.0 431.0 391.5 443.0 L397.0 455.0 L376.5 442.5 Q356.0 430.0 279.5 390.0 Q203.0 350.0 125.0 306.0 Q47.0 262.0 29.0 232.0 Z",
  browR:
    "M760.5 217.5 L792.0 201.0 L773.0 232.0 Q754.0 263.0 669.5 310.5 Q585.0 358.0 511.0 397.0 Q437.0 436.0 422.0 446.0 L407.0 456.0 L413.5 442.5 Q420.0 429.0 427.5 416.5 Q435.0 404.0 445.5 389.0 Q456.0 374.0 463.0 366.0 Q470.0 358.0 599.5 296.0 Q729.0 234.0 760.5 217.5 Z",
  eyeL:
    "M160.5 378.0 L157.0 366.0 L194.0 383.5 L231.0 401.0 L231.5 405.5 Q232.0 410.0 236.0 419.0 Q240.0 428.0 249.0 436.5 Q258.0 445.0 266.5 448.0 Q275.0 451.0 305.5 453.5 L336.0 456.0 L294.5 465.0 Q253.0 474.0 243.0 473.5 Q233.0 473.0 223.5 469.0 Q214.0 465.0 206.5 459.0 Q199.0 453.0 190.0 441.0 Q181.0 429.0 172.5 409.5 Q164.0 390.0 160.5 378.0 Z",
  eyeR:
    "M610.5 383.0 L646.0 366.0 L646.5 367.0 Q647.0 368.0 642.5 382.0 Q638.0 396.0 630.0 413.5 Q622.0 431.0 615.5 440.0 Q609.0 449.0 598.0 458.0 Q587.0 467.0 580.5 469.5 Q574.0 472.0 565.0 473.0 Q556.0 474.0 537.5 471.0 Q519.0 468.0 493.0 462.0 L467.0 456.0 L497.5 453.5 Q528.0 451.0 538.0 447.5 Q548.0 444.0 553.5 439.5 Q559.0 435.0 563.0 429.5 Q567.0 424.0 571.0 412.0 Q575.0 400.0 610.5 383.0 Z",
  shieldCrest:
    "M46.0 326.5 L46.0 316.0 L71.0 328.0 L96.0 340.0 L97.0 353.5 Q98.0 367.0 100.0 377.0 Q102.0 387.0 110.0 410.5 Q118.0 434.0 130.5 455.0 Q143.0 476.0 159.5 494.0 Q176.0 512.0 187.0 521.0 Q198.0 530.0 213.0 540.0 Q228.0 550.0 281.5 581.5 Q335.0 613.0 368.5 636.5 L402.0 660.0 L434.0 637.0 Q466.0 614.0 527.5 577.5 Q589.0 541.0 610.0 525.0 Q631.0 509.0 646.5 491.5 Q662.0 474.0 669.0 463.0 Q676.0 452.0 682.0 440.0 Q688.0 428.0 695.0 405.0 Q702.0 382.0 704.5 361.0 L707.0 340.0 L731.5 328.0 L756.0 316.0 L756.5 323.5 Q757.0 331.0 753.5 361.0 Q750.0 391.0 743.0 416.0 Q736.0 441.0 724.5 466.0 Q713.0 491.0 697.0 514.5 Q681.0 538.0 663.5 556.0 Q646.0 574.0 631.5 585.5 Q617.0 597.0 552.0 639.0 Q487.0 681.0 444.5 711.5 L402.0 742.0 L363.5 714.5 Q325.0 687.0 256.0 642.5 Q187.0 598.0 167.5 582.0 Q148.0 566.0 135.0 552.0 Q122.0 538.0 113.0 526.0 Q104.0 514.0 96.0 501.0 Q88.0 488.0 80.0 471.5 Q72.0 455.0 67.0 441.5 Q62.0 428.0 56.5 405.5 Q51.0 383.0 48.5 360.0 Q46.0 337.0 46.0 326.5 Z",
};

/**
 * Pure Blue Wi-Fi Guardian brand mark for light navbar and footer surfaces
 * with no background backing box or outline.
 */
export function GuardianBrandMark({
  className = "h-8 w-8",
  color = "#0037f5",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg viewBox="-40 -50 884 842" aria-hidden="true" className={`overflow-visible ${className}`}>
      <g fill={color}>
        <path d={GUARDIAN_PATHS.wifi3} className="guardian-arc-3" />
        <path d={GUARDIAN_PATHS.wifi2} className="guardian-arc-2" />
        <path d={GUARDIAN_PATHS.wifi1} className="guardian-arc-1" />
        <path d={GUARDIAN_PATHS.wifiDot} className="guardian-dot" />
        <path d={GUARDIAN_PATHS.browL} />
        <path d={GUARDIAN_PATHS.browR} />
        <path d={GUARDIAN_PATHS.eyeL} className="guardian-blink" />
        <path d={GUARDIAN_PATHS.eyeR} className="guardian-blink" />
        <path d={GUARDIAN_PATHS.shieldCrest} />
      </g>
    </svg>
  );
}

/**
 * Interactive Hero Blue Wi-Fi Guardian emblem floating directly over the bright sky canvas
 * with overflow-visible bounds so wave motion and click surges never clip on any edge.
 */
export function GuardianHeroEmblem() {
  const [surgeCount, setSurgeCount] = useState(0);
  const [surging, setSurging] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 360));
      setGaze({ x: nx, y: ny });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerSurge = () => {
    setSurgeCount((c) => c + 1);
    setSurging(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setSurging(false), 680);
  };

  return (
    <div className="relative mx-auto flex w-full max-w-[240px] items-center justify-center overflow-visible sm:max-w-[380px] lg:max-w-[430px]">
      <button
        ref={containerRef}
        type="button"
        onClick={triggerSurge}
        data-surge-count={surgeCount}
        data-surging={surging ? "true" : "false"}
        aria-label="Interactive AngryVPN Blue Wi-Fi Guardian Shield emblem"
        className="guardian-emblem relative w-full cursor-pointer select-none overflow-visible rounded-3xl border-0 bg-transparent p-4 transition-transform duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0037f5]"
        style={{
          transform: `translate3d(${(gaze.x * 7).toFixed(1)}px, ${(gaze.y * 5).toFixed(1)}px, 0) ${
            surging ? "scale(1.05)" : ""
          }`,
        }}
      >
        <svg viewBox="-80 -95 964 932" aria-hidden="true" className="h-auto w-full overflow-visible">
          <g fill="#0037f5" className="guardian-float">
            <path d={GUARDIAN_PATHS.wifi3} className={surging ? "guardian-arc-3 guardian-surge" : "guardian-arc-3"} />
            <path d={GUARDIAN_PATHS.wifi2} className={surging ? "guardian-arc-2 guardian-surge" : "guardian-arc-2"} />
            <path d={GUARDIAN_PATHS.wifi1} className={surging ? "guardian-arc-1 guardian-surge" : "guardian-arc-1"} />
            <path d={GUARDIAN_PATHS.wifiDot} className="guardian-dot" />

            <g
              style={{
                transform: `translate3d(${(gaze.x * 5).toFixed(1)}px, ${(gaze.y * 4).toFixed(1)}px, 0)`,
                transition: "transform 160ms ease-out",
              }}
            >
              <g className={surging ? "guardian-brow-clamp" : ""}>
                <path d={GUARDIAN_PATHS.browL} />
                <path d={GUARDIAN_PATHS.browR} />
              </g>
              <path d={GUARDIAN_PATHS.eyeL} className="guardian-blink" />
              <path d={GUARDIAN_PATHS.eyeR} className="guardian-blink" />
            </g>

            <path d={GUARDIAN_PATHS.shieldCrest} />
          </g>
        </svg>
      </button>
    </div>
  );
}
