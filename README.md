# ⚽ Golazo26

**Live 2026 FIFA World Cup scores + a penalty shootout game.** No ads, no login, no build step — one HTML page.

## Features

- **📅 Match Center** — full tournament schedule (Jun 11 – Jul 19, 2026), every match day from the group stage to the final. Live scores with match clock auto-refresh every 60s while you're viewing today. Kickoff times shown in your local timezone. Data from ESPN's public scoreboard API (no key required).
- **🥅 Penalty Shootout** — pick your nation, best-of-5 penalties with sudden death. You shoot *and* you save: aim with the crosshair (corners beat the keeper more often, but you might drag it wide), then guess the dive zone when the CPU steps up. Confetti when you lift it. 🏆

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Deep links: `#game` opens the shootout tab, `?team=argentina#game` jumps straight into a match.

## Stack

Vanilla HTML/CSS/JS + canvas. Zero dependencies, zero build.

---

*Unofficial fan project — not affiliated with FIFA.*
