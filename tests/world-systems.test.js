import test from "node:test";
import assert from "node:assert/strict";
import { findRoadRoute } from "../src/world-systems.js";

test("road routing finds the shortest connected path", () => {
  const roads = [
    { id: "a", x: 0, z: 0 },
    { id: "b", x: 10, z: 0 },
    { id: "c", x: 20, z: 0 },
    { id: "d", x: 10, z: 10 },
    { id: "e", x: 20, z: 10 }
  ];
  const route = findRoadRoute(roads, { x: 0, z: 0 }, { x: 20, z: 0 });
  assert.equal(route.connected, true);
  assert.deepEqual(route.roadIds, ["a", "b", "c"]);
  assert.equal(route.distance, 20);
});

test("road routing reports disconnected destinations instead of inventing a road path", () => {
  const roads = [
    { id: "a", x: 0, z: 0 },
    { id: "b", x: 10, z: 0 },
    { id: "isolated", x: 200, z: 200 }
  ];
  const route = findRoadRoute(roads, { x: 0, z: 0 }, { x: 200, z: 200 });
  assert.equal(route, null);
});

test("road routing includes access distance from buildings to the road", () => {
  const roads = [
    { id: "a", x: 0, z: 0 },
    { id: "b", x: 10, z: 0 }
  ];
  const route = findRoadRoute(roads, { x: 0, z: 5 }, { x: 10, z: 5 });
  assert.equal(route.distance, 20);
});
