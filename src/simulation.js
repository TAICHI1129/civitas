const DAY_MS = 86_400_000;

export function createSimulationState() {
  return {
    nextPersonId: 1,
    nextHouseholdId: 1,
    nextBusinessId: 1,
    people: [],
    households: [],
    businesses: [],
    economy: { treasuryCents: 0, annualRevenueCents: 0, annualExpenseCents: 0, lastAccountingYear: 2026 },
    statistics: { births: 0, deaths: 0, employed: 0, unemployed: 0 }
  };
}

function random(state) {
  state.randomSeed = (state.randomSeed ?? 918273) >>> 0;
  state.randomSeed = (1664525 * state.randomSeed + 1013904223) >>> 0;
  return state.randomSeed / 4294967296;
}

export function nextSimulationRandom(state) { return random(state); }

function makePerson(state, householdId, age, date) {
  const id = state.nextPersonId++;
  return {
    id, householdId, age, sex: random(state) < 0.5 ? "female" : "male",
    education: age < 6 ? "none" : age < 18 ? "school" : random(state) < 0.35 ? "higher" : "secondary",
    occupationId: null, employerId: null,
    incomeCents: 0, savingsCents: Math.round(random(state) * 120000),
    health: 0.75 + random(state) * 0.25,
    personality: { sociability: random(state), conscientiousness: random(state), openness: random(state) },
    politicalPreferences: { publicServices: random(state), taxTolerance: random(state), environmentalPriority: random(state) },
    bornAt: new Date(date).toISOString(), alive: true
  };
}

export function addFacilityToSimulation(state, facility, date) {
  if (facility.type === "residential") {
    const householdId = state.nextHouseholdId++;
    const size = 1 + Math.floor(random(state) * 3);
    const household = { id: householdId, members: [], homeObjectId: facility.id, incomeCents: 0, savingsCents: 0, formedAt: new Date(date).toISOString() };
    for (let i = 0; i < size; i++) {
      const age = i === 0 ? 22 + Math.floor(random(state) * 45) : Math.floor(random(state) * 70);
      const person = makePerson(state, householdId, age, date);
      household.members.push(person.id);
      state.people.push(person);
    }
    state.households.push(household);
  }
  if (facility.type === "commercial" || facility.type === "industrial") {
    const id = state.nextBusinessId++;
    state.businesses.push({
      id, facilityObjectId: facility.id,
      sector: facility.type, employees: [], capitalCents: facility.type === "industrial" ? 800000 : 400000,
      revenueCents: 0, expensesCents: 0, profitCents: 0, operating: true,
      wageBillCents: 0, inventory: { rawMaterials: 100, finishedGoods: 20 }, outputPerDay: 0, priceCents: facility.type === "industrial" ? 18000 : 12000, createdAt: new Date(date).toISOString()
    });
  }
  assignJobs(state);
}

function assignJobs(state) {
  const vacancies = [];
  for (const business of state.businesses.filter((item) => item.operating)) {
    const target = business.sector === "industrial" ? 5 : 3;
    for (let slot = business.employees.length; slot < target; slot++) vacancies.push(business);
  }
  const jobseekers = state.people.filter((person) => person.alive && person.age >= 18 && person.age < 67 && !person.employerId);
  for (const person of jobseekers) {
    if (!vacancies.length) break;
    const business = vacancies.shift();
    person.employerId = business.id;
    person.occupationId = business.sector === "industrial" ? "production-worker" : "service-worker";
    person.incomeCents = business.sector === "industrial" ? 320000 : 280000;
    business.employees.push(person.id);
  }
  state.statistics.employed = state.people.filter((person) => person.alive && person.employerId).length;
  state.statistics.unemployed = state.people.filter((person) => person.alive && person.age >= 18 && person.age < 67 && !person.employerId).length;
}

export function stepSimulationDay(state, date, citySystems = null) {
  const dateMs = new Date(date).getTime();
  const previousYear = state.economy.lastAccountingYear;
  for (const person of state.people) {
    if (!person.alive) continue;
    person.age += 1 / 365.2425;
    if (person.age >= 67 && person.employerId) {
      const employer = state.businesses.find((business) => business.id === person.employerId);
      if (employer) employer.employees = employer.employees.filter((id) => id !== person.id);
      person.employerId = null;
      person.occupationId = null;
      person.incomeCents = 0;
    }
    const annualRisk = person.age < 1 ? 0.006 : person.age < 18 ? 0.0002 : person.age < 65 ? 0.0012 : Math.min(0.18, 0.012 + Math.pow((person.age - 65) / 35, 2) * 0.16);
    if (random(state) < annualRisk / 365.2425) {
      person.alive = false;
      if (person.employerId) {
        const employer = state.businesses.find((business) => business.id === person.employerId);
        if (employer) employer.employees = employer.employees.filter((id) => id !== person.id);
      }
      person.employerId = null;
      person.incomeCents = 0;
      state.statistics.deaths++;
    }
  }

  for (const household of state.households) {
    const members = household.members.map((id) => state.people.find((person) => person.id === id)).filter(Boolean);
    const adults = members.filter((person) => person.alive && person.age >= 18 && person.age <= 45);
    const stable = members.some((person) => person.alive && person.incomeCents > 0);
    const annualBirthProbability = adults.length ? (stable ? 0.045 : 0.018) : 0;
    if (random(state) < annualBirthProbability / 365.2425) {
      const child = makePerson(state, household.id, 0, dateMs);
      household.members.push(child.id);
      state.people.push(child);
      state.statistics.births++;
    }
    household.incomeCents = members.reduce((sum, person) => sum + (person.alive ? person.incomeCents : 0), 0);
    household.savingsCents = Math.max(0, household.savingsCents + Math.round(household.incomeCents / 30.4369 * 0.4) - Math.round(95000 / 30.4369) + Math.round(household.savingsCents * 0.04 / 365.2425));
  }

  for (const business of state.businesses) {
    if (!business.operating) continue;
    const staff = business.employees.map((id) => state.people.find((person) => person.id === id)).filter((person) => person?.alive);
    const capacity = business.sector === "industrial" ? 5 : 3;
    const marketDemand = citySystems?.markets?.demandIndex ?? 1;
    const priceIndex = citySystems?.markets?.priceIndex ?? 1;
    const resourceAvailability = citySystems?.markets?.resourceAvailability ?? 1;
    business.outputPerDay = Math.round(staff.length * (business.sector === "industrial" ? 14 : 9) * resourceAvailability);
    business.inventory.finishedGoods = Math.min(1000, business.inventory.finishedGoods + business.outputPerDay);
    const sales = Math.min(business.inventory.finishedGoods, Math.max(0, Math.round((business.sector === "industrial" ? 8 : 12) * marketDemand)));
    business.inventory.finishedGoods -= sales;
    business.revenueCents = Math.round(sales * business.priceCents * priceIndex);
    business.inventory.rawMaterials = Math.max(0, business.inventory.rawMaterials - (business.sector === "industrial" ? 3 : 1));
    business.wageBillCents = staff.reduce((sum, person) => sum + Math.round(person.incomeCents / 30.4369), 0);
    business.expensesCents = business.wageBillCents + (business.sector === "industrial" ? 4200 : 2300) + Math.round((business.sector === "industrial" ? 3 : 1) * 1200);
    business.profitCents = business.revenueCents - business.expensesCents;
    business.capitalCents += business.profitCents;
    if (business.capitalCents < -500000) {
      business.operating = false;
      for (const person of staff) {
        person.employerId = null;
        person.occupationId = null;
        person.incomeCents = 0;
      }
      business.employees = [];
    }
  }
  assignJobs(state);

  const year = new Date(dateMs).getUTCFullYear();
  if (year !== previousYear) {
    state.economy.lastAccountingYear = year;
    state.economy.annualRevenueCents = 0;
    state.economy.annualExpenseCents = 0;
  }
}


export function removeFacilityFromSimulation(state, facilityId) {
  for (const household of state.households) {
    if (household.homeObjectId === facilityId) household.homeObjectId = null;
  }
  const business = state.businesses.find((item) => item.facilityObjectId === facilityId);
  if (business) {
    business.operating = false;
    for (const person of state.people) {
      if (person.employerId === business.id) {
        person.employerId = null;
        person.occupationId = null;
        person.incomeCents = 0;
      }
    }
    business.employees = [];
  }
  assignJobs(state);
}

export function getPopulation(state) {
  return state.people.reduce((sum, person) => sum + (person.alive ? 1 : 0), 0);
}

export function validateSimulationState(state) {
  if (!state || !Array.isArray(state.people) || !Array.isArray(state.households) || !Array.isArray(state.businesses)) {
    throw new Error("Invalid simulation state");
  }
  state.economy = {
    treasuryCents: 0, annualRevenueCents: 0, annualExpenseCents: 0, lastAccountingYear: 2026,
    ...(state.economy || {})
  };
  state.statistics = { births: 0, deaths: 0, employed: 0, unemployed: 0, ...(state.statistics || {}) };
  state.nextPersonId = Number.isInteger(state.nextPersonId) ? state.nextPersonId : state.people.length + 1;
  state.nextHouseholdId = Number.isInteger(state.nextHouseholdId) ? state.nextHouseholdId : state.households.length + 1;
  state.nextBusinessId = Number.isInteger(state.nextBusinessId) ? state.nextBusinessId : state.businesses.length + 1;
  const ids = new Set();
  for (const person of state.people) {
    if (!Number.isInteger(person.id) || ids.has(person.id) || !Number.isFinite(person.age) || person.age < 0) throw new Error("Invalid person record");
    ids.add(person.id);
  }
  return state;
}
