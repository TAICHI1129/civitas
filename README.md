# Civitas

**Civitas** is a browser-based 3D urban and society simulation project.

The project is designed for static hosting on GitHub Pages. The application runs in the browser and stores the current city locally; it does not require a project-specific backend or hosted database.

## Run

Open the GitHub Pages URL after enabling Pages for the repository, or serve the repository root with any static HTTP server during development.

Three.js and its OrbitControls module are loaded from jsDelivr. An internet connection is required for those modules and the optional Google Fonts stylesheet.

## Current prototype

- Procedurally generated 3D terrain with orbit, zoom, and pan controls.
- Basic placement and demolition of residential, commercial, industrial, road, and park objects.
- Object inspection and construction-cost display.
- English, Spanish, French, and Japanese interface translations.
- Browser-local IndexedDB saves, a manual save action, five-minute autosave, and JSON import/export.
- Unsaved-change warning when leaving or reloading the page.
- A simulation calendar with pause and speed controls. One real hour represents one simulation day.

This is an early technical foundation, not yet the full city simulation. The current buildings are placeholder geometric models. Population, households, businesses, transport, utilities, land ownership, municipal government, budgets, elections, natural systems, and detailed economic and social models remain to be implemented.

## Project structure

```text
.
├── index.html
├── styles.css
├── src/
│   └── main.js
├── data/
│   └── facilities/
│       ├── index.json
│       ├── residential.json
│       ├── commercial.json
│       ├── industrial.json
│       ├── road.json
│       └── park.json
└── locales/
    ├── en.json
    ├── es.json
    ├── fr.json
    └── ja.json
```

## Data and persistence

The save format is JSON and currently uses schema version 1. The browser's IndexedDB database is named `civitas-local`. Exported JSON files are the portable backups; clearing browser data can remove the local working save.

The simulation model is intended to remain independent of the interface language. Localized labels belong in `locales/`. Facility definitions are loaded from `data/facilities/index.json` and the individual JSON files it lists, so adding a facility definition does not require editing the simulation code.

## Design direction

The long-term architecture is modular and data-driven. Facilities, occupations, industries, resources, technologies, policies, events, and building models should be extensible without rewriting the simulation core. The city itself is intended to be simulated at a consistent level of detail, while the surrounding world uses gradually reduced fidelity with distance.

The project targets static browser hosting. Persistent multiplayer, shared world state, and server-authoritative simulation are outside the current GitHub Pages-only architecture.
