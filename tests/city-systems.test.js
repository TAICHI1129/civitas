import test from "node:test";
import assert from "node:assert/strict";
import {
  createSystemsState, addCityFacility, stepCitySystems, authorizeConstruction,
  commitProject, submitPetition, requestJudicialReview, passOrdinance,
  proposeAnnualBudget, voteOnBudget, configureCityCatalogs, researchTechnology
} from "../src/city-systems.js";
import { createSimulationState } from "../src/simulation.js";

test("departmental appropriations equal the initial annual budget", () => {
  const state = createSystemsState();
  const total = Object.values(state.finance.appropriations).reduce((sum, value) => sum + value, 0);
  assert.equal(total, state.finance.annualBudgetCents);
});

test("construction completes only after its scheduled work", () => {
  const state = createSystemsState();
  const society = createSimulationState();
  const object = { id: "home-test", type: "residential", x: 0, z: 0 };
  addCityFacility(state, object, { size: [5, 5, 5], constructionCostCents: 12000000, landUse: "residential" });
  assert.equal(state.land.parcels[0].status, "under-construction");
  let completed = [];
  for (let day = 1; day <= 4; day++) {
    const date = new Date(Date.parse("2026-01-01T00:00:00Z") + day * 86400000);
    completed = stepCitySystems(state, society, [object], date, () => 0.5);
  }
  assert.deepEqual(completed, ["home-test"]);
  assert.equal(state.land.parcels[0].status, "completed");
  assert.equal(state.housing.units, 1);
});

test("construction cannot exceed treasury, annual budget, or department appropriation", () => {
  const state = createSystemsState();
  assert.equal(authorizeConstruction(state, 100000000000, "roads").ok, false);
  assert.equal(authorizeConstruction(state, state.finance.appropriations.roads + 1, "roads").ok, false);
});

test("public works commitments reserve funds before completion", () => {
  const state = createSystemsState();
  const treasury = state.finance.treasuryCents;
  assert.equal(commitProject(state, { title: "Test road", amountCents: 1000000, durationDays: 2, department: "roads" }), true);
  assert.equal(state.finance.treasuryCents, treasury);
  assert.equal(state.finance.committedCents, 1000000);
  assert.equal(authorizeConstruction(state, treasury, "roads").ok, false);
});

test("petitions trigger hearings and referenda at their signature thresholds", () => {
  const state = createSystemsState();
  const hearing = submitPetition(state, { title: "Improve parks", signatures: 100 });
  const referendum = submitPetition(state, { title: "Citywide transport plan", signatures: 1000 });
  assert.ok(hearing);
  assert.ok(referendum);
  assert.equal(state.government.petitions[0].status, "public-hearing-scheduled");
  assert.equal(state.government.referenda.length, 1);
});

test("judicial review resolves an ordinance case", () => {
  const state = createSystemsState();
  const ordinanceId = passOrdinance(state, { title: "Local zoning rule", category: "land-use" });
  const caseId = requestJudicialReview(state, ordinanceId, "jurisdiction");
  assert.ok(caseId);
  const society = createSimulationState();
  for (let day = 1; day <= 30; day++) {
    const date = new Date(Date.parse("2026-01-01T00:00:00Z") + day * 86400000);
    stepCitySystems(state, society, [], date, () => 0.5);
  }
  assert.notEqual(state.judiciary.cases[0].status, "pending");
  assert.equal(state.judiciary.casesResolved, 1);
});

test("council approves a budget proposal by majority vote", () => {
  const state = createSystemsState();
  assert.equal(proposeAnnualBudget(state, 1100000000), true);
  const result = voteOnBudget(state);
  assert.equal(result.passed, true);
  assert.equal(state.finance.annualBudgetCents, 1100000000);
});

test("technology research requires prerequisites and approved funding", () => {
  configureCityCatalogs({
    resources: [],
    technologies: [
      { id: "basic-construction", prerequisites: [] },
      { id: "public-transit", prerequisites: ["basic-construction"], researchCostCents: 1000000 }
    ],
    policies: [],
    events: []
  });
  const state = createSystemsState();
  assert.equal(researchTechnology(state, "public-transit"), true);
  assert.ok(state.technologies.includes("public-transit"));
});
