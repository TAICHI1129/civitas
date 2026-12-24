const DAY_MS = 86400000;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createAdvancedState() {
  return {
    version: 1,
    nextRelationshipId: 1,
    relationships: [],
    health: { activeCases: 0, cumulativeCases: 0, recoveries: 0, hospitalAdmissions: 0, vaccinationCoverage: 0.72 },
    education: { enrolled: 0, graduates: 0, dropouts: 0, averageAttainment: 0.42 },
    households: { totalConsumptionCents: 0, foodInsecurity: 0, debtCents: 0 },
    mobility: { tripsToday: 0, walkingTrips: 0, transitTrips: 0, privateVehicleTrips: 0, freightTrips: 0, averageCommuteKm: 0 },
    environment: { heatIslandC: 0, noiseIndex: 0, airPollutionIndex: 0, greenSpacePerResident: 0 },
    civic: { expectedTurnout: 0, participationIndex: 0, socialCohesion: 0.55 },
    networks: { roadComponents: 0, largestRoadComponentShare: 0, transitStopsConnected: 0, utilityReliability: 1 },
    assets: { tracked: 0, averageCondition: 1, maintenanceBacklog: 0, annualMaintenanceEstimateCents: 0 },
    emergency: { policeResponseMinutes: 12, fireResponseMinutes: 10, unmetDemand: 0 },
    history: []
  };
}

export function validateAdvancedState(state) {
  if (!state || typeof state !== "object") throw new Error("Invalid advanced simulation state");
  const defaults = createAdvancedState();
  for (const [key, value] of Object.entries(defaults)) {
    if (state[key] === undefined) state[key] = value;
  }
  if (!Array.isArray(state.relationships) || !Array.isArray(state.history)) throw new Error("Invalid advanced simulation records");
  state.health = { ...defaults.health, ...(state.health || {}) };
  state.education = { ...defaults.education, ...(state.education || {}) };
  state.households = { ...defaults.households, ...(state.households || {}) };
  state.mobility = { ...defaults.mobility, ...(state.mobility || {}) };
  state.environment = { ...defaults.environment, ...(state.environment || {}) };
  state.civic = { ...defaults.civic, ...(state.civic || {}) };
  state.networks = { ...defaults.networks, ...(state.networks || {}) };
  state.assets = { ...defaults.assets, ...(state.assets || {}) };
  state.emergency = { ...defaults.emergency, ...(state.emergency || {}) };
  state.nextRelationshipId = Number.isInteger(state.nextRelationshipId) ? state.nextRelationshipId : 1;
  return state;
}

function remember(person, type, date, detail = "") {
  person.memories ??= [];
  person.memories.push({ type, date, detail });
  if (person.memories.length > 30) person.memories.splice(0, person.memories.length - 30);
}

function addRelationship(state, a, b, type, strength, date) {
  if (a.id === b.id) return;
  const left = Math.min(a.id, b.id), right = Math.max(a.id, b.id);
  let relation = state.relationships.find((item) => item.a === left && item.b === right);
  if (relation) {
    relation.strength = clamp(relation.strength + 0.015, 0, 1);
    relation.lastInteraction = date;
    return;
  }
  if (state.relationships.length >= 20000) {
    state.relationships.sort((x, y) => x.strength - y.strength);
    state.relationships.splice(0, Math.max(1, state.relationships.length - 18000));
  }
  state.relationships.push({
    id: state.nextRelationshipId++, a: left, b: right, type,
    strength: clamp(strength, 0, 1), trust: 0.5, formedAt: date, lastInteraction: date
  });
}

function updateSocialNetwork(state, society, facilities, date, random) {
  const people = society.people.filter((p) => p.alive && p.resident !== false);
  const byId = new Map(people.map((p) => [p.id, p]));
  const householdGroups = new Map();
  for (const person of people) {
    if (!householdGroups.has(person.householdId)) householdGroups.set(person.householdId, []);
    householdGroups.get(person.householdId).push(person);
  }
  for (const group of householdGroups.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) addRelationship(state, group[i], group[j], "family", 0.85, date);
    }
  }
  const coworkers = new Map();
  for (const person of people) {
    if (person.employerId == null) continue;
    if (!coworkers.has(person.employerId)) coworkers.set(person.employerId, []);
    coworkers.get(person.employerId).push(person);
  }
  const facilityById = new Map(facilities.map((facility) => [facility.id, facility]));
  const householdEntries = society.households.map((household) => ({
    household,
    members: household.members.map((id) => byId.get(id)).filter(Boolean),
    home: facilityById.get(household.homeObjectId)
  })).filter((entry) => entry.home && entry.members.length);
  for (let i = 0; i < householdEntries.length; i++) {
    for (let j = i + 1; j < householdEntries.length; j++) {
      const a = householdEntries[i], b = householdEntries[j];
      if (Math.hypot(a.home.x - b.home.x, a.home.z - b.home.z) > 250 || random() > 0.08) continue;
      const left = a.members[Math.floor(random() * a.members.length)];
      const right = b.members[Math.floor(random() * b.members.length)];
      if (left && right) addRelationship(state, left, right, "neighbor", 0.18, date);
    }
  }
  for (const group of coworkers.values()) {
    if (group.length < 2) continue;
    for (const person of group) {
      const other = group[Math.floor(random() * group.length)];
      if (other && other.id !== person.id && random() < 0.18) addRelationship(state, person, other, "colleague", 0.25, date);
    }
  }
  for (const relation of state.relationships) {
    const a = byId.get(relation.a), b = byId.get(relation.b);
    if (!a || !b) { relation.strength *= 0.998; continue; }
    if (relation.type === "family" || relation.type === "colleague") {
      const shared = a.employerId != null && a.employerId === b.employerId;
      relation.trust = clamp(relation.trust + (shared ? 0.001 : -0.0001), 0, 1);
      relation.strength = clamp(relation.strength + (shared ? 0.0008 : -0.0001), 0, 1);
    }
  }
  state.relationships = state.relationships.filter((r) => r.strength > 0.025 && (byId.has(r.a) || byId.has(r.b)));
  const degree = new Map();
  for (const relation of state.relationships) {
    degree.set(relation.a, (degree.get(relation.a) || 0) + 1);
    degree.set(relation.b, (degree.get(relation.b) || 0) + 1);
  }
  const isolated = people.length ? people.filter((p) => !degree.has(p.id)).length / people.length : 0;
  state.civic.socialCohesion = clamp(0.25 + state.relationships.length / Math.max(1, people.length * 2) * 0.5 - isolated * 0.25, 0, 1);
}

function updateHealth(state, society, citySystems, date, random) {
  const people = society.people.filter((p) => p.alive && p.resident !== false);
  const population = people.length;
  const cases = people.filter((p) => p.healthCondition?.status === "active");
  const prevalence = population ? cases.length / population : 0;
  const capacity = citySystems.services.hospitalBeds + citySystems.services.clinicCapacity;
  let newCases = 0, recoveries = 0, admissions = 0;
  for (const person of people) {
    person.healthCondition ??= { status: "healthy", daysRemaining: 0, severity: 0 };
    const condition = person.healthCondition;
    if (condition.status === "active") {
      condition.daysRemaining--;
      if (condition.daysRemaining <= 0) {
        condition.status = "recovered";
        remember(person, "recovery", date, "Recovered from illness");
        person.health = clamp((person.health || 0.8) + 0.035, 0.05, 1);
        recoveries++;
      } else if (condition.severity > 0.75 && random() < 0.025) admissions++;
      continue;
    }
    const exposure = 0.000025 + prevalence * 0.018;
    const vulnerability = 1 + Math.max(0, 0.7 - (person.health || 0.8)) * 2 + (person.age > 65 ? 0.8 : 0);
    if (random() < exposure * vulnerability * (1 - state.health.vaccinationCoverage * 0.45)) {
      condition.status = "active";
      remember(person, "illness", date, "Became ill");
      condition.daysRemaining = 5 + Math.floor(random() * 10);
      condition.severity = clamp((1 - (person.health || 0.8)) * 0.7 + random() * 0.5, 0.05, 1);
      newCases++;
      state.health.cumulativeCases++;
      person.health = clamp((person.health || 0.8) - 0.015, 0.05, 1);
    }
  }
  state.health.activeCases = people.filter((p) => p.healthCondition?.status === "active").length;
  state.health.recoveries += recoveries;
  state.health.hospitalAdmissions += Math.min(admissions, Math.max(0, capacity));
  state.health.unservedAdmissions = Math.max(0, admissions - capacity);
  state.health.newCasesToday = newCases;
}

function updateEducation(state, society, date, random) {
  const people = society.people.filter((p) => p.alive && p.resident !== false);
  let enrolled = 0, graduates = 0, dropouts = 0;
  for (const person of people) {
    if (person.age >= 6 && person.age < 18) {
      enrolled++;
      person.educationProgress = clamp((person.educationProgress || 0) + 1 / 4383, 0, 1);
      if (person.educationProgress >= 1 && person.education !== "higher") {
        person.education = "secondary";
        remember(person, "graduation", date, "Completed secondary education");
        graduates++;
      }
      if (random() < 0.000003 && person.educationProgress < 0.8) {
        person.education = "none";
        dropouts++;
      }
    } else if (person.age >= 18 && person.age < 25 && person.education === "secondary" && random() < 0.000025) {
      person.education = "higher";
      remember(person, "graduation", date, "Completed higher education");
      person.educationProgress = 1;
      graduates++;
    }
  }
  state.education.enrolled = enrolled;
  state.education.graduates += graduates;
  state.education.dropouts += dropouts;
  const scores = people.map((p) => p.education === "higher" ? 1 : p.education === "secondary" ? 0.65 : p.education === "school" ? 0.3 : 0);
  state.education.averageAttainment = scores.length ? scores.reduce((a,b)=>a+b,0)/scores.length : 0;
}

function updateHouseholdEconomy(state, society, random) {
  let consumption = 0, foodInsecure = 0, debt = 0;
  for (const household of society.households) {
    const members = household.members.map((id) => society.people.find((p) => p.id === id)).filter((p) => p?.alive && p.resident !== false);
    if (!members.length) continue;
    const income = members.reduce((sum, p) => sum + (p.incomeCents || 0), 0);
    const essential = Math.round(income / 30.4369 * (0.42 + members.length * 0.035));
    const discretionary = Math.round(income / 30.4369 * (0.08 + random() * 0.07));
    const housing = household.tenure === "owner" ? Math.round((household.mortgageBalanceCents || 0) * 0.055 / 12) : 0;
    const spend = essential + discretionary + housing;
    consumption += spend;
    household.dailyConsumptionCents = spend;
    household.disposableIncomeCents = Math.max(0, Math.round(income / 30.4369) - spend);
    household.foodSecurity = household.savingsCents < essential * 2 && income < essential * 30.4369 * 1.15 ? "at-risk" : "secure";
    if (household.foodSecurity === "at-risk") foodInsecure++;
    debt += household.mortgageBalanceCents || 0;
  }
  state.households.totalConsumptionCents = consumption;
  state.households.foodInsecurity = society.households.length ? foodInsecure / society.households.length : 0;
  state.households.debtCents = debt;
}

function updateMobility(state, society, citySystems, facilities, random) {
  const people = society.people.filter((p) => p.alive && p.resident !== false);
  let commute = 0, commuters = 0;
  let walk = 0, transit = 0, vehicle = 0;
  const transitAvailable = citySystems.transport.transitCapacity > 0;
  const roadCapacity = citySystems.transport.roadCapacity;
  for (const person of people) {
    if (!person.employerId) continue;
    commuters++;
    const home = society.households.find((h) => h.id === person.householdId)?.homeObjectId;
    const employer = [...society.businesses, ...(society.publicEmployers || [])].find((b) => b.id === person.employerId);
    const workplace = facilities.find((f) => f.id === employer?.facilityObjectId);
    const residence = facilities.find((f) => f.id === home);
    const distance = residence && workplace ? Math.hypot(residence.x - workplace.x, residence.z - workplace.z) / 1000 : 3;
    commute += distance;
    const mode = transitAvailable && random() < 0.32 ? "transit" : roadCapacity > 0 && random() < 0.62 ? "vehicle" : "walk";
    if (mode === "transit") transit++;
    else if (mode === "vehicle") vehicle++;
    else walk++;
  }
  state.mobility.tripsToday = commuters * 2 + people.length * 0.7;
  state.mobility.walkingTrips = Math.round(walk + people.length * 0.25);
  state.mobility.transitTrips = transit * 2;
  state.mobility.privateVehicleTrips = vehicle * 2;
  state.mobility.freightTrips = society.businesses.filter((b) => b.operating).length * 2;
  state.mobility.averageCommuteKm = commuters ? commute / commuters : 0;
}

function updateUrbanEnvironment(state, society, citySystems, facilities) {
  const population = Math.max(1, society.people.filter((p) => p.alive && p.resident !== false).length);
  const greenArea = citySystems.services.parkArea || 0;
  const industrial = facilities.filter((f) => f.type === "industrial").length;
  const roads = facilities.filter((f) => f.type === "road").length;
  const traffic = citySystems.transport.congestion || 0;
  state.environment.greenSpacePerResident = greenArea / population;
  state.environment.heatIslandC = clamp(0.3 + roads * 0.018 + industrial * 0.12 + traffic * 2.2 - greenArea * 0.0002, 0, 8);
  state.environment.noiseIndex = clamp(traffic * 0.6 + roads * 0.008 + industrial * 0.025, 0, 1);
  state.environment.airPollutionIndex = clamp(citySystems.environment.pollution || 0, 0, 1);
}

function updateNetworks(state, citySystems, facilities) {
  const roads = facilities.filter((f) => f.type === "road");
  const parent = new Map(roads.map((road) => [road.id, road.id]));
  const find = (id) => { let root = id; while (parent.get(root) !== root) root = parent.get(root); while (parent.get(id) !== id) { const next = parent.get(id); parent.set(id, root); id = next; } return root; };
  const union = (a,b) => { const ra=find(a), rb=find(b); if(ra!==rb) parent.set(ra,rb); };
  for (let i=0;i<roads.length;i++) for(let j=i+1;j<roads.length;j++) {
    if (Math.hypot(roads[i].x-roads[j].x, roads[i].z-roads[j].z) <= 18) union(roads[i].id,roads[j].id);
  }
  const components = new Map();
  for (const road of roads) components.set(find(road.id),(components.get(find(road.id))||0)+1);
  const largest = Math.max(0,...components.values());
  state.networks.roadComponents = components.size;
  state.networks.largestRoadComponentShare = roads.length ? largest/roads.length : 0;
  state.networks.transitStopsConnected = citySystems.transport.transitRoutes.length ? new Set(citySystems.transport.transitRoutes.flatMap(r=>[r.from,r.to])).size : 0;
  const power = citySystems.utilities.electricityCapacity, water = citySystems.utilities.waterCapacity;
  const demand = citySystems.utilities.electricityDemand + citySystems.utilities.waterDemand;
  state.networks.utilityReliability = demand > 0 ? clamp((power+water)/demand/2,0,1) : 1;
}

function updateCivicParticipation(state, society, citySystems) {
  const people = society.people.filter((p) => p.alive && p.resident !== false && p.age >= 18);
  const politicalInterest = people.map((p) => p.politicalPreferences?.publicServices ?? 0.5);
  const average = politicalInterest.length ? politicalInterest.reduce((a,b)=>a+b,0)/politicalInterest.length : 0;
  state.civic.expectedTurnout = clamp(0.35 + average * 0.25 + state.civic.socialCohesion * 0.2 - citySystems.society.unemploymentRate * 0.15, 0.1, 0.9);
  state.civic.participationIndex = clamp(state.civic.expectedTurnout * 0.65 + citySystems.society.wellbeing * 0.35, 0, 1);
}


function updateAssetCondition(state, facilities) {
  const records = new Map(state.assetRecords || []);
  for (const facility of facilities) {
    const current = records.get(facility.id) || { condition: 1, ageDays: 0, maintenanceDue: false };
    current.ageDays++;
    const rate = facility.type === "road" ? 0.00012 : facility.type === "park" ? 0.000035 : 0.000055;
    current.condition = clamp(current.condition - rate, 0.1, 1);
    current.maintenanceDue = current.condition < 0.72;
    records.set(facility.id, current);
  }
  const activeIds = new Set(facilities.map((facility) => facility.id));
  for (const id of records.keys()) if (!activeIds.has(id)) records.delete(id);
  state.assetRecords = [...records.entries()];
  const values = [...records.values()];
  state.assets.tracked = values.length;
  state.assets.averageCondition = values.length ? values.reduce((sum, item) => sum + item.condition, 0) / values.length : 1;
  state.assets.maintenanceBacklog = values.filter((item) => item.maintenanceDue).length;
  state.assets.annualMaintenanceEstimateCents = facilities.reduce((sum, facility) => {
    const item = records.get(facility.id);
    const base = facility.type === "road" ? 18000 : facility.type === "park" ? 7000 : 24000;
    return sum + Math.round(base * (1 + (1 - item.condition) * 2));
  }, 0);
}

function updateEmergencyResponse(state, society, citySystems) {
  const population = society.people.filter((person) => person.alive && person.resident !== false).length;
  const police = citySystems.services.policeCapacity || 0;
  const fire = citySystems.services.fireCapacity || 0;
  const incidents = citySystems.justice?.casesPending || 0;
  state.emergency.policeResponseMinutes = clamp(6 + population / Math.max(1, police * 8) + incidents * 0.15, 4, 90);
  const fireRisk = (citySystems.environment.pollution || 0) + (citySystems.environment.droughtIndex || 0) * 0.4;
  state.emergency.fireResponseMinutes = clamp(7 + population / Math.max(1, fire * 10) + fireRisk * 12, 4, 90);
  state.emergency.unmetDemand = Math.max(0, Math.ceil(incidents - police * 0.5) + Math.ceil(fireRisk * population * 0.002 - fire));
}

export function stepAdvancedSystems(state, society, citySystems, facilities, date, random = Math.random) {
  validateAdvancedState(state);
  const stamp = new Date(date).toISOString();
  updateSocialNetwork(state, society, facilities, stamp, random);
  updateHealth(state, society, citySystems, stamp, random);
  updateEducation(state, society, stamp, random);
  updateHouseholdEconomy(state, society, random);
  updateMobility(state, society, citySystems, facilities, random);
  updateUrbanEnvironment(state, society, citySystems, facilities);
  updateNetworks(state, citySystems, facilities);
  updateAssetCondition(state, facilities);
  updateEmergencyResponse(state, society, citySystems);
  updateCivicParticipation(state, society, citySystems);
  state.history.push({ date: stamp, population: society.people.filter((p)=>p.alive&&p.resident!==false).length,
    relationships: state.relationships.length, activeCases: state.health.activeCases,
    enrolled: state.education.enrolled, trips: state.mobility.tripsToday });
  if (state.history.length > 365) state.history.splice(0, state.history.length - 365);
  return state;
}

export function getAdvancedSummary(state) {
  return {
    relationships: state.relationships.length,
    activeCases: state.health.activeCases,
    educationEnrollment: state.education.enrolled,
    averageAttainment: state.education.averageAttainment,
    dailyConsumptionCents: state.households.totalConsumptionCents,
    foodInsecurity: state.households.foodInsecurity,
    dailyTrips: state.mobility.tripsToday,
    averageCommuteKm: state.mobility.averageCommuteKm,
    heatIslandC: state.environment.heatIslandC,
    noiseIndex: state.environment.noiseIndex,
    greenSpacePerResident: state.environment.greenSpacePerResident,
    roadComponents: state.networks.roadComponents,
    roadConnectivity: state.networks.largestRoadComponentShare,
    turnout: state.civic.expectedTurnout,
    socialCohesion: state.civic.socialCohesion,
    averageAssetCondition: state.assets.averageCondition,
    maintenanceBacklog: state.assets.maintenanceBacklog,
    annualMaintenanceEstimateCents: state.assets.annualMaintenanceEstimateCents,
    policeResponseMinutes: state.emergency.policeResponseMinutes,
    fireResponseMinutes: state.emergency.fireResponseMinutes
  };
}
