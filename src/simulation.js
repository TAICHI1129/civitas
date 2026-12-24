const DAY_MS = 86_400_000;
let occupationDefinitions = [];
let industryDefinitions = [];

export function configureSimulationCatalogs(catalogs) {
  occupationDefinitions = Array.isArray(catalogs?.occupations) ? catalogs.occupations : [];
  industryDefinitions = Array.isArray(catalogs?.industries) ? catalogs.industries : [];
}

export function createSimulationState() {
  return {
    nextPersonId: 1,
    nextHouseholdId: 1,
    nextBusinessId: 1,
    people: [],
    households: [],
    businesses: [],
    publicEmployers: [],
    economy: { treasuryCents: 0, annualRevenueCents: 0, annualExpenseCents: 0, lastAccountingYear: 2026 },
    statistics: { births: 0, deaths: 0, employed: 0, unemployed: 0 }
  };
}

function monthlyMortgagePayment(balanceCents, annualRate = 0.055, months = 360) {
  if (balanceCents <= 0) return 0;
  const monthlyRate = annualRate / 12;
  if (monthlyRate <= 0) return balanceCents / months;
  const factor = Math.pow(1 + monthlyRate, months);
  return Math.round(balanceCents * monthlyRate * factor / (factor - 1));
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
    id, householdId, age, resident: true, sex: random(state) < 0.5 ? "female" : "male",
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
    const owner = random(state) < 0.3;
    const household = {
      id: householdId, members: [], homeObjectId: facility.id, incomeCents: 0,
      savingsCents: 0, tenure: owner ? "owner" : "renter",
      mortgageBalanceCents: owner ? Math.round((facility.constructionCostCents || 12000000) * 0.7) : 0,
      formedAt: new Date(date).toISOString()
    };
    for (let i = 0; i < size; i++) {
      const age = i === 0 ? 22 + Math.floor(random(state) * 45) : Math.floor(random(state) * 70);
      const person = makePerson(state, householdId, age, date);
      household.members.push(person.id);
      state.people.push(person);
    }
    state.households.push(household);
  }
  if (["school", "hospital", "clinic", "power-plant", "solar-farm", "waterworks", "sewage-plant", "waste-facility", "police", "fire-station", "transit", "road"].includes(facility.type)) {
    const targetEmployees = Number(facility.employment) || ({ school: 6, hospital: 6, clinic: 4, "power-plant": 5, "solar-farm": 3, waterworks: 3, "sewage-plant": 2, "waste-facility": 2, police: 5, "fire-station": 4, transit: 3, road: 3 }[facility.type] || 2);
    state.publicEmployers.push({ id: state.nextBusinessId++, facilityObjectId: facility.id, sector: facility.type, employees: [], targetEmployees, operating: true, public: true });
  }
  if (facility.type === "commercial" || facility.type === "industrial") {
    const id = state.nextBusinessId++;
    const industry = industryDefinitions.find((item) => item.facilityType === facility.type);
    state.businesses.push({
      id, facilityObjectId: facility.id,
      sector: facility.type, employees: [],
      targetEmployees: industry?.targetEmployees ?? (facility.type === "industrial" ? 5 : 3),
      capitalCents: industry?.initialCapitalCents ?? (facility.type === "industrial" ? 800000 : 400000),
      revenueCents: 0, expensesCents: 0, profitCents: 0, operating: true,
      wageBillCents: 0, loanBalanceCents: 0, inventory: { rawMaterials: 100, finishedGoods: 20 }, outputPerDay: 0, priceCents: facility.type === "industrial" ? 18000 : 12000, createdAt: new Date(date).toISOString()
    });
  }
  assignJobs(state);
}

function assignJobs(state) {
  const vacancies = [];
  for (const employer of [...state.businesses, ...(state.publicEmployers || [])].filter((item) => item.operating)) {
    const target = employer.targetEmployees ?? (employer.sector === "industrial" ? 5 : 3);
    for (let slot = employer.employees.length; slot < target; slot++) vacancies.push(employer);
  }
  const jobseekers = state.people.filter((person) => person.alive && person.resident !== false && person.age >= 18 && person.age < 67 && !person.employerId);
  for (const person of jobseekers) {
    if (!vacancies.length) break;
    const business = vacancies.shift();
    const occupation = occupationDefinitions.find((item) => item.sector === business.sector
      && person.age >= (item.minimumAge ?? 18)
      && person.age < (item.retirementAge ?? 67)
      && (!item.education || item.education === "any" || person.education === item.education || person.education === "higher"));
    if (!occupation && occupationDefinitions.length) continue;
    person.employerId = business.id;
    const fallbackId = business.sector === "industrial" ? "production-worker" : "service-worker";
    person.occupationId = occupation?.id || fallbackId;
    person.incomeCents = occupation?.monthlyWageCents ?? (business.sector === "industrial" ? 320000 : 280000);
    business.employees.push(person.id);
  }
  state.statistics.employed = state.people.filter((person) => person.alive && person.resident !== false && person.employerId).length;
  state.statistics.unemployed = state.people.filter((person) => person.alive && person.resident !== false && person.age >= 18 && person.age < 67 && !person.employerId).length;
}

export function stepSimulationDay(state, date, citySystems = null) {
  const dateMs = new Date(date).getTime();
  const previousYear = state.economy.lastAccountingYear;
  for (const person of state.people) {
    if (!person.alive || person.resident === false) continue;
    person.age += 1 / 365.2425;
    const currentOccupation = occupationDefinitions.find((item) => item.id === person.occupationId);
    const retirementAge = currentOccupation?.retirementAge ?? 67;
    if (person.age >= retirementAge && person.employerId) {
      const employer = state.businesses.find((business) => business.id === person.employerId) || state.publicEmployers?.find((business) => business.id === person.employerId);
      if (employer) employer.employees = employer.employees.filter((id) => id !== person.id);
      person.employerId = null;
      person.occupationId = null;
      person.incomeCents = 0;
    }
    const annualRisk = person.age < 1 ? 0.006 : person.age < 18 ? 0.0002 : person.age < 65 ? 0.0012 : Math.min(0.18, 0.012 + Math.pow((person.age - 65) / 35, 2) * 0.16);
    if (random(state) < annualRisk / 365.2425) {
      person.alive = false;
      if (person.employerId) {
        const employer = state.businesses.find((business) => business.id === person.employerId) || state.publicEmployers?.find((business) => business.id === person.employerId);
        if (employer) employer.employees = employer.employees.filter((id) => id !== person.id);
      }
      person.employerId = null;
      person.incomeCents = 0;
      state.statistics.deaths++;
    }
  }

  for (const household of state.households) {
    const members = household.members.map((id) => state.people.find((person) => person.id === id)).filter((person) => person?.alive && person.resident !== false);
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
    const annualMortgageRate = citySystems?.housing?.mortgageRate ?? 0.055;
    const monthlyHousingCost = household.tenure === "owner"
      ? monthlyMortgagePayment(household.mortgageBalanceCents || 0, annualMortgageRate)
      : (citySystems?.housing?.averageMonthlyRentCents ?? 95000);
    if (household.tenure === "owner" && household.mortgageBalanceCents > 0) {
      const dailyInterest = Math.round(household.mortgageBalanceCents * annualMortgageRate / 365.2425);
      const dailyPayment = Math.round(monthlyHousingCost / 30.4369);
      household.mortgageBalanceCents = Math.max(0, household.mortgageBalanceCents - Math.max(0, dailyPayment - dailyInterest));
    }
    household.savingsCents = Math.max(0, household.savingsCents + Math.round(household.incomeCents / 30.4369 * 0.4) - Math.round(monthlyHousingCost / 30.4369) + Math.round(household.savingsCents * 0.04 / 365.2425));
  }



  for (const household of state.households) {
    const activeMembers = household.members.map((id) => state.people.find((person) => person.id === id)).filter((person) => person?.alive && person.resident !== false);
    if (!activeMembers.length && household.homeObjectId && citySystems) {
      household.homeObjectId = null;
      citySystems.housing.occupied = Math.max(0, citySystems.housing.occupied - 1);
      citySystems.housing.vacant++;
    }
    const independentAdult = activeMembers.find((person) => person.age >= 20 && person.age <= 34 && person.employerId && random(state) < 0.012 / 365.2425);
    if (independentAdult && activeMembers.length > 1) {
      household.members = household.members.filter((id) => id !== independentAdult.id);
      const newHouseholdId = state.nextHouseholdId++;
      const newHousehold = {
        id: newHouseholdId, members: [independentAdult.id], homeObjectId: null,
        incomeCents: independentAdult.incomeCents, savingsCents: Math.round(household.savingsCents * 0.25),
        formedAt: new Date(date).toISOString(), formationReason: "independent-living"
      };
      household.savingsCents = Math.max(0, household.savingsCents - newHousehold.savingsCents);
      independentAdult.householdId = newHouseholdId;
      state.households.push(newHousehold);
      if (citySystems) {
        const occupiedHomes = new Set(state.households.map((item) => item.homeObjectId).filter(Boolean));
        const availableHome = citySystems.land.parcels.find((parcel) => parcel.objectType === "residential" && parcel.status === "completed" && !occupiedHomes.has(parcel.id));
        if (availableHome) {
          newHousehold.homeObjectId = availableHome.id;
          citySystems.housing.occupied++;
          citySystems.housing.vacant = Math.max(0, citySystems.housing.units - citySystems.housing.occupied);
        } else {
          citySystems.housing.homeless++;
        }
      }
      if (citySystems) citySystems.history.push({ date: new Date(date).toISOString(), type: "household-formed", householdId: newHouseholdId, personId: independentAdult.id });
    }
  }

  const migration = Math.trunc(citySystems?.society?.migrationBalance || 0);
  if (migration > 0 && citySystems) {
    for (let i = 0; i < Math.min(migration, 10); i++) {
      const occupiedHomes = new Set(state.households.map((household) => household.homeObjectId).filter(Boolean));
      const availableHome = citySystems.land.parcels.find((parcel) => parcel.objectType === "residential" && !occupiedHomes.has(parcel.id));
      if (!availableHome) break;
      const householdId = state.nextHouseholdId++;
      const household = { id: householdId, members: [], homeObjectId: availableHome.id, incomeCents: 0, savingsCents: Math.round(random(state) * 80000), tenure: "renter", mortgageBalanceCents: 0, formedAt: new Date(date).toISOString(), migration: "in" };
      const size = 1 + Math.floor(random(state) * 2);
      for (let j = 0; j < size; j++) {
        const person = makePerson(state, householdId, 18 + Math.floor(random(state) * 38), date);
        person.migrant = true;
        household.members.push(person.id);
        state.people.push(person);
      }
      state.households.push(household);
      citySystems.housing.occupied++;
      citySystems.housing.vacant = Math.max(0, citySystems.housing.units - citySystems.housing.occupied);
      citySystems.history.push({ date: new Date(date).toISOString(), type: "migration-in", householdId });
    }
  } else if (migration < 0) {
    for (let i = 0; i < Math.min(Math.abs(migration), 10); i++) {
      const person = state.people.find((item) => item.alive && item.resident !== false && !item.employerId && item.age >= 18);
      if (!person) break;
      person.resident = false;
      person.exitReason = "migration";
      const household = state.households.find((item) => item.id === person.householdId);
      if (household) {
        household.members = household.members.filter((id) => id !== person.id);
        if (!household.members.length && household.homeObjectId) {
          household.homeObjectId = null;
          citySystems.housing.occupied = Math.max(0, citySystems.housing.occupied - 1);
          citySystems.housing.vacant++;
        }
      }
      citySystems.history.push({ date: new Date(date).toISOString(), type: "migration-out", personId: person.id });
    }
  }

  for (const business of state.businesses) {
    if (!business.operating) continue;
    const staff = business.employees.map((id) => state.people.find((person) => person.id === id)).filter((person) => person?.alive);
    const capacity = business.sector === "industrial" ? 5 : 3;
    const marketDemand = citySystems?.markets?.demandIndex ?? 1;
    const priceIndex = citySystems?.markets?.priceIndex ?? 1;
    const resourceAvailability = citySystems?.markets?.resourceAvailability ?? 1;
    const materialNeed = business.sector === "industrial" ? 3 : 1;
    business.inventory.rawMaterials = Math.min(200, business.inventory.rawMaterials + materialNeed * resourceAvailability);
    const materialFactor = Math.min(1, business.inventory.rawMaterials / materialNeed);
    business.outputPerDay = Math.round(staff.length * (business.sector === "industrial" ? 14 : 9) * materialFactor);
    business.inventory.rawMaterials = Math.max(0, business.inventory.rawMaterials - materialNeed * materialFactor);
    business.inventory.finishedGoods = Math.min(1000, business.inventory.finishedGoods + business.outputPerDay);
    const sales = Math.min(business.inventory.finishedGoods, Math.max(0, Math.round((business.sector === "industrial" ? 8 : 12) * marketDemand)));
    business.inventory.finishedGoods -= sales;
    business.revenueCents = Math.round(sales * business.priceCents * priceIndex);
    business.wageBillCents = staff.reduce((sum, person) => sum + Math.round(person.incomeCents / 30.4369), 0);
    business.expensesCents = business.wageBillCents + (business.sector === "industrial" ? 4200 : 2300) + Math.round((business.sector === "industrial" ? 3 : 1) * 1200);
    business.profitCents = business.revenueCents - business.expensesCents;
    business.capitalCents += business.profitCents;
    if (business.profitCents > 0 && business.loanBalanceCents > 0) {
      const interest = Math.round(business.loanBalanceCents * 0.075 / 365.2425);
      const repayment = Math.min(business.loanBalanceCents + interest, Math.max(0, business.profitCents - interest));
      business.loanBalanceCents = Math.max(0, business.loanBalanceCents + interest - repayment);
      business.capitalCents -= repayment;
    }
    if (business.capitalCents < 0 && citySystems?.banking?.creditAvailableCents > 0 && business.loanBalanceCents < 5000000) {
      const loan = Math.min(5000000 - business.loanBalanceCents, citySystems.banking.creditAvailableCents, Math.max(0, -business.capitalCents + 100000));
      business.loanBalanceCents += loan;
      business.capitalCents += loan;
      citySystems.banking.creditAvailableCents -= loan;
    }
    if (business.capitalCents < -500000 && business.loanBalanceCents >= 5000000) {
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
  const business = state.businesses.find((item) => item.facilityObjectId === facilityId) || state.publicEmployers?.find((item) => item.facilityObjectId === facilityId);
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
  return state.people.reduce((sum, person) => sum + (person.alive && person.resident !== false ? 1 : 0), 0);
}

export function validateSimulationState(state) {
  if (!state || !Array.isArray(state.people) || !Array.isArray(state.households) || !Array.isArray(state.businesses)) {
    throw new Error("Invalid simulation state");
  }
  state.publicEmployers ??= [];
  for (const household of state.households) { household.tenure ??= "renter"; household.mortgageBalanceCents ??= 0; }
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
