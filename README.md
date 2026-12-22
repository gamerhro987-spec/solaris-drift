# Solaris Drift

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/gamerhro987-spec/solaris-drift/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/gamerhro987-spec/solaris-drift/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original offline HTML5 3D chase-camera arcade kart racer built with zero external dependencies for the [make.fun Best Kart Racer Game](https://make.fun/c/best-kart-racer-game-20261222-1600) competition.

## Features

- **6 Distinct Racers on the Starting Grid**: SOL, KAI, ZARA, REX, NOVA, and MIRA with unique liveries, racing lines, and AI item tactics.
- **3 Original Tracks with Shortcuts**: *Coral Bay Circuit*, *Canyon Mesa Loop*, and *Starlight Marina* — each with swaying palms, spectator grandstands, chevron boost pads, `?` item rows, and discoverable off-road shortcuts.
- **2-Stage Drift-Turbo System**: Hold `Shift` or `Space` into corners to kick out the rear, charge Stage 1 Cyan sparks (Mini-Turbo) and Stage 2 Gold flames (Super-Turbo), and launch out of apexes.
- **5 Comeback-Weighted Pickup Items**: Solar Boost, Pulse Bolt (homing), Starlight Mine, Aegis Dome (shield), and Tempest Surge (comeback shockwave).
- **Procedural WebAudio Synth Engine**: Dynamic engine RPM, drift tire screech, turbo charge chimes, item SFX, countdown beeps, and toggleable arcade synth music.
- **Deterministic Screenshot Modes**: Open with `?shot=start`, `?shot=grid`, `?shot=drift`, or `?shot=finish`.

## Play Locally

```bash
node serve.ts
# Open http://localhost:8080 in Chrome
```

## Build Dossier Output

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```
