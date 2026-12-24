const DAY = 86400000;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
let resourceDefinitions = [];
let technologyDefinitions = [];
let policyDefinitions = [];
let eventDefinitions = [];

export function configureCityCatalogs(catalogs) {
  resourceDefinitions = Array.isArray(catalogs?.resources) ? catalogs.resources : [];
  technologyDefinitions = Array.isArray(catalogs?.technologies) ? catalogs.technologies : [];
  policyDefinitions = Array.isArray(catalogs?.policies) ? catalogs.policies : [];
  eventDefinitions = Array.isArray(catalogs?.events) ? catalogs.events : [];
}

export function initializeCityCatalogState(state) {
  state.policies = policyDefinitions.map((definition) => ({ id: definition.id, enabled: definition.defaultEnabled !== false }));
  state.technologies = [...new Set([...(state.technologies || []), "basic-construction"])];
  const stock = {
    electricity: state.resources?.electricityKwh || 0,
    "fresh-water": state.resources?.waterM3 || 0,
    "construction-materials": state.resources?.constructionMaterialsTonnes || 0,
    food: state.resources?.foodTonnes || 0
  };
  state.resources.catalog = resourceDefinitions.map((definition) => ({
    id: definition.id, unit: definition.unit, renewable: Boolean(definition.renewable),
    quantity: stock[definition.id] ?? 0
  }));
  return state;
}

export function createSystemsState() {
  return {
    version: 1,
    nextId: 1,
    government: {
      mayor: { name: "Interim Mayor", partyId: "civic" },
      council: Array.from({length: 5}, (_, i) => ({ seat: i + 1, member: "Council Member " + (i + 1), partyId: "civic" })),
      parties: [{ id: "civic", name: "Civic List", platform: ["public-services", "balanced-budget"] }],
      ordinances: [],
      petitions: [],
      referenda: [],
      elections: { lastDate: "2026-01-01", intervalYears: 4, system: "proportional", seats: 5 },
      authority: { landUse: true, localRoads: true, water: true, waste: true, publicHealth: true, schools: true, police: true, taxation: true, foreignPolicy: false, nationalDefense: false }
    },
    privateCapitalCents: 5000000000,
    privateAccounts: [],
    finance: {
      currency: "USD",
      treasuryCents: 1000000000,
      annualBudgetCents: 1000000000,
      budgetProposalCents: null,
      committedCents: 0,
      spentThisYearCents: 0,
      spentByDepartment: {},
      revenueThisYearCents: 0,
      taxRates: { property: 0.012, income: 0.01, sales: 0.02, business: 0.015 },
      appropriations: { administration: 50000000, business: 100000000, roads: 150000000, water: 50000000, sanitation: 70000000, education: 150000000, health: 100000000, safety: 100000000, parks: 50000000, housing: 50000000, utilities: 110000000, contingency: 20000000 },
      accounts: []
    },
    construction: [],
    land: { parcels: [], zoning: { residential: true, commercial: true, industrial: true, public: true, agricultural: true }, buildingRules: { maxHeight: 60, maxCoverage: 0.7, maxFloorAreaRatio: 3 }, ownership: "municipal-unassigned" },
    housing: { units: 0, occupied: 0, vacant: 0, homeless: 0, averageMonthlyRentCents: 95000, mortgageRate: 0.055, transactions: 0, foreclosures: 0 },
    transport: { dailyTrips: 0, congestion: 0, roadCapacity: 0, transitCapacity: 0, transitRoutes: [], averageTravelTimeMinutes: 18, freightDemand: 0 },
    utilities: { electricityCapacity: 0, electricityDemand: 0, waterCapacity: 0, waterDemand: 0, sewageCapacity: 0, sewageDemand: 0, wasteCapacity: 0, wasteGenerated: 0, outages: 0 },
    environment: { temperatureC: 14, precipitationMm: 0, humidity: 0.55, windKph: 8, soilQuality: 0.8, waterQuality: 0.95, airQuality: 0.98, pollution: 0.02, vegetation: 0.4, floodRisk: 0.02, droughtIndex: 0, groundwater: 0.7, riverFlow: 0.6, soilMoisture: 0.55, ecosystemHealth: 0.8, seismicRisk: 0.01, landslideRisk: 0.02 },
    services: { schoolSeats: 0, hospitalBeds: 0, clinicCapacity: 0, policeCapacity: 0, fireCapacity: 0, parkArea: 0, educationCoverage: 0, healthCoverage: 0, safetyCoverage: 0 },
    justice: { reportedIncidents: 0, casesPending: 0, casesResolved: 0, convictions: 0, courtCapacityPerDay: 8, responseRate: 0.5 },
    judiciary: { judges: 3, cases: [], casesResolved: 0 },
    welfare: { dailyBenefitCents: 250, recipients: 0, dailyCostCents: 0, cumulativePaidCents: 0 },
    society: { crimeIndex: 0.08, wellbeing: 0.65, inequality: 0.25, unemploymentRate: 0, educationLevel: 0.55, healthIndex: 0.85, socialTrust: 0.6, migrationBalance: 0 },
    markets: { demandIndex: 1, priceIndex: 1, resourceAvailability: 1, dailyConsumerDemandCents: 0, dailySalesCents: 0, importsCents: 0, exportsCents: 0 },
    banking: { depositsCents: 0, loansCents: 0, annualInterestRate: 0.045, creditAvailableCents: 0, defaults: 0 },
    resources: { electricityKwh: 0, waterM3: 0, foodTonnes: 0, constructionMaterialsTonnes: 500, fuelLitres: 0 },
    world: { regions: [{ id: "nearby-region", name: "Nearby Region", distanceKm: 35, fidelity: 0.8, population: 85000, economicIndex: 1 }, { id: "distant-region", name: "Distant Region", distanceKm: 420, fidelity: 0.35, population: 620000, economicIndex: 1.08 }, { id: "global-market", name: "Global Market", distanceKm: 5000, fidelity: 0.08, population: 8000000000, economicIndex: 1.12 }], importsCents: 0, exportsCents: 0, migrationPressure: 0.1 },
    events: [],
    policies: [],
    technologies: ["basic-construction"],
    history: [],
    lastDate: "2026-01-01T00:00:00.000Z",
    alerts: []
  };
}

export function validateSystemsState(state) {
  if (!state || state.version !== 1 || !state.finance || !state.government || !state.environment) throw new Error("Invalid city systems state");
  const defaults = createSystemsState();
  for (const key of Object.keys(defaults)) {
    if (state[key] === undefined) state[key] = defaults[key];
    else if (defaults[key] && typeof defaults[key] === "object" && !Array.isArray(defaults[key]) && state[key] && typeof state[key] === "object") {
      state[key] = { ...defaults[key], ...state[key] };
    }
  }
  for (const [parent, child] of [
    ["finance", "appropriations"], ["finance", "taxRates"],
    ["government", "authority"], ["government", "elections"],
    ["land", "zoning"], ["land", "buildingRules"]
  ]) state[parent][child] = { ...defaults[parent][child], ...(state[parent][child] || {}) };
  if (!state.finance.appropriations || !state.finance.taxRates) throw new Error("Invalid municipal finance state");
  state.finance.spentByDepartment ??= {};
  state.construction ??= [];
  if (!Array.isArray(state.policies) || !state.policies.length) initializeCityCatalogState(state);
  if (!Array.isArray(state.resources.catalog)) {
    const stock = { electricity: state.resources.electricityKwh || 0, "fresh-water": state.resources.waterM3 || 0, "construction-materials": state.resources.constructionMaterialsTonnes || 0, food: state.resources.foodTonnes || 0 };
    state.resources.catalog = resourceDefinitions.map((definition) => ({ id: definition.id, unit: definition.unit, renewable: Boolean(definition.renewable), quantity: stock[definition.id] ?? 0 }));
  }
  for (const parcel of state.land.parcels) parcel.status ??= "completed";
  for (const parcel of state.land.parcels) parcel.status ??= "completed";
  return state;
}


export function proposeAnnualBudget(state, amountCents) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 10000000 || amountCents > 100000000000) return false;
  state.finance.budgetProposalCents = amountCents;
  state.history.push({ date: state.lastDate, type: "budget-proposed", amountCents });
  return true;
}

export function voteOnBudget(state) {
  const proposal = state.finance.budgetProposalCents;
  if (!Number.isSafeInteger(proposal)) return { passed: false, reason: "no-proposal" };
  const votes = state.government.council.map((member) => {
    const party = state.government.parties.find((item) => item.id === member.partyId);
    const supports = member.partyId === state.government.mayor.partyId
      || (party?.platform || []).includes("balanced-budget") && proposal <= state.finance.annualBudgetCents;
    return { seat: member.seat, partyId: member.partyId, yes: Boolean(supports) };
  });
  const yes = votes.filter((vote) => vote.yes).length;
  let passed = yes > votes.length / 2
    && proposal >= state.finance.spentThisYearCents + state.finance.committedCents;
  if (passed) {
    const oldAppropriations = { ...state.finance.appropriations };
    const oldTotal = Object.values(oldAppropriations).reduce((sum, value) => sum + value, 0) || 1;
    const allocations = Object.fromEntries(Object.entries(oldAppropriations).map(([key, value]) => [key, Math.floor(proposal * value / oldTotal)]));
    for (const key of Object.keys(allocations)) {
      const reserved = state.events.filter((event) => event.type === "public-project" && event.department === key).reduce((sum, event) => sum + event.amountCents, 0);
      if (allocations[key] < (state.finance.spentByDepartment?.[key] || 0) + reserved) passed = false;
    }
    if (passed) {
      const allocated = Object.values(allocations).reduce((sum, value) => sum + value, 0);
      allocations.contingency = (allocations.contingency || 0) + proposal - allocated;
      state.finance.appropriations = allocations;
      state.finance.annualBudgetCents = proposal;
    }
  }
  state.finance.accounts.push({ date: state.lastDate, type: "budget-vote", amountCents: proposal, passed, yesVotes: yes, totalVotes: votes.length });
  state.finance.budgetProposalCents = null;
  return { passed, yesVotes: yes, totalVotes: votes.length };
}


export function authorizePrivateConstruction(state, costCents, sector = "private-development") {
  if (!Number.isSafeInteger(costCents) || costCents < 0) return { ok: false, reason: "invalid-cost" };
  if (costCents > state.privateCapitalCents) return { ok: false, reason: "insufficient-private-capital" };
  state.privateCapitalCents -= costCents;
  const permitFeeCents = Math.round(costCents * 0.005);
  state.finance.treasuryCents += permitFeeCents;
  state.finance.revenueThisYearCents += permitFeeCents;
  state.finance.accounts.push({ date: state.lastDate, type: "permit-fee", amountCents: permitFeeCents });
  state.privateAccounts.push({ date: state.lastDate, type: "private-construction", sector, amountCents: -costCents });
  if (state.privateAccounts.length > 1000) state.privateAccounts.splice(0, state.privateAccounts.length - 1000);
  return { ok: true };
}

export function authorizeConstruction(state, costCents, department = "roads") {
  if (!Number.isSafeInteger(costCents) || costCents < 0) return { ok: false, reason: "invalid-cost" };
  const f = state.finance;
  const available = Math.min(f.treasuryCents - f.committedCents, f.annualBudgetCents - f.spentThisYearCents - f.committedCents);
  const appropriation = f.appropriations[department] ?? f.appropriations.contingency ?? 0;
  const reservedForDepartment = state.events.filter((event) => event.type === "public-project" && event.department === department).reduce((sum, event) => sum + event.amountCents, 0);
  const remaining = appropriation - (f.spentByDepartment?.[department] || 0) - reservedForDepartment;
  if (costCents > available) return { ok: false, reason: "insufficient-treasury", availableCents: available };
  if (costCents > remaining && department !== "contingency") return { ok: false, reason: "appropriation-limit", availableCents: Math.min(available, Math.max(0, remaining)) };
  f.treasuryCents -= costCents;
  f.spentThisYearCents += costCents;
  f.spentByDepartment ??= {};
  f.spentByDepartment[department] = (f.spentByDepartment[department] || 0) + costCents;
  f.accounts.push({ date: state.lastDate, type: "capital-expenditure", department, amountCents: -costCents });
  return { ok: true };
}

export function commitProject(state, project) {
  const amount = Math.round(project.amountCents);
  if (!Number.isSafeInteger(amount) || amount <= 0) return false;
  const department = project.department || "roads";
  const reservedForDepartment = state.events.filter((event) => event.type === "public-project" && event.department === department).reduce((sum, event) => sum + event.amountCents, 0);
  const remaining = (state.finance.appropriations[department] || 0) - (state.finance.spentByDepartment?.[department] || 0) - reservedForDepartment;
  if (state.finance.treasuryCents - state.finance.committedCents < amount || state.finance.annualBudgetCents - state.finance.spentThisYearCents - state.finance.committedCents < amount || amount > remaining) return false;
  state.finance.committedCents += amount;
  state.events.push({ id: "project-" + state.nextId++, type: "public-project", title: project.title, department: project.department || "roads", amountCents: amount, daysRemaining: Math.max(1, Math.round(project.durationDays || 30)), progress: 0 });
  return true;
}

export function setTaxRate(state, tax, rate) {
  if (!state.government.authority.taxation || !(tax in state.finance.taxRates) || !Number.isFinite(rate) || rate < 0 || rate > 0.25) return false;
  state.finance.taxRates[tax] = rate;
  return true;
}

export function passOrdinance(state, ordinance) {
  if (!ordinance || typeof ordinance.title !== "string" || !ordinance.title.trim()) return false;
  const authorityByCategory = { "land-use": "landUse", roads: "localRoads", water: "water", sanitation: "waste", health: "publicHealth", education: "schools", policing: "police" };
  const authority = authorityByCategory[ordinance.category || "general"];
  if (authority && !state.government.authority[authority]) return false;
  const id = "ord-" + state.nextId++;
  state.government.ordinances.push({ id, title: ordinance.title.trim(), category: ordinance.category || "general", enactedAt: state.lastDate, active: true, details: ordinance.details || "" });
  return id;
}

export function addPoliticalParty(state, name, platform = []) {
  if (typeof name !== "string" || !name.trim()) return false;
  const id = "party-" + state.nextId++;
  state.government.parties.push({ id, name: name.trim(), platform: Array.isArray(platform) ? platform : [] });
  return id;
}


export function submitPetition(state, petition) {
  if (!petition || typeof petition.title !== "string" || !petition.title.trim()
    || !Number.isInteger(petition.signatures) || petition.signatures < 1) return false;
  const id = "petition-" + state.nextId++;
  const signatures = Math.min(10000000, petition.signatures);
  const item = { id, title: petition.title.trim(), signatures, submittedAt: state.lastDate, status: "received" };
  if (signatures >= 100) {
    item.status = "public-hearing-scheduled";
    state.events.push({ id: "hearing-" + state.nextId++, type: "civic-event", category: "public-hearing", title: item.title, daysRemaining: 1, durationDays: 1, effects: ["civic-participation"] });
  }
  if (signatures >= 1000) {
    item.status = "referendum-scheduled";
    state.government.referenda.push({ id: "referendum-" + state.nextId++, petitionId: id, title: item.title, daysRemaining: 30, votesFor: 0, votesAgainst: 0 });
  }
  state.government.petitions.push(item);
  state.history.push({ date: state.lastDate, type: "petition", petitionId: id, signatures });
  return id;
}

export function requestJudicialReview(state, ordinanceId, grounds = "legality") {
  const ordinance = state.government.ordinances.find((item) => item.id === ordinanceId && item.active);
  if (!ordinance) return false;
  const id = "case-" + state.nextId++;
  state.judiciary.cases.push({ id, ordinanceId, grounds, filedAt: state.lastDate, daysRemaining: 30, status: "pending" });
  return id;
}

export function setZoning(state, zone, enabled) {
  if (!state.government.authority.landUse || !(zone in state.land.zoning)) return false;
  state.land.zoning[zone] = Boolean(enabled);
  const policy = state.policies.find((item) => item.id === zone + "-zoning");
  if (policy) policy.enabled = Boolean(enabled);
  return true;
}

export function setPolicy(state, id, enabled) {
  const definition = policyDefinitions.find((item) => item.id === id);
  if (!definition) return false;
  let policy = state.policies.find((item) => item.id === id);
  if (!policy) { policy = { id, enabled: Boolean(enabled) }; state.policies.push(policy); }
  policy.enabled = Boolean(enabled);
  const zone = id.endsWith("-zoning") ? id.slice(0, -7) : null;
  if (zone && zone in state.land.zoning) state.land.zoning[zone] = Boolean(enabled);
  if (id === "building-safety-code") {
    state.land.buildingRules.maxHeight = enabled ? 60 : 200;
    state.land.buildingRules.maxCoverage = enabled ? 0.7 : 1;
    state.land.buildingRules.maxFloorAreaRatio = enabled ? 3 : 10;
  }
  return true;
}

export function researchTechnology(state, id) {
  const technology = technologyDefinitions.find((item) => item.id === id);
  if (!technology || state.technologies.includes(id)) return false;
  const prerequisites = technology.prerequisites || [];
  if (!prerequisites.every((item) => state.technologies.includes(item))) return false;
  const cost = Number(technology.researchCostCents || 5000000);
  const available = state.finance.treasuryCents - state.finance.committedCents;
  const annualRemaining = state.finance.annualBudgetCents - state.finance.spentThisYearCents - state.finance.committedCents;
  const remaining = (state.finance.appropriations.administration || 0) - (state.finance.spentByDepartment.administration || 0);
  if (cost > available || cost > annualRemaining || cost > remaining) return false;
  state.finance.treasuryCents -= cost;
  state.finance.spentThisYearCents += cost;
  state.finance.spentByDepartment.administration = (state.finance.spentByDepartment.administration || 0) + cost;
  state.finance.accounts.push({ date: state.lastDate, type: "research", department: "administration", amountCents: -cost });
  state.technologies.push(id);
  state.history.push({ date: state.lastDate, type: "technology-researched", technologyId: id });
  return true;
}

export function addCityFacility(state, object, definition) {
  const zone = definition.landUse || object.type;
  const units = Math.max(0, Math.floor(definition.residentialUnits || (object.type === "residential" ? 1 : 0)));
  const cost = definition.constructionCostCents;
  const durationDays = Math.max(1, Math.min(180, Math.round(definition.constructionDays || Math.ceil(cost / 3000000))));
  const parcel = {
    id: object.id, x: object.x, z: object.z,
    width: definition.size[0], depth: definition.size[2], zone,
    owner: object.type === "residential" ? "private" : object.type === "commercial" || object.type === "industrial" ? "corporate" : "municipality",
    assessedValueCents: cost, objectType: object.type, status: "under-construction",
    electricitySupply: Number(definition.electricitySupply || 0),
    waterSupply: Number(definition.waterSupply || 0),
    sewageCapacity: Number(definition.sewageCapacity || 0),
    wasteCapacity: Number(definition.wasteCapacity || 0),
    serviceCapacity: Number(definition.capacity || 0),
    residentialUnits: units,
    employment: Number(definition.employment || 0)
  };
  state.land.parcels.push(parcel);
  state.construction.push({
    objectId: object.id, durationDays, daysRemaining: durationDays, progress: 0,
    requiredWorkers: Math.max(1, Math.round(definition.constructionWorkers || Math.ceil(cost / 12000000))),
    requiredMaterialsTonnes: Math.max(1, Number(definition.constructionMaterialsTonnes || (definition.size[0] * definition.size[2] * 0.18 + definition.size[1] * 0.6))),
    materialsUsedTonnes: 0
  });
  state.history.push({ date: state.lastDate, type: "construction-started", objectId: object.id, durationDays, costCents: cost });
}

function rebuildTransitNetwork(state) {
  const stations = state.land.parcels.filter((item) => item.objectType === "transit" && item.status === "completed");
  const routes = [];
  for (let i = 1; i < stations.length; i++) {
    const current = stations[i];
    const previous = stations.slice(0, i).sort((a, b) => Math.hypot(a.x - current.x, a.z - current.z) - Math.hypot(b.x - current.x, b.z - current.z))[0];
    const distance = Math.hypot(previous.x - current.x, previous.z - current.z);
    routes.push({ id: "route-" + current.id, from: previous.id, to: current.id, distanceKm: distance / 1000, capacity: 3000, frequencyMinutes: Math.max(5, Math.round(distance / 3)) });
  }
  state.transport.transitRoutes = routes;
  state.transport.transitCapacity = routes.reduce((sum, route) => sum + route.capacity, 0);
}

export function activateCityFacility(state, objectId) {
  const parcel = state.land.parcels.find((item) => item.id === objectId);
  if (!parcel || parcel.status === "completed") return false;
  parcel.status = "completed";
  state.construction = state.construction.filter((item) => item.objectId !== objectId);
  const type = parcel.objectType;
  state.housing.units += parcel.residentialUnits || 0;
  if (type === "residential") {
    state.housing.occupied += 1;
    state.housing.vacant = Math.max(0, state.housing.units - state.housing.occupied);
  }
  state.transport.roadCapacity += type === "road" ? 1200 : 0;
  if (type === "transit") rebuildTransitNetwork(state);
  state.services.parkArea += type === "park" ? parcel.width * parcel.depth : 0;
  if (type === "school") state.services.schoolSeats += parcel.serviceCapacity;
  if (type === "hospital") state.services.hospitalBeds += parcel.serviceCapacity;
  if (type === "clinic") state.services.clinicCapacity += parcel.serviceCapacity;
  if (type === "police") state.services.policeCapacity += parcel.serviceCapacity;
  if (type === "fire-station") state.services.fireCapacity += parcel.serviceCapacity;
  state.utilities.electricityCapacity += parcel.electricitySupply;
  state.utilities.waterCapacity += parcel.waterSupply;
  state.utilities.sewageCapacity += parcel.sewageCapacity;
  state.utilities.wasteCapacity += parcel.wasteCapacity;
  state.history.push({ date: state.lastDate, type: "construction-completed", objectId });
  return true;
}

export function removeCityFacility(state, objectId, society) {
  const parcel = state.land.parcels.find((item) => item.id === objectId);
  if (!parcel) return;
  state.land.parcels = state.land.parcels.filter((item) => item.id !== objectId);
  state.construction = state.construction.filter((item) => item.objectId !== objectId);
  if (parcel.status === "completed" && parcel.objectType === "residential") {
    state.housing.units = Math.max(0, state.housing.units - (parcel.residentialUnits || 1));
    const household = society?.households?.find((item) => item.homeObjectId === objectId);
    if (household) {
      state.housing.occupied = Math.max(0, state.housing.occupied - 1);
      const displaced = household.members.map((id) => society.people.find((person) => person.id === id)).filter((person) => person?.alive).length;
      state.housing.homeless += displaced;
    }
    state.housing.vacant = Math.max(0, state.housing.units - state.housing.occupied);
  }
  if (parcel.status === "completed" && parcel.objectType === "road") state.transport.roadCapacity = Math.max(0, state.transport.roadCapacity - 1200);
  if (parcel.status === "completed" && parcel.objectType === "park") state.services.parkArea = Math.max(0, state.services.parkArea - parcel.width * parcel.depth);
  if (parcel.status === "completed" && parcel.objectType === "transit") rebuildTransitNetwork(state);
  if (parcel.status === "completed") state.utilities.electricityCapacity = Math.max(0, state.utilities.electricityCapacity - (parcel.electricitySupply || 0));
  if (parcel.status === "completed") state.utilities.waterCapacity = Math.max(0, state.utilities.waterCapacity - (parcel.waterSupply || 0));
  if (parcel.status === "completed") state.utilities.sewageCapacity = Math.max(0, state.utilities.sewageCapacity - (parcel.sewageCapacity || 0));
  if (parcel.status === "completed") state.utilities.wasteCapacity = Math.max(0, state.utilities.wasteCapacity - (parcel.wasteCapacity || 0));
  if (parcel.status === "completed" && parcel.objectType === "school") state.services.schoolSeats = Math.max(0, state.services.schoolSeats - parcel.serviceCapacity);
  if (parcel.status === "completed" && parcel.objectType === "hospital") state.services.hospitalBeds = Math.max(0, state.services.hospitalBeds - parcel.serviceCapacity);
  if (parcel.status === "completed" && parcel.objectType === "clinic") state.services.clinicCapacity = Math.max(0, state.services.clinicCapacity - parcel.serviceCapacity);
  if (parcel.status === "completed" && parcel.objectType === "police") state.services.policeCapacity = Math.max(0, state.services.policeCapacity - parcel.serviceCapacity);
  if (parcel.status === "completed" && parcel.objectType === "fire-station") state.services.fireCapacity = Math.max(0, state.services.fireCapacity - parcel.serviceCapacity);
}

function weatherStep(state, date, random) {
  const season = Math.sin((new Date(date).getUTCMonth() / 12) * Math.PI * 2 - Math.PI / 2);
  state.environment.temperatureC = 13 + season * 10 + (random() - 0.5) * 7;
  state.environment.humidity = clamp(0.48 + (random() - 0.5) * 0.4, 0.15, 0.98);
  state.environment.precipitationMm = random() < 0.025 ? 25 + random() * 80 : random() < 0.28 ? random() * 28 : 0;
  state.environment.windKph = 3 + random() * 38;
  state.environment.droughtIndex = clamp(state.environment.droughtIndex + (state.environment.precipitationMm < 1 ? 0.002 : -0.012), 0, 1);
  state.environment.floodRisk = clamp(0.015 + state.environment.precipitationMm / 180 + (1 - state.environment.soilQuality) * 0.06, 0, 0.75);
  state.environment.soilMoisture = clamp(state.environment.soilMoisture + state.environment.precipitationMm / 1000 - 0.003, 0.05, 1);
  state.environment.groundwater = clamp(state.environment.groundwater + state.environment.precipitationMm / 5000 - 0.0004, 0.05, 1);
  state.environment.riverFlow = clamp(state.environment.riverFlow + state.environment.precipitationMm / 120 - 0.01, 0.05, 2);
  state.environment.ecosystemHealth = clamp(state.environment.vegetation * 0.65 + state.environment.soilQuality * 0.35 - state.environment.pollution * 0.3, 0.05, 1);
  state.environment.landslideRisk = clamp((state.environment.precipitationMm / 100) * (1 - state.environment.soilQuality) * 0.5, 0, 0.8);
  state.environment.waterQuality = clamp(state.environment.waterQuality - state.environment.pollution * 0.0005 + (state.environment.precipitationMm > 5 ? 0.001 : 0), 0.1, 1);
  if (state.environment.precipitationMm > 45 && random() < state.environment.floodRisk) state.alerts.push({ date, type: "flood", severity: "warning", message: "Heavy rainfall has caused local flooding." });
  if (state.environment.temperatureC > 35 && state.environment.droughtIndex > 0.6 && random() < 0.02) state.alerts.push({ date, type: "heat-drought", severity: "warning", message: "Heat and drought conditions are affecting the city." });
  if (state.environment.precipitationMm > 55 && state.environment.landslideRisk > 0.12 && random() < state.environment.landslideRisk) state.alerts.push({ date, type: "landslide", severity: "warning", message: "Heavy rainfall has increased local landslide risk." });
  if (random() < state.environment.seismicRisk / 365) state.alerts.push({ date, type: "earthquake", severity: "warning", message: "A seismic event has been detected. Inspect critical infrastructure." });
}


function runElection(state, society, date, random) {
  const parties = state.government.parties;
  if (!parties.length) return;
  const votes = new Map(parties.map((party) => [party.id, 0]));
  for (const person of society.people) {
    if (!person.alive || person.resident === false || person.age < 18) continue;
    const pref = person.politicalPreferences || { publicServices: 0.5, taxTolerance: 0.5, environmentalPriority: 0.5 };
    const weights = parties.map((party) => {
      const tags = party.platform || [];
      let score = 0.2 + random() * 0.04;
      if (tags.includes("public-services")) score += pref.publicServices * 0.45;
      if (tags.includes("low-tax")) score += (1 - pref.taxTolerance) * 0.4;
      if (tags.includes("environment")) score += pref.environmentalPriority * 0.45;
      if (tags.includes("balanced-budget")) score += 0.15;
      return Math.max(0.01, score);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let draw = random() * total;
    let chosen = parties[0];
    for (let i = 0; i < parties.length; i++) {
      draw -= weights[i];
      if (draw <= 0) { chosen = parties[i]; break; }
    }
    votes.set(chosen.id, votes.get(chosen.id) + 1);
  }
  const ranked = [...parties].sort((a, b) => votes.get(b.id) - votes.get(a.id));
  const winner = ranked[0];
  state.government.mayor = { name: "Elected Mayor", partyId: winner.id };
  const totalVotes = [...votes.values()].reduce((a, b) => a + b, 0) || 1;
  if (state.government.elections.system === "plurality") {
    state.government.council = Array.from({ length: state.government.elections.seats }, (_, i) => ({
      seat: i + 1, member: "Council Member " + (i + 1), partyId: winner.id
    }));
    state.government.elections.lastDate = date;
    state.history.push({ date, type: "election", system: "plurality", votes: Object.fromEntries(votes), mayorPartyId: winner.id });
    return;
  }
  const allocations = ranked.map((party) => {
    const exact = votes.get(party.id) / totalVotes * state.government.elections.seats;
    return { party, seats: Math.floor(exact), remainder: exact % 1 };
  });
  let allocated = allocations.reduce((sum, item) => sum + item.seats, 0);
  allocations.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; allocated < state.government.elections.seats; i++, allocated++) allocations[i % allocations.length].seats++;
  const council = [];
  for (const item of allocations) for (let i = 0; i < item.seats; i++) council.push({ seat: council.length + 1, member: "Council Member " + (council.length + 1), partyId: item.party.id });
  state.government.council = council;
  state.government.elections.lastDate = date;
  state.history.push({ date, type: "election", votes: Object.fromEntries(votes), council: council.map((member) => ({ ...member })), mayorPartyId: winner.id });
}


export function scheduleCityEvent(state, event) {
  const catalogEvent = eventDefinitions.find((item) => item.id === event?.category || item.category === event?.category);
  const allowed = ["festival", "public-holiday", "public-hearing", "emergency-drill"];
  if (!event || (!allowed.includes(event.category) && !catalogEvent) || typeof event.title !== "string" || !event.title.trim()) return false;
  const durationDays = Math.max(1, Math.min(30, Math.round(event.durationDays || catalogEvent?.durationDays || 1)));
  const item = {
    id: "event-" + state.nextId++,
    type: "civic-event",
    category: event.category,
    title: event.title.trim(),
    startsAt: event.startsAt || state.lastDate,
    daysRemaining: durationDays,
    durationDays,
    effects: catalogEvent?.effects || (event.category === "festival" ? ["visitor-activity", "local-commerce", "social-trust"]
      : event.category === "public-holiday" ? ["work-hours", "visitor-activity"]
      : event.category === "public-hearing" ? ["civic-participation"]
      : ["emergency-preparedness"])
  };
  state.events.push(item);
  state.history.push({ date: state.lastDate, type: "event-scheduled", eventId: item.id, category: item.category });
  return item.id;
}

export function stepCitySystems(state, society, objects, date, random) {
  const previous = new Date(state.lastDate);
  const current = new Date(date);
  const days = Math.max(1, Math.round((current - previous) / DAY));
  const completedAll = [];
  for (let n = 0; n < Math.min(days, 366); n++) {
    const d = new Date(previous.getTime() + (n + 1) * DAY).toISOString();
    weatherStep(state, d, random);
    const completedFacilities = [];
    const activeConstruction = state.construction;
    const availableWorkers = Math.max(1, Math.floor((state.world.regions[0]?.population || 85000) * 0.00008) + Math.floor(society.statistics.unemployed * 0.15));
    const totalWorkersNeeded = activeConstruction.reduce((sum, item) => sum + item.requiredWorkers, 0);
    const workerFactor = totalWorkersNeeded > 0 ? Math.min(1, availableWorkers / totalWorkersNeeded) : 1;
    for (const project of activeConstruction) {
      const materialPerDay = project.requiredMaterialsTonnes / project.durationDays;
      if (state.resources.constructionMaterialsTonnes < materialPerDay) continue;
      state.resources.constructionMaterialsTonnes -= materialPerDay;
      project.materialsUsedTonnes += materialPerDay;
      project.daysRemaining = Math.max(0, project.daysRemaining - workerFactor);
      project.progress = clamp(1 - project.daysRemaining / project.durationDays, 0, 1);
      if (project.daysRemaining <= 0) completedFacilities.push(project.objectId);
    }
    state.construction = state.construction.filter((project) => project.daysRemaining > 0);
    for (const objectId of completedFacilities) { activateCityFacility(state, objectId); completedAll.push(objectId); }
    const population = society.people.filter((p) => p.alive && p.resident !== false).length;
    const businesses = society.businesses.filter((b) => b.operating);
    const employed = society.statistics.employed;
    const buildings = objects.length;
    const consumerDemand = Math.round(population * 2200 * (0.7 + state.society.wellbeing * 0.6));
    const businessSupply = businesses.reduce((sum, business) => sum + (business.inventory?.finishedGoods || 0), 0);
    state.markets.dailyConsumerDemandCents = consumerDemand;
    state.markets.dailySalesCents = businesses.reduce((sum, business) => sum + (business.revenueCents || 0), 0);
    state.markets.demandIndex = clamp(consumerDemand / Math.max(1, businessSupply * 1000), 0.55, 1.8);
    state.markets.priceIndex = clamp(1 + (state.markets.demandIndex - 1) * 0.22, 0.75, 1.6);
    state.markets.resourceAvailability = clamp(0.7 + state.world.regions[0].economicIndex * 0.2 - state.environment.droughtIndex * 0.1, 0.3, 1.2);
    state.banking.depositsCents = society.households.reduce((sum, household) => sum + Math.max(0, household.savingsCents || 0), 0);
    state.banking.loansCents = society.businesses.reduce((sum, business) => sum + (business.loanBalanceCents || 0), 0) + society.households.reduce((sum, household) => sum + (household.mortgageBalanceCents || 0), 0);
    state.banking.creditAvailableCents = Math.max(0, state.banking.depositsCents * 0.65 - state.banking.loansCents);
    state.resources.electricityKwh = Math.max(0, state.utilities.electricityCapacity - state.utilities.electricityDemand);
    state.resources.waterM3 = Math.max(0, state.utilities.waterCapacity - state.utilities.waterDemand);
    state.resources.foodTonnes = Math.max(0, population * 0.0008);
    state.resources.constructionMaterialsTonnes = Math.min(500, state.resources.constructionMaterialsTonnes + 0.8);
    state.resources.catalog = (state.resources.catalog || []).map((resource) => ({
      ...resource,
      quantity: resource.id === "electricity" ? state.resources.electricityKwh
        : resource.id === "fresh-water" ? state.resources.waterM3
        : resource.id === "construction-materials" ? state.resources.constructionMaterialsTonnes
        : resource.id === "food" ? state.resources.foodTonnes : resource.quantity
    }));
    const households = society.households;
    state.housing.vacant = Math.max(0, state.housing.units - state.housing.occupied);
    const housingDemandRatio = population / Math.max(1, state.housing.units * 2.2);
    state.housing.averageMonthlyRentCents = Math.round(clamp(95000 * (0.8 + housingDemandRatio * 0.2), 45000, 240000));
    for (const parcel of state.land.parcels) parcel.marketValueCents = Math.round(parcel.assessedValueCents * (state.markets?.priceIndex || 1));
    for (const household of households) {
      const members = household.members.map((id) => society.people.find((person) => person.id === id)).filter((person) => person?.alive);
      if (!household.homeObjectId && state.housing.vacant > 0) {
        const availableHome = state.land.parcels.find((parcel) => parcel.objectType === "residential" && parcel.status === "completed" && !households.some((other) => other.homeObjectId === parcel.id));
        if (availableHome) {
          household.homeObjectId = availableHome.id;
          state.housing.occupied++;
          state.housing.vacant = Math.max(0, state.housing.units - state.housing.occupied);
          state.housing.homeless = Math.max(0, state.housing.homeless - members.length);
          state.housing.transactions++;
        }
      }
      const mortgageRate = state.housing.mortgageRate / 12;
      const mortgageFactor = Math.pow(1 + mortgageRate, 360);
      const housingPayment = household.tenure === "owner" && household.mortgageBalanceCents > 0
        ? Math.round(household.mortgageBalanceCents * mortgageRate * mortgageFactor / (mortgageFactor - 1))
        : state.housing.averageMonthlyRentCents;
      if (household.homeObjectId && household.savingsCents === 0 && household.incomeCents < housingPayment) {
        household.homeObjectId = null;
        state.housing.occupied = Math.max(0, state.housing.occupied - 1);
        state.housing.homeless += members.length;
        if (household.tenure === "owner") {
          household.mortgageBalanceCents = 0;
          household.tenure = "renter";
          state.housing.foreclosures++;
        }
      }
      for (const person of members) {
        const healthChange = (state.society.healthIndex - 0.7) * 0.0005 - (person.age > 70 ? 0.00008 : 0);
        person.health = clamp((person.health ?? 0.8) + healthChange, 0.05, 1);
        if (person.age >= 6 && person.age < 18 && state.services.educationCoverage > 0.3) person.education = "school";
        if (person.age >= 18 && person.education === "school") person.education = "secondary";
      }
    }
    const roadParcels = state.land.parcels.filter((parcel) => parcel.objectType === "road" && parcel.status === "completed");
    let connectedRoads = 0;
    for (const road of roadParcels) {
      const links = roadParcels.filter((other) => other.id !== road.id && Math.hypot(road.x - other.x, road.z - other.z) <= 14).length;
      if (links > 0 || roadParcels.length === 1) connectedRoads++;
    }
    state.transport.networkConnectivity = roadParcels.length ? connectedRoads / roadParcels.length : 0;
    const effectiveRoadCapacity = connectedRoads * 1200 + (roadParcels.length - connectedRoads) * 240;
    const festivalActive = state.events.some((event) => event.type === "civic-event" && event.category === "festival" && event.daysRemaining > 0);
    const holidayActive = state.events.some((event) => event.type === "civic-event" && event.category === "public-holiday" && event.daysRemaining > 0);
    state.transport.dailyTrips = Math.round((population * 2.6 + businesses.length * 8) * (festivalActive ? 1.35 : 1) * (holidayActive ? 1.15 : 1));
    state.transport.congestion = clamp(state.transport.dailyTrips / Math.max(1, effectiveRoadCapacity + state.transport.transitCapacity), 0, 1);
    state.transport.averageTravelTimeMinutes = 12 + state.transport.congestion * 65;
    state.transport.freightDemand = businesses.length * 12;
    state.utilities.electricityDemand = population * 1.8 + businesses.length * 45;
    state.utilities.waterDemand = population * 0.16 + businesses.length * 3;
    state.utilities.sewageDemand = state.utilities.waterDemand * 0.82;
    state.utilities.wasteGenerated = population * 0.0014 + businesses.length * 0.08;
    state.utilities.outages = (state.utilities.electricityCapacity && state.utilities.electricityDemand > state.utilities.electricityCapacity) ? 1 : 0;
    const utilityDeficit = (state.utilities.electricityDemand > state.utilities.electricityCapacity ? 0.18 : 0) + (state.utilities.waterDemand > state.utilities.waterCapacity ? 0.15 : 0) + (state.utilities.sewageDemand > state.utilities.sewageCapacity ? 0.06 : 0) + (state.utilities.wasteGenerated > state.utilities.wasteCapacity ? 0.05 : 0);
    state.environment.vegetation = clamp(0.4 + state.services.parkArea * 0.0003 - state.environment.pollution * 0.01, 0.05, 1);
    state.environment.pollution = clamp(0.015 + businesses.length * 0.001 + state.transport.dailyTrips * 0.000002 - state.services.parkArea * 0.000001, 0, 1);
    state.environment.soilQuality = clamp(state.environment.soilQuality - state.environment.pollution * 0.00002 + state.environment.vegetation * 0.000001, 0.1, 1);
    state.environment.airQuality = clamp(1 - state.environment.pollution - state.transport.congestion * 0.12, 0.05, 1);
    state.services.educationCoverage = clamp(state.services.schoolSeats / Math.max(1, population * 0.18), 0, 1);
    state.services.healthCoverage = clamp((state.services.hospitalBeds * 5 + state.services.clinicCapacity) / Math.max(1, population), 0, 1);
    state.services.safetyCoverage = clamp((state.services.policeCapacity + state.services.fireCapacity) / Math.max(1, population), 0, 1);
    state.society.unemploymentRate = society.statistics.unemployed / Math.max(1, society.statistics.unemployed + employed);
    if (festivalActive) state.society.socialTrust = clamp(state.society.socialTrust + 0.0003, 0, 1);
    state.society.wellbeing = clamp(0.55 + state.services.healthCoverage * 0.12 + state.services.educationCoverage * 0.08 + state.environment.airQuality * 0.1 - state.transport.congestion * 0.12 - utilityDeficit, 0.05, 0.98);
    state.society.healthIndex = clamp(0.65 + state.services.healthCoverage * 0.2 + state.environment.airQuality * 0.1 - utilityDeficit, 0.1, 1);
    state.society.crimeIndex = clamp(0.05 + state.society.unemploymentRate * 0.18 - state.services.safetyCoverage * 0.12 + (1 - state.society.socialTrust) * 0.08, 0.01, 0.8);
    const incidents = Math.round(population * state.society.crimeIndex * 0.00018);
    state.justice.reportedIncidents += incidents;
    state.justice.casesPending += incidents;
    state.justice.responseRate = clamp(state.services.policeCapacity / Math.max(1, incidents * 20), 0, 1);
    const resolved = Math.min(state.justice.casesPending, state.justice.courtCapacityPerDay);
    state.justice.casesPending -= resolved;
    state.justice.casesResolved += resolved;
    state.justice.convictions += Math.round(resolved * 0.42);
    state.welfare.recipients = society.statistics.unemployed + state.housing.homeless;
    state.welfare.dailyCostCents = state.welfare.recipients * state.welfare.dailyBenefitCents;
    state.society.educationLevel = clamp(0.45 + state.services.educationCoverage * 0.3, 0.1, 1);
    state.society.inequality = clamp(0.22 + state.society.unemploymentRate * 0.25, 0.05, 0.9);
    state.world.migrationPressure = clamp((state.society.wellbeing - 0.5) * 0.5 + (0.5 - state.world.regions[0].economicIndex) * 0.2, -0.5, 0.5);
    const tradeDemand = businesses.reduce((sum, business) => sum + Math.max(0, business.revenueCents || 0), 0);
    state.world.exportsCents += Math.round(tradeDemand * 0.08);
    state.world.importsCents += Math.round((state.utilities.electricityDemand + state.utilities.waterDemand) * 35 + Math.max(0, consumerDemand - state.markets.dailySalesCents) * 0.2);
    state.markets.exportsCents = state.world.exportsCents;
    state.markets.importsCents = state.world.importsCents;
    for (const region of state.world.regions) {
      region.population = Math.round(region.population * (1 + 0.0012 / 365.2425));
      const distanceFactor = 1 / (1 + region.distanceKm / 250);
      region.economicIndex = clamp(region.economicIndex + (state.society.wellbeing - 0.5) * distanceFactor * 0.00001, 0.5, 2);
      region.fidelity = 1 / (1 + region.distanceKm / 180);
    }
    state.society.migrationBalance = Math.round(state.world.migrationPressure * Math.min(2, population * 0.002));
    const tax = society.people.reduce((sum, person) => sum + (person.alive ? Math.round(person.incomeCents / 30.4369 * state.finance.taxRates.income) : 0), 0);
    const businessTax = businesses.reduce((sum, business) => sum + Math.max(0, Math.round(business.profitCents * state.finance.taxRates.business)), 0);
    const salesTax = businesses.reduce((sum, business) => sum + Math.max(0, Math.round((business.revenueCents || 0) * state.finance.taxRates.sales)), 0);
    const propertyTax = state.land.parcels.reduce((sum, parcel) => sum + (parcel.owner === "municipality" ? 0 : Math.round(parcel.assessedValueCents * state.finance.taxRates.property / 365.2425)), 0);
    const revenue = tax + businessTax + salesTax + propertyTax;
    const privateReturns = society.businesses.reduce((sum, business) => sum + Math.max(0, business.profitCents || 0), 0);
    const reinvestment = Math.round(privateReturns * 0.08);
    if (reinvestment > 0) {
      state.privateCapitalCents = Math.min(100000000000, state.privateCapitalCents + reinvestment);
      state.privateAccounts.push({ date: d, type: "reinvestment", amountCents: reinvestment });
    }
    const upkeep = Math.round(buildings * 90 + state.transport.roadCapacity * 0.08 + population * 4);
    if (revenue > 0) {
      state.finance.treasuryCents += revenue;
      state.finance.revenueThisYearCents += revenue;
    }
    const payrollDepartments = {
      school: "education", hospital: "health", clinic: "health",
      police: "safety", "fire-station": "safety",
      "power-plant": "utilities", "solar-farm": "utilities", waterworks: "utilities",
      "sewage-plant": "sanitation", "waste-facility": "sanitation",
      road: "roads", transit: "roads"
    };
    const publicPayroll = new Map();
    for (const employer of society.publicEmployers || []) {
      if (!employer.operating) continue;
      const department = payrollDepartments[employer.sector] || "administration";
      const wages = employer.employees.reduce((sum, id) => {
        const person = society.people.find((item) => item.id === id && item.alive && item.resident !== false);
        return sum + (person ? Math.round(person.incomeCents / 30.4369) : 0);
      }, 0);
      publicPayroll.set(department, (publicPayroll.get(department) || 0) + wages);
    }
    for (const [department, due] of publicPayroll) {
      const departmentRemaining = (state.finance.appropriations[department] || 0) - (state.finance.spentByDepartment?.[department] || 0);
      const annualPayrollRemaining = state.finance.annualBudgetCents - state.finance.spentThisYearCents - state.finance.committedCents;
      const paid = Math.min(due, departmentRemaining, annualPayrollRemaining, state.finance.treasuryCents - state.finance.committedCents);
      if (paid > 0) {
        state.finance.treasuryCents -= paid;
        state.finance.spentThisYearCents += paid;
        state.finance.spentByDepartment[department] = (state.finance.spentByDepartment[department] || 0) + paid;
        state.finance.accounts.push({ date: d, type: "public-payroll", department, amountCents: -paid });
      }
      if (paid < due) state.alerts.push({ date: d, type: "payroll-shortfall", severity: "warning", message: "Municipal payroll is constrained by the approved budget." });
    }
    const adminRemaining = (state.finance.appropriations.administration || 0) - (state.finance.spentByDepartment?.administration || 0);
    const annualRemaining = state.finance.annualBudgetCents - state.finance.spentThisYearCents - state.finance.committedCents;
    if (upkeep <= state.finance.treasuryCents - state.finance.committedCents && upkeep <= adminRemaining && upkeep <= annualRemaining) {
      state.finance.treasuryCents -= upkeep;
      state.finance.spentThisYearCents += upkeep;
      state.finance.spentByDepartment ??= {};
      state.finance.spentByDepartment.administration = (state.finance.spentByDepartment.administration || 0) + upkeep;
      state.finance.accounts.push({ date: d, type: "operations", amountCents: -upkeep });
      const welfareRemaining = (state.finance.appropriations.housing || 0) - (state.finance.spentByDepartment.housing || 0);
      const annualWelfareRemaining = state.finance.annualBudgetCents - state.finance.spentThisYearCents - state.finance.committedCents;
      const welfarePayment = Math.min(state.welfare.dailyCostCents, welfareRemaining, state.finance.treasuryCents - state.finance.committedCents, annualWelfareRemaining);
      if (welfarePayment > 0) {
        state.finance.treasuryCents -= welfarePayment;
        state.finance.spentThisYearCents += welfarePayment;
        state.finance.spentByDepartment.housing = (state.finance.spentByDepartment.housing || 0) + welfarePayment;
        state.welfare.cumulativePaidCents += welfarePayment;
        state.finance.accounts.push({ date: d, type: "welfare", department: "housing", amountCents: -welfarePayment });
      }
    } else {
      state.alerts.push({ date: d, type: "service-cut", severity: "warning", message: "Available municipal funds are insufficient for full daily maintenance." });
    }
    for (const courtCase of state.judiciary.cases) {
      if (courtCase.status !== "pending") continue;
      courtCase.daysRemaining--;
      if (courtCase.daysRemaining <= 0) {
        const ordinance = state.government.ordinances.find((item) => item.id === courtCase.ordinanceId);
        const authorityByCategory = { "land-use": "landUse", roads: "localRoads", water: "water", sanitation: "waste", health: "publicHealth", education: "schools", policing: "police" };
        const authority = authorityByCategory[ordinance?.category || "general"];
        const upheld = Boolean(ordinance?.active && (!authority || state.government.authority[authority]));
        courtCase.status = upheld ? "upheld" : "struck-down";
        courtCase.decisionAt = d;
        if (!upheld && ordinance) ordinance.active = false;
        state.judiciary.casesResolved++;
        state.history.push({ date: d, type: "judicial-decision", caseId: courtCase.id, result: courtCase.status });
      }
    }
    for (const referendum of state.government.referenda) {
      if (referendum.daysRemaining > 0) referendum.daysRemaining--;
      if (referendum.daysRemaining === 0 && referendum.result === undefined) {
        for (const person of society.people) {
          if (!person.alive || person.resident === false || person.age < 18) continue;
          const preference = person.politicalPreferences?.publicServices ?? 0.5;
          if (random() < clamp(0.35 + preference * 0.3, 0.1, 0.9)) referendum.votesFor++;
          else referendum.votesAgainst++;
        }
        referendum.result = referendum.votesFor > referendum.votesAgainst ? "approved" : "rejected";
        state.history.push({ date: d, type: "referendum-result", referendumId: referendum.id, result: referendum.result });
      }
    }
    for (const event of state.events) {
      if (event.type === "civic-event" && event.daysRemaining > 0) event.daysRemaining--;
      if (event.type === "public-project" && event.daysRemaining > 0) {
        event.daysRemaining--;
        event.progress = clamp(1 - event.daysRemaining / Math.max(1, event.durationDays || 30), 0, 1);
        if (event.daysRemaining === 0) {
          state.finance.committedCents = Math.max(0, state.finance.committedCents - event.amountCents);
          state.finance.treasuryCents = Math.max(0, state.finance.treasuryCents - event.amountCents);
          state.finance.spentThisYearCents += event.amountCents;
          state.finance.spentByDepartment ??= {};
          state.finance.spentByDepartment[event.department] = (state.finance.spentByDepartment[event.department] || 0) + event.amountCents;
          state.finance.accounts.push({ date: d, type: "project-completion", department: event.department, amountCents: -event.amountCents });
        }
      }
    }
    state.events = state.events.filter((event) => event.daysRemaining > 0);
    const year = new Date(d).getUTCFullYear();
    if (year !== previous.getUTCFullYear() && n === 0 || (n > 0 && new Date(d).getUTCMonth() === 0 && new Date(d).getUTCDate() === 1)) {
      state.finance.budgetProposalCents = Math.max(10000000, Math.round(state.finance.revenueThisYearCents * 1.05));
      state.finance.spentThisYearCents = 0;
      state.finance.spentByDepartment = {};
      state.finance.revenueThisYearCents = 0;
      const budgetVote = voteOnBudget(state);
      state.finance.accounts.push({ date: d, type: "annual-close", amountCents: 0, budgetApproved: budgetVote.passed });
      if (year - new Date(state.government.elections.lastDate).getUTCFullYear() >= state.government.elections.intervalYears) {
        runElection(state, society, d, random);
      }
    }
    if (state.history.length > 1000) state.history.splice(0, state.history.length - 1000);
    if (state.alerts.length > 100) state.alerts.splice(0, state.alerts.length - 100);
    if (state.finance.accounts.length > 2000) state.finance.accounts.splice(0, state.finance.accounts.length - 2000);
  }
  state.lastDate = current.toISOString();
  return completedAll;
}

export function getSystemsSummary(state) {
  return {
    treasuryCents: state.finance.treasuryCents,
    budgetCents: state.finance.annualBudgetCents,
    congestion: state.transport.congestion,
    airQuality: state.environment.airQuality,
    wellbeing: state.society.wellbeing,
    unemployment: state.society.unemploymentRate,
    housingVacancy: state.housing.vacant,
    powerOutage: state.utilities.outages > 0,
    activeAlerts: state.alerts.length,
    councilSeats: state.government.council.length,
    parties: state.government.parties.length,
    worldRegions: state.world.regions.length
  };
}
