# Civitas

Civitas is a browser-based 3D city and society simulation. It is designed for static hosting on GitHub Pages and runs without a project-specific backend, hosted database, or server-side API.

## Run

1. Enable GitHub Pages for the `main` branch and repository root.
2. Open the repository's GitHub Pages URL.
3. The application stores its working city in the browser's IndexedDB database.

Three.js and OrbitControls are loaded from jsDelivr. Google Fonts are loaded separately. An internet connection is required for those external assets. The interface supports English, Spanish, French, and Japanese.

## Implemented systems

### 3D construction and land
- Procedural city terrain and lower-detail surrounding-world terrain.
- Local terrain raising, lowering, and flattening, with edits included in saves.
- Placement, selection, inspection, and demolition of data-defined facilities.
- Drag-to-draw road construction that creates connected, rotated road segments along the drawn path.
- Basic overlap, slope, height, zoning, and municipal-funding checks.
- Construction schedules with material consumption, workforce constraints, progress, and facility activation on completion.
- Distinct visual details for roads, parks, homes, commercial buildings, industrial facilities, utilities, and public services.
- Schematic 3D interior inspection for supported buildings.
- Lower-detail distant settlements and distance-dependent regional simulation fidelity.

### People and households
- Individual resident records with age, household, education, occupation, income, savings, health, personality, and civic preferences.
- Household formation, independent living, births, aging, retirement, mortality, and migration.
- Household income, savings, rent pressure, housing vacancy, and homelessness.
- Individual records remain in the save after death or emigration; active population counts exclude them.

### Employment and economy
- Data-driven occupation and industry catalogs.
- Commercial and industrial businesses with employees, inventories, output, sales, prices, wages, operating expenses, capital, credit, interest, and insolvency.
- Public employers for schools, hospitals, utilities, police, fire services, roads, and transit.
- Public payroll charged to the corresponding municipal department appropriation.
- Basic market demand, price pressure, household savings interest, and external trade aggregates.

### Advanced social and urban systems
- Persistent social relationship network for family and coworker ties, with trust and relationship strength.
- Daily health-condition progression, infection exposure, recovery, healthcare capacity constraints, and cumulative case statistics.
- School-age enrollment, education progression, graduation, and dropout risk.
- Household consumption, disposable income, food-insecurity risk, and mortgage debt indicators.
- Commute-distance estimation and mode allocation across walking, transit, and private vehicles, plus freight trip demand.
- Road-network connected-component analysis, transit stop connectivity, and utility reliability indicators.
- Urban heat-island, noise, air-pollution, and green-space-per-resident indicators.
- Expected voter turnout and social-cohesion indicators derived from resident and municipal conditions.
- Persistent personal memory records for illness, recovery, and educational milestones.
- Neighborhood relationship formation, infrastructure asset deterioration, maintenance backlog and annual maintenance estimates.
- Estimated police and fire response times based on population, municipal capacity, incident pressure, and environmental risk.
- Advanced-system state is included in JSON exports and browser saves; older saves are migrated with defaults.

### Municipal government and finance
- Mayor, elected council, political parties, configurable council size, proportional and plurality election systems, and citizen political preferences.
- Ordinances, petitions, public hearings, referenda, and judicial review.
- Municipal taxation for property, income, sales, and business activity.
- Annual budget proposals and council approval.
- Departmental appropriations, project commitments, construction expenditures, operations, public payroll, and welfare spending are constrained by available treasury funds and approved annual and departmental budgets.
- Public works projects reserve funding and spend it when completed.
- Jurisdictional authority checks for taxation, land use, and local ordinances.

### Transport, utilities, services, and environment
- Individual sampled commuter vehicles with shortest-path routing across connected road segments, building-to-road access distance, disconnected-trip detection, congestion delay, traffic demand, and transit capacity.
- Electricity, water, sewage, and waste demand and capacity.
- Schools, hospitals, clinics, police, fire services, parks, education coverage, healthcare coverage, and safety coverage.
- Weather, temperature, precipitation, humidity, wind, soil moisture, groundwater, river flow, water quality, air quality, vegetation, ecosystem health, drought, flooding, landslide risk, and seismic alerts.
- Crime and justice indicators, court caseload processing, welfare benefits, and social wellbeing measures.

### Surrounding world and extensibility
- Regional population and economic indicators, external migration pressure, trade aggregates, and distance-dependent simulation fidelity.
- Separate JSON catalogs for facilities, occupations, industries, resources, technologies, policies, and events.
- Researchable technologies unlock advanced facilities such as public transit and solar farms.
- Facilities, occupations, industries, resources, technologies, policies, and events can be extended through data files rather than editing the rendering core.

### Time and persistence
- One real hour represents one simulation day.
- Pause and simulation speed controls.
- Browser-local IndexedDB saving, five-minute autosave, urgent saves after major edits, and unsaved-change warnings.
- JSON import/export for portable backups.
- Saved simulation state includes residents, households, businesses, government, finance, construction, land, environment, events, and terrain edits.

## Data layout

```text
data/
  facilities/
  occupations/
  industries/
  resources/
  technologies/
  policies/
  events/
locales/
  en.json
  es.json
  fr.json
  ja.json
src/
  main.js
  simulation.js
  city-systems.js
```

## Tests

The simulation modules use Node.js built-in test runner and require no third-party packages:

```sh
npm test
```

## Current limitations

Civitas is still under active development. Several systems are currently simplified models and are not empirically calibrated forecasts. In particular:

- The transport system routes a bounded sample of commuter vehicles over the road graph. It does not yet simulate every resident as a moving agent, pedestrian pathfinding, lane-level traffic interactions, public-transit timetables, or signal control.
- Utility networks are represented by facility capacity and citywide demand rather than a complete physical pipe, cable, and substation graph.
- Housing ownership, mortgages, rent contracts, and property transactions are not yet a full market.
- Production chains, detailed inventories, labor contracts, and banking products remain simplified.
- Judicial review, petitions, and referenda have a basic procedural model rather than a complete legal code and deliberative process.
- Natural systems use simplified citywide indicators; there is no full fluid, weather, geological, or ecological physics solver.
- The surrounding world uses regional aggregates rather than fully simulated individual residents in every external settlement.
- Parcel subdivision, detailed floor-area enforcement, underground infrastructure, and fully modeled building interiors remain incomplete.
- The current browser simulation runs on the main thread. Very large cities will need profiling, spatial indexing, worker-based simulation, and further rendering optimization.
- The prototype has not undergone comprehensive cross-browser, long-duration, or large-population performance testing.

The intent is to keep the city itself at a consistent simulation detail level while gradually reducing detail with distance outside the city. Scientific realism is approached through explicit causal systems and transparent model parameters, not by claiming exact prediction.

## Persistence and privacy

The current city is stored locally in the browser. It is not synchronized between devices. Clearing browser data can remove the local save, so export JSON backups regularly.

## Development status

This repository is a working prototype with an expanding simulation foundation. A feature appearing in the interface does not imply that its underlying model is complete or empirically validated.


## Automated tests

Run the advanced-system tests with Node.js 20 or later:

```sh
node --test tests/advanced-systems.test.js
```
