# AngryVPN Design System (`DESIGN.md`)

Design Read:
Reading this as: Editorial daylight-sky consumer VPN site anchored around the clip-free Blue Wi-Fi Guardian Shield SVG identity (`#0037f5`), with one cohesive brand palette (`#0037f5` Guardian Blue, `#eef2ff` sky tint, `#ffffff` pure white surfaces, `#0f172a` / `#475569` slate ink) and full-viewport desktop section cadence (`calc(100dvh - 4.1rem)` per section) (`ENERGY 2 / RHYTHM 2 / MOTION 2`).

## 1. Visual Architecture & Unified Palette

- **Clip-Free Animated Guardian Logo (`GuardianLogo.tsx`, `icon.svg`)**: Traced vector emblem (`viewBox="-80 -95 964 932"`, `overflow-visible`) with propagating Wi-Fi waves, blinking eyes, pointer tilt, and unclipped upward Wi-Fi burst on click with zero outer ring border.
- **Daylight Sky Canvas (`WorldSkyCanvas.tsx` + `skyCloudPainter.ts`)**: Gradient sky (`#cbe4ff -> #f8fafc`) with drifting white clouds beneath flat solid white `#ffffff` panels (`border: 1px solid #cbd5e1`).
- **Strictly Unified Brand Palette Across Labels (`R-29`)**: Zero off-palette green/amber/red status pills. Status tags and route badges (`Online`, `Encrypted Tunnel`, `Direct Local`, `Auto Blocked`, `active`) stay strictly inside our slate + Guardian Blue family (`#eef2ff` / `#0037f5`, `#ffffff` / `#0f172a`, `#0f172a` / `#ffffff`, `#f1f5f9` / `#334155`).
- **Full-Viewport Desktop Rhythm (`md:min-h-[calc(100dvh-4.1rem)]`)**:
  1. Hero (`#top`): Value headline beside floating animated `<GuardianHeroEmblem />`.
  2. Split Rule Inspector (`#fitur`): Clickable 3-rule sidebar beside structured policy breakdown.
  3. Gateways & Route Check (`#koneksi`): Two-column split showing the 4-node regional gateway list beside the live domain route inspector.
  4. Free Trial Strip & Plan Builder (`#paket`): Horizontal free-trial bar above the 2-column IDR plan configurator.
  5. Client Setup & FAQ (`#panduan`) + single-row `Footer`.

## 2. Verified WCAG 2.x Brand Palette (`contrast-check.py`)

- `--guardian-blue`: `#0037f5` (`#ffffff` ink **7.33:1 PASS**, `#eef2ff` tag **6.56:1 PASS**, `#cbe4ff` sky **5.61:1 PASS**)
- `--sky-canvas`: `#f8fafc` (`#0f172a` ink **17.06:1 PASS**, `#475569` ink **7.24:1 PASS**)
- `--card-surface`: `#ffffff` (`#0f172a` ink **17.85:1 PASS**, `#334155` on `#f1f5f9` **9.45:1 PASS**)
- `--badge-drop`: `#ffffff` on `#0f172a` (**17.85:1 PASS**)
