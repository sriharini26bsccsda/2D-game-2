# G0917: Dynamo Anemometer

A 2D physics-driven platformer set inside hydroelectric turbine pits. Angle cup rotors across flywheel-coil anemometer assemblies, equalize wind-speed gauges across chamber arrays, dampen backspin torque spikes, and evade your 3-second trailing shadow echo.

## Levels (4 Chambers)

1. **Level 01 — The Turbine Pit (Guided Starter)**: Calm starter chamber with 3 turbine towers (`T1`, `T2`, `T3`) and step-by-step operator prompts to learn cup-rotor alignment and wind-speed equalization.
2. **Level 02 — Twin-Lane Chamber (Medium)**: Split Lower and Upper Transfer Lanes with 6 stations (`T1–T4`, `R5–R6`), a central bulkhead, and active backspin torque spikes.
3. **Level 03 — Counter-Torque Vault (Hard)**: Three-tier vertical powerhouse (Lower Sump, Mid Conduit Deck, Upper Gantry) with 7 stations (`T1–T4`, `R5–R7`) and dual simultaneous backspin torque surges.
4. **Level 04 — Dynamo Core (Expert)**: Symmetrical West & East turbine pits flanking the Central Dynamo Bridge with 8 stations (`T1–T4`, `R5–R8`), 3 calibration zones, and synchronized torque waves.

## Core Mechanics

- **Angle-Driven Flywheel-Coil Physics**: Cup rotor alignment continuously drives coil induction efficiency and flywheel inertia (`Z` / `C` to angle toward the golden target).
- **Wind-Speed Equalization**: Tune station airflow valves (`Q` / `R`) until every station in a calibration group matches within tolerance and holds steady for 2.5 seconds.
- **3-Second Shadow Echo**: A trailing shadow hazard retraces your path 3.0 seconds behind you. Crossing it interrupts movement and disrupts ongoing calibration locks.
- **Backspin Torque Spikes**: In Levels 2–4, coils telegraph incoming reverse-torque surges (`⚡`). Press `F` near a warning console to dampen the kick, or re-align quickly after the spike.

## Controls

| Action | Keys |
| --- | --- |
| Move | `A` / `D` or `←` / `→` |
| Jump | `W` / `↑` / `Space` |
| Drop Through Catwalk | `S` / `↓` |
| Toggle Station Power | `E` |
| Adjust Airflow (`-` / `+`) | `Q` / `R` (or HUD buttons) |
| Angle Cup Rotor (`‹` / `›`) | `Z` / `C` (or HUD buttons) |
| Dampen Torque Surge | `F` |
| Operator Field Guide | `H` (or `? H` pill) |
| Mute / Unmute Audio | `M` (or `SND` pill) |
| Restart / Select Level | `X` / `1`–`4` |

## Running & Verification

- Open `index.html` directly in any modern browser (supports `?level=1` through `?level=4`).
- Open `tests/verify.html` in a browser to run the automated level geometry, station coverage, and platform reachability suite (`0 FAILURES`).
