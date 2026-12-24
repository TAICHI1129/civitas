# Civitas

**Civitas** is a browser-based 3D urban and society simulation project designed for static hosting on GitHub Pages.

The application runs in the browser and stores the current city locally. It does not require a project-specific backend, hosted database, or server-side API.

## Run

Enable GitHub Pages for the repository using the `main` branch and repository root, then open the Pages URL. During development, serve the repository root with a static HTTP server.

Three.js and OrbitControls are loaded from jsDelivr. An internet connection is required for these modules. The interface currently supports English, Spanish, French, and Japanese.

## Implemented foundation

- Procedural 3D terrain and camera orbit, zoom, and pan.
- Placement, selection, inspection, and demolition of residential, commercial, industrial, road, and park objects.
- Facility definitions loaded from JSON, separate from the rendering and simulation code.
- Individual resident records with age, household membership, education, employment, income, savings, health, and personality attributes.
- Household creation when residential facilities are built, household income and savings, and probabilistic births.
- Individual aging, retirement, mortality, and retained deceased-person records.
- Commercial and industrial business records, staffing, wages, daily revenue and expenses, operating capital, and insolvency closure.
- Basic job matching between residents and business vacancies.
- Live population, household, operating-business, and employment indicators.
- A simulation calendar with pause and speed controls. One real hour represents one simulation day.
- English, Spanish, French, and Japanese interface translations.
- Browser-local IndexedDB saves, manual saving, five-minute autosaving, and JSON import/export.
- Unsaved-change warning when leaving or reloading the page.

## Simulation model status

The current social and economic model is an early, deliberately simplified foundation. Its rates and financial values are provisional model parameters, not empirically calibrated forecasts. The model does not yet represent the full range of demographic, household, business, labor-market, or economic behavior.

The following major systems remain incomplete:

- A complete household lifecycle, housing market, rent, mortgages, homelessness, and residential capacity.
- Full education, healthcare, welfare, crime prevention, justice, culture, and social relationship systems.
- A general labor market with configurable occupations, skills, qualifications, recruitment, working hours, and wages.
- Production chains, inventories, market supply and demand, prices, trade, banking, credit, and monetary policy.
- A legally constrained municipal government with a mayor, council, elections, ordinances, departments, and judicial review.
- An appropriations-based municipal budget that prevents commitments and spending beyond authorized funds.
- Land ownership, zoning enforcement, parcel subdivision, building codes, and a full construction economy.
- Road networks, traffic simulation, public transport, logistics, utilities, and service coverage.
- Climate, hydrology, soil, geology, ecosystems, pollution, and natural disasters.
- The surrounding world, migration, intercity trade, and distance-dependent simulation fidelity outside the city.
- Terrain editing, detailed building models and interiors, underground infrastructure, and construction scheduling.
- Event scheduling and causal effects across social, economic, and environmental systems.

## Extensible data

Definitions are kept outside the core application code so that new content can be added without rewriting the renderer:

- `data/facilities/`: buildable facility definitions.
- `data/occupations/`: occupation definitions.
- `data/industries/`: industry definitions.
- `data/resources/`: resource definitions.
- `data/technologies/`: technology definitions.
- `data/policies/`: policy definitions.
- `data/events/`: event definitions.
- `locales/`: interface translations.

Some catalogs are currently schema foundations and are not yet connected to active simulation systems. Facility definitions are loaded by the running application; the other catalogs are being introduced for subsequent simulation modules.

## Persistence

The browser's IndexedDB database is named `civitas-local`. Exported JSON files are the portable backups. Clearing browser data can remove the local working save. The save schema currently remains version 1 and accepts older version-1 saves without the new society state by initializing an empty society.

## Technical direction

- Static hosting on GitHub Pages.
- HTML, CSS, JavaScript, WebGL, and Three.js.
- IndexedDB for local persistence and JSON for portable saves and definitions.
- Modular simulation code with data-driven definitions.
- The city is intended to use a consistent simulation detail level throughout. The surrounding world is intended to use gradually reduced fidelity with distance.
- Rendering and simulation performance will require profiling and optimization as the number of objects and individual agents grows.

## Important limitations

This is an actively developed prototype, not a completed city simulator. No claim is made that the current simplified model is scientifically calibrated or that every planned system is implemented. The application has not yet undergone comprehensive cross-browser or performance testing.
