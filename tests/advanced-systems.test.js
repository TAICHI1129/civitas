import test from "node:test";
import assert from "node:assert/strict";
import { createAdvancedState, validateAdvancedState, stepAdvancedSystems, getAdvancedSummary } from "../src/advanced-systems.js";

test("advanced systems connect people, households, services, mobility and urban environment", () => {
  const state = createAdvancedState();
  const society = {
    people: [
      { id: 1, householdId: 1, age: 35, alive: true, resident: true, health: 0.7, incomeCents: 300000, employerId: 1, politicalPreferences: { publicServices: 0.8 } },
      { id: 2, householdId: 1, age: 12, alive: true, resident: true, health: 0.8, incomeCents: 0, employerId: null, politicalPreferences: { publicServices: 0.6 } },
      { id: 3, householdId: 2, age: 28, alive: true, resident: true, health: 0.9, incomeCents: 250000, employerId: 1, politicalPreferences: { publicServices: 0.4 } }
    ],
    households: [
      { id: 1, members: [1, 2], homeObjectId: "home-a", tenure: "renter", savingsCents: 100000 },
      { id: 2, members: [3], homeObjectId: "home-b", tenure: "owner", mortgageBalanceCents: 12000000, savingsCents: 200000 }
    ],
    businesses: [{ id: 1, facilityObjectId: "work-a", employees: [1, 3], operating: true }],
    publicEmployers: [],
    statistics: { employed: 2, unemployed: 0 }
  };
  const citySystems = {
    services: { hospitalBeds: 10, clinicCapacity: 5, parkArea: 12000 },
    transport: { transitCapacity: 100, transitRoutes: [{ from: "stop-a", to: "stop-b" }], roadCapacity: 100, congestion: 0.2 },
    utilities: { electricityCapacity: 100, electricityDemand: 100, waterCapacity: 100, waterDemand: 100 },
    environment: { pollution: 0.1 },
    society: { wellbeing: 0.7, unemploymentRate: 0.1 }
  };
  const facilities = [
    { id: "home-a", type: "residential", x: 0, z: 0 },
    { id: "home-b", type: "residential", x: 30, z: 0 },
    { id: "work-a", type: "commercial", x: 3000, z: 0 },
    { id: "road-a", type: "road", x: 0, z: 10 },
    { id: "road-b", type: "road", x: 10, z: 10 },
    { id: "park-a", type: "park", x: 20, z: 10 }
  ];
  stepAdvancedSystems(state, society, citySystems, facilities, new Date("2026-01-02T00:00:00Z"), () => 0);
  const summary = getAdvancedSummary(state);
  assert.ok(summary.relationships >= 1, "family relationship created");
  assert.ok(summary.activeCases >= 1, "health cases updated");
  assert.equal(summary.educationEnrollment, 1, "school-age population counted");
  assert.ok(summary.dailyConsumptionCents > 0, "household consumption calculated");
  assert.ok(summary.dailyTrips > 0, "mobility demand calculated");
  assert.ok(summary.averageCommuteKm > 0, "commute distance calculated");
  assert.ok(summary.roadConnectivity > 0, "road network connectivity calculated");
  assert.ok(summary.greenSpacePerResident > 0, "green space per resident calculated");
  assert.ok(summary.averageAssetCondition < 1, "asset deterioration calculated");
  assert.ok(summary.annualMaintenanceEstimateCents > 0, "maintenance estimate calculated");
  assert.ok(summary.policeResponseMinutes > 0, "police response estimate calculated");
  assert.ok(society.people.some((person) => person.memories?.length), "personal memories recorded");
  assert.ok(summary.turnout > 0, "expected civic participation calculated");
  assert.ok(state.history.length === 1, "daily history recorded");
  assert.equal(validateAdvancedState(state), state, "state can be validated after a tick");
});

test("advanced state validation migrates an older empty state", () => {
  const state = validateAdvancedState({ relationships: [], history: [] });
  assert.equal(state.version, 1);
  assert.equal(state.health.activeCases, 0);
  assert.equal(state.networks.utilityReliability, 1);
});
