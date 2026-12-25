import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createAdvancedState, validateAdvancedState, stepAdvancedSystems, getAdvancedSummary } from "./advanced-systems.js";
import { createWorldState, validateWorldState, stepWorldSystems, getWorldSummary, subdivideLandParcel, transferProperty, issueWorldLoan, registerWorldFacility, orderMaintenance, startResearchProject } from "./world-systems.js";
import { createSimulationState, addFacilityToSimulation, stepSimulationDay, getPopulation, validateSimulationState, removeFacilityFromSimulation, nextSimulationRandom, configureSimulationCatalogs } from "./simulation.js";
import { createSystemsState, validateSystemsState, authorizeConstruction, authorizePrivateConstruction, addCityFacility, activateCityFacility, removeCityFacility, stepCitySystems, getSystemsSummary, setZoning, commitProject, scheduleCityEvent, proposeAnnualBudget, voteOnBudget, configureCityCatalogs, initializeCityCatalogState, researchTechnology, setPolicy, submitPetition, requestJudicialReview } from "./city-systems.js";

const APP_VERSION = 1;
const DB_NAME = "civitas-local";
const DB_STORE = "cities";
const CITY_KEY = "current";
const translations = {};
const supportedLanguages = ["en", "es", "fr", "ja"];
let language = "en";
let locale = {};
let scene, camera, renderer, controls, terrain;
let activeTool = "select";
let selectedObjectId = null;
let dirtyRevision = 0;
let savedRevision = 0;
let saveInProgress = false;
let saveRequested = false;
let pointerStart = null;
let roadStrokeStart = null;
let simulationRunning = false;
let simulationSpeed = 1;
let simulationDate = new Date("2026-01-01T00:00:00Z");
let lastTick = performance.now();
let db;
let toastTimer;

const city = {
  schemaVersion: APP_VERSION,
  name: "New",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  simulation: { date: "2026-01-01T00:00:00.000Z", running: false, speed: 1 },
  objects: [],
  terrainEdits: []
};

let definitions = {};
let society = createSimulationState();
let advancedState = createAdvancedState();
let worldState = createWorldState();
let citySystems = createSystemsState();
let interiorView = null;
let previousView = null;

async function loadFacilityDefinitions() {
  const manifestResponse = await fetch(new URL("../data/facilities/index.json", import.meta.url));
  if (!manifestResponse.ok) throw new Error("Facility manifest could not be loaded");
  const manifest = await manifestResponse.json();
  if (!Array.isArray(manifest.facilities)) throw new Error("Invalid facility manifest");
  const entries = await Promise.all(manifest.facilities.map(async (id) => {
    const response = await fetch(new URL(`../data/facilities/${id}.json`, import.meta.url));
    if (!response.ok) throw new Error(`Facility definition could not be loaded: ${id}`);
    const definition = await response.json();
    if (definition.id !== id || !Array.isArray(definition.size) || definition.size.length !== 3
      || !definition.size.every((value) => Number.isFinite(value) && value > 0)
      || !Number.isFinite(definition.constructionCostCents) || !Number.isFinite(definition.color)) {
      throw new Error(`Invalid facility definition: ${id}`);
    }
    return [id, { ...definition, cost: definition.constructionCostCents }];
  }));
  definitions = Object.fromEntries(entries);
}

const $ = (selector) => document.querySelector(selector);
const t = (key) => locale[key] ?? translations.en?.[key] ?? key;
const money = (cents) => "$" + (cents / 100).toLocaleString(language, { maximumFractionDigits: 2 });


async function loadSimulationCatalogs() {
  const catalogNames = ["occupations", "industries", "resources", "technologies", "policies", "events"];
  const responses = await Promise.all(catalogNames.map((name) =>
    fetch(new URL(`../data/${name}/index.json`, import.meta.url))
  ));
  if (responses.some((response) => !response.ok)) throw new Error("Simulation catalogs could not be loaded");
  const catalogs = await Promise.all(responses.map((response) => response.json()));
  if (!Array.isArray(catalogs[0].occupations) || !Array.isArray(catalogs[1].industries)
    || !Array.isArray(catalogs[2].resources) || !Array.isArray(catalogs[3].technologies)
    || !Array.isArray(catalogs[4].policies) || !Array.isArray(catalogs[5].events)) {
    throw new Error("Invalid simulation catalogs");
  }
  configureSimulationCatalogs({ occupations: catalogs[0].occupations, industries: catalogs[1].industries });
  configureCityCatalogs({
    resources: catalogs[2].resources, technologies: catalogs[3].technologies,
    policies: catalogs[4].policies, events: catalogs[5].events
  });
  initializeCityCatalogState(citySystems);
}

async function loadLocale(code) {
  const response = await fetch(new URL(`../locales/${code}.json`, import.meta.url));
  if (!response.ok) throw new Error(`Could not load locale: ${code}`);
  translations[code] = await response.json();
  locale = translations[code];
  language = code;
  document.documentElement.lang = code;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const key = node.dataset.i18n;
    if (locale[key]) node.textContent = locale[key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    const key = node.dataset.i18nPlaceholder;
    if (locale[key]) node.placeholder = locale[key];
  });
  $("#save-button").textContent = t("save");
  $("#export-button").textContent = t("export");
  $("#pause-button").textContent = simulationRunning ? t("running") : t("paused");
  $("#tool-note").textContent = toolHint(activeTool);
  renderBuildTools();
  renderInspector();
}

function toolHint(tool) {
  const keys = {
    select: "selectHint",
    residential: "toolResidential",
    commercial: "toolCommercial",
    industrial: "toolIndustrial",
    road: "toolRoad",
    park: "toolPark",
    "terrain-raise": "terrainRaiseHint",
    "terrain-lower": "terrainLowerHint",
    "terrain-flatten": "terrainFlattenHint"
  };
  if (keys[tool]) return t(keys[tool]);
  const definition = definitions[tool];
  return definition ? t("placeFacility").replace("{facility}", t(definition.labelKey)) : t("selectHint");
}

function renderBuildTools() {
  const host = $("#tool-grid");
  const selectButton = host.querySelector('[data-tool="select"]');
  host.replaceChildren(selectButton);
  for (const [id, definition] of Object.entries(definitions)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tool-button";
    button.dataset.tool = id;
    button.classList.toggle("active", activeTool === id);
    const icon = document.createElement("span");
    icon.className = "tool-icon";
    icon.textContent = definition.icon || "□";
    const label = document.createElement("span");
    label.textContent = t(definition.labelKey || id);
    button.append(icon, label);
    host.appendChild(button);
  }
  const terrainTools = [
    ["terrain-raise", "＋", t("raiseTerrain")],
    ["terrain-lower", "－", t("lowerTerrain")],
    ["terrain-flatten", "▰", t("flattenTerrain")]
  ];
  for (const [tool, iconText, labelText] of terrainTools) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tool-button";
    button.dataset.tool = tool;
    button.classList.toggle("active", activeTool === tool);
    const icon = document.createElement("span");
    icon.className = "tool-icon";
    icon.textContent = iconText;
    const label = document.createElement("span");
    label.textContent = labelText;
    button.append(icon, label);
    host.appendChild(button);
  }
  selectButton.classList.toggle("active", activeTool === "select");
}

function initScene() {
  const host = $("#viewport");
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x18252d);
  scene.fog = new THREE.Fog(0x18252d, 260, 1450);

  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2200);
  camera.position.set(48, 42, 52);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 12;
  controls.maxDistance = 900;
  controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
  controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
  controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;


  const outerGeometry = new THREE.PlaneGeometry(1600, 1600, 48, 48);
  outerGeometry.rotateX(-Math.PI / 2);
  const outerPositions = outerGeometry.attributes.position;
  for (let i = 0; i < outerPositions.count; i++) {
    const x = outerPositions.getX(i);
    const z = outerPositions.getZ(i);
    const relief = Math.sin(x * 0.006) * Math.cos(z * 0.008) * 7
      + Math.sin((x + z) * 0.003) * 5
      + Math.cos(z * 0.012) * 1.5;
    outerPositions.setY(i, -7 + relief);
  }
  outerGeometry.computeVertexNormals();
  const outerTerrain = new THREE.Mesh(outerGeometry, new THREE.MeshStandardMaterial({ color: 0x526b5d, roughness: 1 }));
  outerTerrain.receiveShadow = true;
  scene.add(outerTerrain);

  const regionMaterial = new THREE.MeshStandardMaterial({ color: 0x77847d, roughness: 0.9 });
  for (const center of [[-310, -270], [360, 320], [-520, 410]]) {
    const count = 22;
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 5, 5), regionMaterial, count);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399963;
      const radius = 12 + (i % 6) * 8;
      const x = center[0] + Math.cos(angle) * radius;
      const z = center[1] + Math.sin(angle) * radius;
      const h = 3 + (i % 5) * 2;
      matrix.makeScale(0.8 + (i % 3) * 0.2, h / 5, 0.8 + (i % 4) * 0.15);
      matrix.setPosition(x, -5 + h / 2, z);
      blocks.setMatrixAt(i, matrix);
    }
    blocks.instanceMatrix.needsUpdate = true;
    scene.add(blocks);
  }

  scene.add(new THREE.HemisphereLight(0xc8dce5, 0x52604e, 2.0));
  const sun = new THREE.DirectionalLight(0xffe5bd, 2.1);
  sun.position.set(-35, 65, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  scene.add(sun);

  const groundGeometry = new THREE.PlaneGeometry(200, 200, 100, 100);
  groundGeometry.rotateX(-Math.PI / 2);
  const positions = groundGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const hills = Math.sin(x * 0.045) * Math.cos(z * 0.035) * 1.7
      + Math.sin((x + z) * 0.018) * 2.2
      + Math.cos(z * 0.075) * 0.45;
    positions.setY(i, hills);
  }
  groundGeometry.computeVertexNormals();
  const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x60796b, roughness: 1 });
  terrain = new THREE.Mesh(groundGeometry, groundMaterial);
  terrain.receiveShadow = true;
  terrain.name = "terrain";
  scene.add(terrain);

  const grid = new THREE.GridHelper(200, 80, 0x9aaf9f, 0x7f978b);
  grid.position.y = 0.06;
  grid.material.transparent = true;
  grid.material.opacity = 0.16;
  scene.add(grid);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x537b8b, transparent: true, opacity: 0.16, roughness: 0.3 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -8, 0);
  scene.add(water);

  renderer.domElement.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointerStart = { x: event.clientX, y: event.clientY };
    if (activeTool === "road") {
      controls.enabled = false;
      const hit = pointerIntersection(event).intersectObject(terrain, false)[0];
      roadStrokeStart = hit ? { x: hit.point.x, z: hit.point.z } : null;
      renderer.domElement.setPointerCapture?.(event.pointerId);
    }
  }, true);
  renderer.domElement.addEventListener("pointerup", onViewportPointerUp);
  renderer.domElement.addEventListener("pointermove", onViewportPointerMove);
  window.addEventListener("resize", resizeRenderer);
  document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "r" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) rotateSelectedObject();
  });
  resizeRenderer();
  animate();
}

function resizeRenderer() {
  if (!renderer) return;
  const host = $("#viewport");
  const width = host.clientWidth;
  const height = host.clientHeight;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function animate() {
  requestAnimationFrame(animate);
  controls?.update();
  renderer?.render(scene, camera);
}

function baseTerrainHeight(x, z) {
  return Math.sin(x * 0.045) * Math.cos(z * 0.035) * 1.7
    + Math.sin((x + z) * 0.018) * 2.2
    + Math.cos(z * 0.075) * 0.45;
}

function terrainHeight(x, z) {
  let height = baseTerrainHeight(x, z);
  for (const edit of city.terrainEdits || []) {
    const distance = Math.hypot(x - edit.x, z - edit.z);
    if (distance > edit.radius) continue;
    const factor = Math.pow(1 - distance / edit.radius, 2);
    if (edit.mode === "raise") height += edit.amount * factor;
    else if (edit.mode === "lower") height -= edit.amount * factor;
    else if (edit.mode === "flatten") height += (edit.targetY - height) * factor;
  }
  return height;
}

function rebuildTerrain() {
  if (!terrain) return;
  const positions = terrain.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, terrainHeight(positions.getX(i), positions.getZ(i)));
  }
  positions.needsUpdate = true;
  terrain.geometry.computeVertexNormals();
}

function sculptTerrain(x, z, mode, targetY) {
  const edit = { x, z, mode, radius: 7, amount: 0.9, targetY };
  city.terrainEdits.push(edit);
  rebuildTerrain();
  markDirty(true);
  showToast(t(mode === "raise" ? "terrainRaised" : mode === "lower" ? "terrainLowered" : "terrainFlattened"));
}

function pointerIntersection(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(pointer, camera);
  return raycaster;
}

function onViewportPointerMove(event) {
  const raycaster = pointerIntersection(event);
  const hit = raycaster.intersectObject(terrain, false)[0];
  if (hit) $("#coordinates").textContent = `X: ${hit.point.x.toFixed(1)} · Z: ${hit.point.z.toFixed(1)}`;
}

function onViewportPointerUp(event) {
  if (event.button !== 0 || !pointerStart) return;
  const moved = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
  pointerStart = null;
  if (activeTool === "road") {
    controls.enabled = true;
    const start = roadStrokeStart;
    roadStrokeStart = null;
    const endHit = pointerIntersection(event).intersectObject(terrain, false)[0];
    if (!start || !endHit) return;
    drawRoadStroke(start, { x: endHit.point.x, z: endHit.point.z });
    return;
  }
  if (moved > 5) return;
  const raycaster = pointerIntersection(event);
  if (activeTool === "select" && interiorView) closeInteriorView();
  const objectMeshes = city.objects.map((item) => item.mesh).filter(Boolean);
  const objectHit = raycaster.intersectObjects(objectMeshes, true)[0];
  if (activeTool === "select") {
    if (objectHit) {
      selectedObjectId = objectHit.object.userData.objectId;
      renderInspector();
    } else {
      selectedObjectId = null;
      renderInspector();
    }
    return;
  }
  const hit = raycaster.intersectObject(terrain, false)[0];
  if (!hit) return;
  if (activeTool.startsWith("terrain-")) {
    sculptTerrain(hit.point.x, hit.point.z, activeTool.slice(8), hit.point.y);
    return;
  }
  placeObject(activeTool, hit.point.x, hit.point.z);
}

function setTool(tool) {
  if (controls) controls.enabled = true;
  roadStrokeStart = null;
  if (interiorView && tool !== "select") { closeInteriorView(); renderInspector(); }
  activeTool = tool;
  document.querySelectorAll(".tool-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tool === tool);
  });
  $("#tool-note").textContent = toolHint(tool);
  renderer.domElement.style.cursor = tool === "select" ? "default" : "crosshair";
}



function setConstructionAppearance(mesh, underConstruction) {
  mesh.traverse((node) => {
    if (!node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (material.color) {
        material.userData.baseColor ??= material.color.getHex();
        material.color.setHex(underConstruction ? 0x9aa4a2 : material.userData.baseColor);
      }
      material.transparent = underConstruction;
      material.opacity = underConstruction ? 0.62 : 1;
      material.needsUpdate = true;
    }
  });
}

function addVisualDetails(parent, type, definition) {
  const [width, height, depth] = definition.size;
  const add = (geometry, color, x, y, z) => {
    const child = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    child.position.set(x, y, z);
    child.userData.objectId = parent.userData.objectId;
    child.castShadow = true;
    child.receiveShadow = true;
    parent.add(child);
  };
  if (type === "road") {
    add(new THREE.BoxGeometry(0.34, 0.16, depth), 0x89918d, -width / 2 + 0.17, height / 2, 0);
    add(new THREE.BoxGeometry(0.34, 0.16, depth), 0x89918d, width / 2 - 0.17, height / 2, 0);
    for (let z = -depth / 2 + 1.3; z < depth / 2; z += 2.6) add(new THREE.BoxGeometry(0.09, 0.025, 1.1), 0xe7dfb7, 0, height / 2 + 0.07, z);
  } else if (type === "park") {
    for (const [x, z] of [[-2, -2], [2, 1], [0, 3]]) {
      add(new THREE.CylinderGeometry(0.12, 0.18, 1.3, 6), 0x725b43, x, height / 2 + 0.65, z);
      add(new THREE.SphereGeometry(0.85, 7, 6), 0x547b58, x, height / 2 + 1.65, z);
    }
  } else if (type === "industrial" || type === "power-plant") {
    const chimneyHeight = Math.max(3, height * 0.8);
    add(new THREE.CylinderGeometry(0.35, 0.5, chimneyHeight, 8), 0x777b7a, width * 0.28, height / 2 + chimneyHeight / 2, -depth * 0.25);
  } else if (type === "residential") {
    add(new THREE.BoxGeometry(width * 1.04, 0.25, depth * 1.04), 0x72584b, 0, height / 2 + 0.12, 0);
  } else if (type === "commercial") {
    add(new THREE.BoxGeometry(width * 0.65, 0.35, 0.18), 0xd9c58d, 0, height * 0.15, depth / 2 + 0.1);
  } else if (type === "hospital" || type === "clinic") {
    add(new THREE.BoxGeometry(width * 0.22, 0.22, 0.08), 0xb84743, 0, height * 0.28, depth / 2 + 0.05);
    add(new THREE.BoxGeometry(0.08, 0.22, 0.08), 0xb84743, 0, height * 0.28, depth / 2 + 0.06);
  } else if (type === "waterworks") {
    add(new THREE.CylinderGeometry(width * 0.24, width * 0.24, height * 0.8, 12), 0x8ea8ad, 0, height / 2 + height * 0.4, 0);
  } else if (type === "solar-farm") {
    for (const z of [-depth * 0.28, 0, depth * 0.28]) {
      add(new THREE.BoxGeometry(width * 0.78, 0.1, depth * 0.18), 0x315a78, 0, height / 2 + 0.2, z);
    }
  }
}

function disposeObjectMesh(mesh) {
  mesh.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      if (Array.isArray(node.material)) node.material.forEach((material) => material.dispose());
      else node.material.dispose();
    }
  });
}

function drawRoadStroke(start, end) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  const segmentCount = Math.max(1, Math.min(200, Math.ceil(length / 9.5)));
  const rotation = Math.atan2(dx, dz);
  let placed = 0;

  for (let index = 0; index < segmentCount; index++) {
    const fraction = (index + 0.5) / segmentCount;
    const x = start.x + dx * fraction;
    const z = start.z + dz * fraction;
    const previousCount = city.objects.length;
    placeObject("road", x, z);
    if (city.objects.length === previousCount) break;
    const road = city.objects[city.objects.length - 1];
    road.rotation = rotation;
    road.mesh.rotation.y = rotation;
    placed++;
  }

  if (placed > 0) {
    selectedObjectId = city.objects[city.objects.length - 1].id;
    updateObjectCount();
    renderInspector();
    markDirty(true);
    showToast(t("roadDrawn").replace("{count}", String(placed)));
  }
}

function placeObject(type, x, z) {
  if ($("#parcel-snap").checked) { x = Math.round(x / 10) * 10; z = Math.round(z / 10) * 10; }
  const definition = definitions[type];
  if (!definition) return;
  if (type === "transit" && !citySystems.technologies.includes("public-transit")) {
    showToast(t("researchTransitFirst"));
    return;
  }
  if (type === "solar-farm" && !citySystems.technologies.includes("renewable-electricity")) {
    showToast(t("researchRenewableFirst"));
    return;
  }
  const landUse = definition.landUse || type;
  if (citySystems.land.zoning[landUse] === false) {
    showToast(t("toastZoningDenied"));
    return;
  }
  const department = type === "residential" ? "housing" : type === "park" ? "parks" : type === "road" ? "roads"
    : type === "school" ? "education" : type === "hospital" || type === "clinic" ? "health"
    : type === "police" || type === "fire-station" ? "safety"
    : ["power-plant", "solar-farm", "waterworks", "sewage-plant", "waste-facility"].includes(type) ? "utilities"
    : type === "transit" ? "roads" : type === "commercial" || type === "industrial" ? "business" : "administration";
  const [width, height, depth] = definition.size;
  if (height > citySystems.land.buildingRules.maxHeight) { showToast(t("toastHeightExceeded")); return; }
  if (type !== "road" && type !== "park") {
    const overlaps = city.objects.some((item) => {
      if (item.type === "road" || item.type === "park") return false;
      const other = definitions[item.type];
      if (!other) return false;
      return Math.abs(x - item.x) < (width + other.size[0]) / 2
        && Math.abs(z - item.z) < (depth + other.size[2]) / 2;
    });
    if (overlaps) { showToast(t("toastSiteOverlap")); return; }
    const corners = [[x-width/2,z-depth/2],[x+width/2,z-depth/2],[x-width/2,z+depth/2],[x+width/2,z+depth/2]];
    const elevations = corners.map(([cx,cz]) => terrainHeight(cx,cz));
    if (Math.max(...elevations) - Math.min(...elevations) > 3.5) { showToast(t("toastTerrainSteep")); return; }
  }
  const municipalFacilities = ["road", "park", "school", "hospital", "clinic", "police", "fire-station", "power-plant", "solar-farm", "waterworks", "sewage-plant", "waste-facility", "transit"];
  const authorization = municipalFacilities.includes(type)
    ? authorizeConstruction(citySystems, definition.constructionCostCents, department)
    : authorizePrivateConstruction(citySystems, definition.constructionCostCents, type);
  if (!authorization.ok) {
    showToast(authorization.reason === "insufficient-private-capital" ? t("toastPrivateCapitalInsufficient") : authorization.reason === "insufficient-treasury" ? t("toastFundsInsufficient") : t("toastAppropriationExceeded"));
    return;
  }
  const y = terrainHeight(x, z) + height / 2;
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const material = new THREE.MeshStandardMaterial({
    color: definition.color,
    roughness: type === "road" ? 0.95 : 0.78,
    metalness: 0.03
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = type !== "road" && type !== "park";
  mesh.receiveShadow = true;
  const id = crypto.randomUUID ? crypto.randomUUID() : `obj-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  mesh.userData.objectId = id;
  addVisualDetails(mesh, type, definition);
  setConstructionAppearance(mesh, true);
  scene.add(mesh);
  const item = { id, type, x, y, z, rotation: 0, mesh };
  city.objects.push(item);
  addCityFacility(citySystems, { id, type, x, z }, definition);
  registerWorldFacility(worldState, citySystems.land.parcels.find(parcel => parcel.id === id), { id, type, x, z }, simulationDate.toISOString());
  updatePopulationDisplay();
  selectedObjectId = id;
  updateObjectCount();
  updatePopulationDisplay();
  renderInspector();
  markDirty(true);
  showToast(t("placed"));
}


function toggleInteriorView(item) {
  if (interiorView?.objectId === item.id) {
    closeInteriorView();
    renderInspector();
    return;
  }
  closeInteriorView();
  const definition = definitions[item.type];
  const [width, height, depth] = definition.size;
  const floorY = item.y - height / 2;
  const group = new THREE.Group();
  group.position.set(item.x, floorY, item.z);
  const roomHeight = Math.min(3.2, Math.max(2.4, height * 0.55));
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0xd5d0c4, roughness: 0.95 });
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x8b887e, roughness: 1 });
  const addBox = (w, h, d, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  addBox(width - 0.35, 0.12, depth - 0.35, 0, 0.12, 0, floorMaterial);
  addBox(width, roomHeight, 0.18, 0, roomHeight / 2, -depth / 2, wallMaterial);
  addBox(width, roomHeight, 0.18, 0, roomHeight / 2, depth / 2, wallMaterial);
  addBox(0.18, roomHeight, depth, -width / 2, roomHeight / 2, 0, wallMaterial);
  addBox(0.18, roomHeight, depth, width / 2, roomHeight / 2, 0, wallMaterial);
  const partition = new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: 1 });
  if (width > 6) addBox(0.12, roomHeight * 0.8, depth * 0.48, width * 0.12, roomHeight * 0.4, -depth * 0.22, partition);
  const furniture = new THREE.MeshStandardMaterial({ color: item.type === "hospital" || item.type === "clinic" ? 0x9db7bd : 0x8a765d, roughness: 0.85 });
  if (item.type === "residential") {
    addBox(1.7, 0.65, 1.1, -width * 0.18, 0.48, 0, furniture);
    addBox(0.8, 0.7, 0.8, width * 0.2, 0.47, -depth * 0.2, furniture);
  } else if (item.type === "commercial") {
    for (let i = -1; i <= 1; i++) addBox(0.8, 0.9, 1.1, i * width * 0.22, 0.57, 0, furniture);
  } else if (item.type === "hospital" || item.type === "clinic") {
    for (let i = -1; i <= 1; i++) addBox(1.1, 0.55, 2, i * width * 0.24, 0.4, 0, furniture);
  } else if (item.type === "school") {
    for (let i = -1; i <= 1; i++) addBox(1.1, 0.75, 0.55, i * width * 0.23, 0.5, 0, furniture);
  } else {
    addBox(1.2, 0.8, 1.2, 0, 0.52, 0, furniture);
  }
  scene.add(group);
  item.mesh.visible = false;
  previousView = { cameraPosition: camera.position.clone(), target: controls.target.clone() };
  camera.position.set(item.x + width * 1.5, floorY + roomHeight * 1.8, item.z + depth * 1.5);
  controls.target.set(item.x, floorY + roomHeight * 0.45, item.z);
  controls.minDistance = 2;
  controls.maxDistance = 40;
  controls.update();
  interiorView = { objectId: item.id, group };
  renderInspector();
}

function closeInteriorView() {
  if (!interiorView) return;
  const item = city.objects.find((object) => object.id === interiorView.objectId);
  if (item) item.mesh.visible = true;
  scene.remove(interiorView.group);
  disposeObjectMesh(interiorView.group);
  interiorView = null;
  if (previousView) {
    camera.position.copy(previousView.cameraPosition);
    controls.target.copy(previousView.target);
    controls.minDistance = 12;
    controls.maxDistance = 900;
    controls.update();
    previousView = null;
  }
}

function renderInspector() {
  const host = $("#inspector-content");
  const item = city.objects.find((object) => object.id === selectedObjectId);
  if (!item) {
    host.className = "empty-state";
    host.textContent = t("nothingSelected");
    return;
  }
  host.className = "";
  const definition = definitions[item.type];
  host.innerHTML = "";
  const rows = [
    [t("object"), item.id.slice(0, 8)],
    [t("type"), t(definition.labelKey || item.type)],
    [t("position"), `${item.x.toFixed(1)}, ${item.z.toFixed(1)}`],
    [t("constructionCost"), money(definition.cost)]
  ];
  const parcel = citySystems.land.parcels.find((entry) => entry.id === item.id);
  const construction = citySystems.construction.find((entry) => entry.objectId === item.id);
  if (construction) rows.push([t("constructionStatus"), Math.round(construction.progress * 100) + "%"]);
  else if (parcel?.status === "completed") rows.push([t("constructionStatus"), t("completed")]);
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    row.className = "inspector-row";
    const left = document.createElement("span");
    const right = document.createElement("strong");
    left.textContent = label;
    right.textContent = value;
    row.append(left, right);
    host.appendChild(row);
  }
  const title = worldState.property.titles.find(entry => entry.propertyId === item.id);
  const lot = worldState.planning.parcels.find(entry => entry.id === item.id);
  if (title) rows.push([t("propertyOwner"), title.owner]);
  if (lot) {
    rows.push([t("landArea"), Math.round(lot.area).toLocaleString(language) + " m²"]);
    rows.push([t("undergroundStatus"), lot.underground ? t("enabled") : t("disabled")]);
  }
  const addAction = (label, handler) => {
    const button = document.createElement("button");
    button.className = "button button-quiet full-button";
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", handler);
    host.appendChild(button);
  };
  if (lot && lot.status !== "subdivided") addAction(t("subdivideLot"), () => {
    const children = subdivideLandParcel(worldState, item.id, 4);
    if (!children.length) return;
    markDirty(true); renderInspector(); updatePopulationDisplay();
    showToast(t("lotSubdivided"));
  });
  if (title) addAction(title.owner === "municipality" ? t("grantPrivateTitle") : t("municipalizeTitle"), () => {
    const nextOwner = title.owner === "municipality" ? "private" : "municipality";
    if (transferProperty(worldState, item.id, nextOwner, title.valueCents, simulationDate.toISOString())) {
      markDirty(true); renderInspector(); showToast(t("titleTransferred"));
    }
  });
  if (lot) addAction(lot.underground ? t("removeUndergroundLevel") : t("addUndergroundLevel"), () => {
    lot.underground = !lot.underground;
    lot.undergroundLevels = lot.underground ? worldState.planning.undergroundLevels : 0;
    markDirty(true); renderInspector();
  });
  if (lot) addAction(t("orderMaintenance"), () => {
    if (orderMaintenance(worldState, item.id, "normal")) { markDirty(true); updatePopulationDisplay(); showToast(t("maintenanceScheduled")); }
  });
  const business = society.businesses.find(entry => entry.facilityObjectId === item.id && entry.operating);
  if (business) addAction(t("requestBusinessLoan"), () => {
    const loan = issueWorldLoan(worldState, "business:" + business.id, Math.max(100000, Math.round((business.capitalCents || 100000) * 0.5)));
    if (loan) { business.capitalCents = (business.capitalCents || 0) + loan.principalCents; markDirty(true); showToast(t("loanApproved")); }
    else showToast(t("loanDenied"));
  });
  if (["school","hospital","clinic","industrial"].includes(item.type)) addAction(t("startResearch"), () => {
    startResearchProject(worldState, item.type + " research", 100, null);
    markDirty(true); showToast(t("researchStarted"));
  });
  const rotate = document.createElement("button");
  rotate.className = "button button-quiet full-button";
  rotate.type = "button";
  rotate.textContent = t("rotateObject");
  rotate.addEventListener("click", rotateSelectedObject);
  host.appendChild(rotate);
  if (item.type !== "road" && item.type !== "park") {
    const interior = document.createElement("button");
    interior.className = "button button-quiet full-button";
    interior.type = "button";
    interior.textContent = interiorView?.objectId === item.id ? t("closeInterior") : t("viewInterior");
    interior.addEventListener("click", () => toggleInteriorView(item));
    host.appendChild(interior);
  }
  const remove = document.createElement("button");
  remove.className = "delete-button";
  remove.type = "button";
  remove.textContent = t("delete");
  remove.addEventListener("click", demolishSelected);
  host.appendChild(remove);
}


function rotateSelectedObject() {
  const item = city.objects.find((object) => object.id === selectedObjectId);
  if (!item) return;
  item.rotation = ((item.rotation || 0) + Math.PI / 2) % (Math.PI * 2);
  item.mesh.rotation.y = item.rotation;
  markDirty(true);
}

function demolishSelected() {
  if (interiorView?.objectId === selectedObjectId) closeInteriorView();
  const index = city.objects.findIndex((item) => item.id === selectedObjectId);
  if (index < 0) return;
  removeCityFacility(citySystems, city.objects[index].id, society);
  removeFacilityFromSimulation(society, city.objects[index].id);
  scene.remove(city.objects[index].mesh);
  disposeObjectMesh(city.objects[index].mesh);
  city.objects.splice(index, 1);
  selectedObjectId = null;
  updateObjectCount();
  renderInspector();
  markDirty(true);
  showToast(t("deleted"));
}

function updateObjectCount() {
  $("#object-count").textContent = `${city.objects.length} ${t("objects")}`;
}

function updatePopulationDisplay() {
  $("#population-value").textContent = getPopulation(society).toLocaleString(language);
  const world = getWorldSummary(worldState);
  $("#land-titles-value").textContent = world.landTitles.toLocaleString(language);
  $("#land-value-value").textContent = money(world.landValue) + "/m²";
  $("#production-value").textContent = money(world.productionValueCents);
  $("#shortages-value").textContent = world.shortages.toLocaleString(language);
  $("#bank-deposits-value").textContent = money(world.bankDepositsCents);
  $("#loans-value").textContent = money(world.loansCents);
  $("#vehicles-value").textContent = world.vehicles.toLocaleString(language);
  $("#vehicle-km-value").textContent = world.vehicleKm.toFixed(1) + " km";
  $("#freight-value").textContent = world.freightTonnes.toFixed(1) + " t";
  $("#utility-edges-value").textContent = world.utilityEdges.toLocaleString(language);
  $("#utility-reliability-value").textContent = Math.round(world.utilityReliability * 100) + "%";
  $("#biodiversity-value").textContent = Math.round(world.biodiversity * 100) + "%";
  $("#carbon-value").textContent = world.carbonTonnes.toFixed(1) + " t";
  $("#cultures-value").textContent = world.cultures.toLocaleString(language);
  $("#organizations-value").textContent = world.organizations.toLocaleString(language);
  $("#incidents-value").textContent = world.incidents.toLocaleString(language);
  $("#legal-cases-value").textContent = world.legalCases.toLocaleString(language);
  $("#literacy-value").textContent = Math.round(world.literacy * 100) + "%";
  $("#research-value").textContent = world.researchPoints.toFixed(1);
  $("#regional-population-value").textContent = world.regionalPopulation.toLocaleString(language);
  $("#regional-agents-value").textContent = world.regionalAgents.toLocaleString(language);
  $("#parcels-value").textContent = world.parcels.toLocaleString(language);
  $("#far-value").textContent = world.floorAreaRatio.toFixed(2);
  $("#city-score-value").textContent = world.score.toLocaleString(language);
  $("#objectives-value").textContent = world.objectives.toLocaleString(language);
  $("#world-alerts-value").textContent = world.alerts.toLocaleString(language);
  const advanced = getAdvancedSummary(advancedState);
  $("#relationships-value").textContent = advanced.relationships.toLocaleString(language);
  $("#cases-value").textContent = advanced.activeCases.toLocaleString(language);
  $("#enrollment-value").textContent = advanced.educationEnrollment.toLocaleString(language);
  $("#attainment-value").textContent = Math.round(advanced.averageAttainment * 100) + "%";
  $("#consumption-value").textContent = money(advanced.dailyConsumptionCents);
  $("#food-risk-value").textContent = Math.round(advanced.foodInsecurity * 100) + "%";
  $("#trips-value").textContent = Math.round(advanced.dailyTrips).toLocaleString(language);
  $("#commute-value").textContent = advanced.averageCommuteKm.toFixed(1) + " km";
  $("#heat-value").textContent = advanced.heatIslandC.toFixed(1) + " °C";
  $("#noise-value").textContent = Math.round(advanced.noiseIndex * 100) + "%";
  $("#green-value").textContent = advanced.greenSpacePerResident.toFixed(1) + " m²";
  $("#road-connectivity-value").textContent = Math.round(advanced.roadConnectivity * 100) + "%";
  $("#turnout-value").textContent = Math.round(advanced.turnout * 100) + "%";
  $("#cohesion-value").textContent = Math.round(advanced.socialCohesion * 100) + "%";
  $("#asset-condition-value").textContent = Math.round(advanced.averageAssetCondition * 100) + "%";
  $("#maintenance-value").textContent = advanced.maintenanceBacklog.toLocaleString(language);
  $("#maintenance-cost-value").textContent = money(advanced.annualMaintenanceEstimateCents);
  $("#police-response-value").textContent = advanced.policeResponseMinutes.toFixed(1) + " min";
  $("#fire-response-value").textContent = advanced.fireResponseMinutes.toFixed(1) + " min";
  $("#household-value").textContent = society.households.length.toLocaleString(language);
  $("#business-value").textContent = society.businesses.filter((business) => business.operating).length.toLocaleString(language);
  $("#employment-value").textContent = society.statistics.employed.toLocaleString(language);
  const summary = getSystemsSummary(citySystems);
  $("#treasury-value").textContent = money(summary.treasuryCents);
  $("#private-capital-value").textContent = money(citySystems.privateCapitalCents);
  $("#budget-value").textContent = money(summary.budgetCents);
  $("#congestion-value").textContent = Math.round(summary.congestion * 100) + "%";
  $("#air-value").textContent = Math.round(summary.airQuality * 100) + "%";
  $("#wellbeing-value").textContent = Math.round(summary.wellbeing * 100) + "%";
  $("#homeless-value").textContent = citySystems.housing.homeless.toLocaleString(language);
  $("#alert-value").textContent = summary.activeAlerts.toLocaleString(language);
  const utilityPercent = (capacity, demand) => demand <= 0 ? 100 : Math.round(Math.min(1, capacity / demand) * 100);
  $("#electricity-value").textContent = utilityPercent(citySystems.utilities.electricityCapacity, citySystems.utilities.electricityDemand) + "%";
  $("#water-value").textContent = utilityPercent(citySystems.utilities.waterCapacity, citySystems.utilities.waterDemand) + "%";
  $("#education-value").textContent = Math.round(citySystems.services.educationCoverage * 100) + "%";
  $("#health-value").textContent = Math.round(citySystems.services.healthCoverage * 100) + "%";
  $("#crime-value").textContent = Math.round(citySystems.society.crimeIndex * 100) + "%";
  $("#unemployment-value").textContent = Math.round(citySystems.society.unemploymentRate * 100) + "%";
  $("#ecosystem-value").textContent = Math.round(citySystems.environment.ecosystemHealth * 100) + "%";
  $("#council-value").textContent = citySystems.government.council.length + " / " + citySystems.government.parties.length;
  $("#technology-value").textContent = citySystems.technologies.length.toLocaleString(language);
  $("#regions-value").textContent = citySystems.world.regions.length.toLocaleString(language);
  $("#court-value").textContent = citySystems.judiciary.cases.filter((item) => item.status === "pending").length.toLocaleString(language);
  $("#referenda-value").textContent = citySystems.government.referenda.length.toLocaleString(language);
  const ordinanceSelect = $("#ordinance-select");
  const previousOrdinance = ordinanceSelect.value;
  ordinanceSelect.replaceChildren();
  const activeOrdinances = citySystems.government.ordinances.filter((item) => item.active);
  if (!activeOrdinances.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = t("noOrdinances");
    ordinanceSelect.appendChild(option);
  } else {
    for (const ordinance of activeOrdinances) {
      const option = document.createElement("option");
      option.value = ordinance.id;
      option.textContent = ordinance.title;
      ordinanceSelect.appendChild(option);
    }
    if (activeOrdinances.some((item) => item.id === previousOrdinance)) ordinanceSelect.value = previousOrdinance;
  }
  $("#welfare-value").textContent = citySystems.welfare.recipients.toLocaleString(language);
  $("#rent-value").textContent = money(citySystems.housing.averageMonthlyRentCents);
  $("#travel-value").textContent = Math.round(citySystems.transport.averageTravelTimeMinutes) + " min";
  $("#temperature-value").textContent = citySystems.environment.temperatureC.toFixed(1) + "°C";
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DB_STORE)) database.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function databaseWrite(snapshot) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(DB_STORE, "readwrite");
    transaction.objectStore(DB_STORE).put(snapshot, CITY_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function databaseRead() {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(DB_STORE, "readonly");
    const request = transaction.objectStore(DB_STORE).get(CITY_KEY);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function snapshotCity() {
  return {
    schemaVersion: APP_VERSION,
    name: city.name,
    createdAt: city.createdAt,
    updatedAt: new Date().toISOString(),
    simulation: {
      date: simulationDate.toISOString(),
      running: simulationRunning,
      speed: simulationSpeed
    },
    objects: city.objects.map(({ id, type, x, y, z, rotation }) => ({ id, type, x, y, z, rotation })),
    terrainEdits: city.terrainEdits,
    society,
    citySystems,
    advancedState,
    worldState
  };
}

function restoreCity(data) {
  if (!data || data.schemaVersion !== APP_VERSION || !Array.isArray(data.objects) || !data.simulation) {
    throw new Error("Unsupported save schema");
  }
  for (const object of data.objects) {
    if (!object || typeof object.id !== "string" || !definitions[object.type]
      || ![object.x, object.y, object.z].every(Number.isFinite)) {
      throw new Error("Invalid object in save");
    }
  }
  society = data.society ? validateSimulationState(data.society) : createSimulationState();
  citySystems = data.citySystems ? validateSystemsState(data.citySystems) : createSystemsState();
  advancedState = data.advancedState ? validateAdvancedState(data.advancedState) : createAdvancedState();
  worldState = data.worldState ? validateWorldState(data.worldState) : createWorldState();
  for (const zone of ["residential", "commercial", "industrial", "public"]) {
    const checkbox = $("#zone-" + zone);
    if (checkbox) checkbox.checked = citySystems.land.zoning[zone] !== false;
  }
  closeInteriorView();
  for (const item of [...city.objects]) {
    scene.remove(item.mesh);
    disposeObjectMesh(item.mesh);
  }
  city.objects = [];
  city.terrainEdits = Array.isArray(data.terrainEdits) ? data.terrainEdits : [];
  rebuildTerrain();
  city.name = typeof data.name === "string" ? data.name : "New";
  city.createdAt = data.createdAt || new Date().toISOString();
  simulationDate = new Date(data.simulation.date);
  if (Number.isNaN(simulationDate.getTime())) simulationDate = new Date("2026-01-01T00:00:00Z");
  simulationRunning = false;
  simulationSpeed = [1, 2, 5, 10].includes(data.simulation.speed) ? data.simulation.speed : 1;
  $("#city-name").value = city.name;
  $("#speed-select").value = String(simulationSpeed);
  $("#pause-button").textContent = t("paused");
  for (const object of data.objects) {
    const definition = definitions[object.type];
    const [width, height, depth] = definition.size;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color: definition.color, roughness: 0.8 })
    );
    mesh.userData.objectId = object.id;
    addVisualDetails(mesh, object.type, definition);
    setConstructionAppearance(mesh, citySystems.construction.some((entry) => entry.objectId === object.id));
    mesh.position.set(object.x, object.y, object.z);
    mesh.rotation.y = Number(object.rotation) || 0;
    mesh.castShadow = object.type !== "road" && object.type !== "park";
    mesh.receiveShadow = true;
    mesh.userData.objectId = object.id;
    scene.add(mesh);
    city.objects.push({ ...object, mesh });
  }
  for (const object of city.objects) {
    let parcel = citySystems.land.parcels.find((entry) => entry.id === object.id);
    if (!parcel) {
      addCityFacility(citySystems, object, definitions[object.type]);
      registerWorldFacility(worldState, citySystems.land.parcels.find(parcel => parcel.id === object.id), object, simulationDate.toISOString());
      activateCityFacility(citySystems, object.id);
      parcel = citySystems.land.parcels.find((entry) => entry.id === object.id);
    }
    if (parcel?.status !== "completed") continue;
    const type = object.type;
    const facility = { id: object.id, type, employment: definitions[type]?.employment, constructionCostCents: definitions[type]?.constructionCostCents };
    if (type === "residential" && !society.households.some((household) => household.homeObjectId === object.id)) {
      addFacilityToSimulation(society, facility, simulationDate);
    } else if ((type === "commercial" || type === "industrial") && !society.businesses.some((business) => business.facilityObjectId === object.id)) {
      addFacilityToSimulation(society, facility, simulationDate);
    } else if (["school", "hospital", "clinic", "power-plant", "solar-farm", "waterworks", "sewage-plant", "waste-facility", "police", "fire-station", "transit", "road"].includes(type)
      && !(society.publicEmployers || []).some((employer) => employer.facilityObjectId === object.id)) {
      addFacilityToSimulation(society, facility, simulationDate);
    }
  }
  selectedObjectId = null;
  updateObjectCount();
  updatePopulationDisplay();
  renderInspector();
  updateClockDisplay();
}

async function saveCity(manual = false) {
  if (saveInProgress) { saveRequested = true; return; }
  saveInProgress = true;
  const revisionAtStart = dirtyRevision;
  $("#save-status").textContent = t("saving");
  const snapshot = snapshotCity();
  let saveSucceeded = false;
  try {
    await databaseWrite(snapshot);
    saveSucceeded = true;
    savedRevision = revisionAtStart;
    if (dirtyRevision === revisionAtStart) {
      $("#save-status").textContent = t("saved");
    } else {
      $("#save-status").textContent = t("notSaved");
    }
    if (manual) showToast(t("saved"));
  } catch (error) {
    console.error(error);
    $("#save-status").textContent = t("saveError");
    if (manual) showToast(t("saveError"));
  } finally {
    saveInProgress = false;
    if (saveSucceeded && (saveRequested || dirtyRevision !== savedRevision)) {
      saveRequested = false;
      queueMicrotask(() => saveCity(false));
    } else if (!saveSucceeded) {
      saveRequested = false;
    }
  }
}

function markDirty(urgent = false) {
  dirtyRevision++;
  $("#save-status").textContent = t("notSaved");
  if (urgent) saveCity(false);
}

function updateClockDisplay() {
  $("#date-value").textContent = simulationDate.toISOString().slice(0, 10);
  $("#pause-button").textContent = simulationRunning ? t("running") : t("paused");
}

function simulationLoop() {
  const now = performance.now();
  const elapsed = Math.min((now - lastTick) / 1000, 5);
  lastTick = now;
  if (simulationRunning) {
    // One simulation day per real hour: 24 simulation seconds per real second.
    const previousDay = simulationDate.toISOString().slice(0, 10);
    simulationDate = new Date(simulationDate.getTime() + elapsed * 24 * simulationSpeed * 1000);
    updateClockDisplay();
    if (simulationDate.toISOString().slice(0, 10) !== previousDay) {
      stepSimulationDay(society, simulationDate, citySystems);
      const completed = stepCitySystems(citySystems, society, city.objects, simulationDate, () => nextSimulationRandom(society));
      stepAdvancedSystems(advancedState, society, citySystems, city.objects, simulationDate, () => nextSimulationRandom(society));
      stepWorldSystems(worldState, society, citySystems, city.objects, simulationDate, () => nextSimulationRandom(society));
      for (const objectId of completed) {
        const object = city.objects.find((entry) => entry.id === objectId);
        if (object) {
          setConstructionAppearance(object.mesh, false);
          addFacilityToSimulation(society, { id: object.id, type: object.type, employment: definitions[object.type].employment, constructionCostCents: definitions[object.type].constructionCostCents }, simulationDate);
        }
      }
      if (completed.length && city.objects.some((object) => object.id === selectedObjectId)) renderInspector();
      updatePopulationDisplay();
      markDirty(false);
    }
  }
  requestAnimationFrame(simulationLoop);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2100);
}

function exportSave() {
  const data = snapshotCity();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = city.name.replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "") || "city";
  anchor.href = url;
  anchor.download = `civitas-${safeName}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast(t("exported"));
}

async function importSave(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!window.confirm(t("importConfirm"))) return;
    restoreCity(data);
    markDirty(true);
    showToast(t("imported"));
  } catch (error) {
    console.error(error);
    showToast(t("invalidFile"));
  }
}


function bindMunicipalControls() {
  $("#budget-proposal").value = String(citySystems.finance.annualBudgetCents / 100);
  $("#tax-rate").value = String((citySystems.finance.taxRates[$("#tax-type").value] ?? 0) * 100);
  $("#mortgage-rate").value = String(citySystems.housing.mortgageRate * 100);
  $("#tax-type").addEventListener("change", () => {
    $("#tax-rate").value = String((citySystems.finance.taxRates[$("#tax-type").value] ?? 0) * 100);
  });
  $("#propose-budget").addEventListener("click", () => {
    const dollars = Number($("#budget-proposal").value);
    if (!Number.isFinite(dollars) || dollars < 100000 || dollars > 1000000000
      || !proposeAnnualBudget(citySystems, Math.round(dollars * 100))) {
      showToast(t("toastBudgetRange"));
      return;
    }
    markDirty(true);
    showToast(t("toastBudgetSubmitted"));
  });
  $("#vote-budget").addEventListener("click", () => {
    const result = voteOnBudget(citySystems);
    if (result.reason === "no-proposal") return showToast(t("toastNoBudgetProposal"));
    markDirty(true);
    showToast(result.passed ? t("toastBudgetApproved") : t("toastBudgetRejected"));
    updatePopulationDisplay();
  });
  $("#apply-mortgage").addEventListener("click", () => {
    const rate = Number($("#mortgage-rate").value);
    if (!Number.isFinite(rate) || rate < 0 || rate > 20) return showToast(t("toastMortgageRange"));
    citySystems.housing.mortgageRate = rate / 100;
    markDirty(true);
    showToast(t("toastMortgageUpdated"));
  });
  $("#apply-tax").addEventListener("click", () => {
    const rate = Number($("#tax-rate").value) / 100;
    if (!Number.isFinite(rate) || !Number.isFinite(Number($("#tax-rate").value)) || !setTaxRate(citySystems, $("#tax-type").value, rate)) {
      showToast(t("toastTaxRange"));
      return;
    }
    markDirty(true);
    showToast(t("toastTaxUpdated"));
  });
  $("#election-system").value = citySystems.government.elections.system;
  $("#council-seats").value = String(citySystems.government.elections.seats);
  $("#election-system").addEventListener("change", () => {
    citySystems.government.elections.system = $("#election-system").value;
    markDirty(true);
  });
  $("#council-seats").addEventListener("change", () => {
    const seats = Number($("#council-seats").value);
    if (!Number.isInteger(seats) || seats < 3 || seats > 25 || seats % 2 === 0) {
      $("#council-seats").value = String(citySystems.government.elections.seats);
      return showToast(t("toastCouncilSeats"));
    }
    citySystems.government.elections.seats = seats;
    markDirty(true);
  });
  $("#schedule-event").addEventListener("click", () => {
    const title = $("#event-title").value.trim();
    const durationDays = Number($("#event-days").value);
    const category = $("#event-category").value;
    if (!title || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30) {
      showToast(t("toastEventInvalid"));
      return;
    }
    if (!scheduleCityEvent(citySystems, { title, category, durationDays })) return showToast(t("toastEventFailed"));
    $("#event-title").value = "";
    markDirty(true);
    showToast(t("toastEventScheduled"));
  });
  $("#submit-petition").addEventListener("click", () => {
    const title = $("#petition-title").value.trim();
    const signatures = Number($("#petition-signatures").value);
    if (!title || !Number.isInteger(signatures) || signatures < 1 || signatures > 10000000) {
      showToast(t("toastPetitionInvalid"));
      return;
    }
    submitPetition(citySystems, { title, signatures });
    $("#petition-title").value = "";
    markDirty(true);
    updatePopulationDisplay();
    showToast(signatures >= 1000 ? t("toastPetitionReferendum") : signatures >= 100 ? t("toastPetitionHearing") : t("toastPetitionSubmitted"));
  });
  $("#review-ordinance").addEventListener("click", () => {
    const id = $("#ordinance-select").value;
    if (!id || !requestJudicialReview(citySystems, id)) return showToast(t("toastSelectOrdinance"));
    markDirty(true);
    updatePopulationDisplay();
    showToast(t("toastReviewRequested"));
  });
  $("#pass-ordinance").addEventListener("click", () => {
    const title = $("#ordinance-title").value.trim();
    if (!title) return showToast(t("toastOrdinanceTitle"));
    passOrdinance(citySystems, { title, category: "land-use" });
    $("#ordinance-title").value = "";
    markDirty(true);
    showToast(t("toastOrdinancePassed"));
  });
  for (const zone of ["residential", "commercial", "industrial", "public"]) {
    const checkbox = $("#zone-" + zone);
    checkbox.checked = citySystems.land.zoning[zone] !== false;
    checkbox.addEventListener("change", () => {
      setZoning(citySystems, zone, checkbox.checked);
      markDirty(true);
    });
  }
  $("#start-project").addEventListener("click", () => {
    const title = $("#project-title").value.trim();
    const dollars = Number($("#project-cost").value);
    const days = Number($("#project-days").value);
    if (!title || !Number.isFinite(dollars) || dollars <= 0 || !Number.isInteger(days) || days < 1 || days > 3650) {
      showToast(t("toastProjectInvalid"));
      return;
    }
    const accepted = commitProject(citySystems, { title, amountCents: Math.round(dollars * 100), durationDays: days, department: "roads" });
    if (!accepted) return showToast(t("toastProjectFunds"));
    $("#project-title").value = "";
    markDirty(true);
    showToast(t("toastProjectAuthorized"));
  });
  const safetyPolicy = $("#policy-building-safety");
  safetyPolicy.checked = citySystems.policies.find((item) => item.id === "building-safety-code")?.enabled !== false;
  safetyPolicy.addEventListener("change", () => {
    setPolicy(citySystems, "building-safety-code", safetyPolicy.checked);
    markDirty(true);
  });
  $("#research-tech").addEventListener("click", () => {
    const id = $("#technology-select").value;
    if (!researchTechnology(citySystems, id)) return showToast(t("toastResearchUnavailable"));
    markDirty(true);
    updatePopulationDisplay();
    showToast(t("toastResearchComplete"));
  });
  $("#create-party").addEventListener("click", () => {
    const name = $("#party-name").value.trim();
    if (!name) return showToast(t("toastPartyName"));
    const platform = [
      ["public-services", "platform-public-services"],
      ["low-tax", "platform-low-tax"],
      ["environment", "platform-environment"],
      ["balanced-budget", "platform-balanced-budget"]
    ].filter(([, id]) => $("#" + id).checked).map(([tag]) => tag);
    addPoliticalParty(citySystems, name, platform);
    for (const id of ["platform-public-services", "platform-low-tax", "platform-environment", "platform-balanced-budget"]) $("#" + id).checked = false;
    $("#party-name").value = "";
    markDirty(true);
    showToast(t("toastPartyCreated"));
  });
}

function bindUI() {
  document.querySelectorAll(".panel-heading").forEach((heading, index) => {
    const panel = heading.closest(".panel");
    if (!panel) return;
    heading.setAttribute("role", "button");
    heading.setAttribute("tabindex", "0");
    heading.setAttribute("aria-expanded", String(!panel.classList.contains("collapsed")));
    heading.setAttribute("aria-controls", panel.id || `panel-content-${index}`);
    if (!panel.id) panel.id = `panel-content-${index}`;
    const toggle = () => {
      const collapsed = panel.classList.toggle("collapsed");
      heading.setAttribute("aria-expanded", String(!collapsed));
    };
    heading.addEventListener("click", toggle);
    heading.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
  });
  $("#tool-grid").addEventListener("click", (event) => {
    const button = event.target.closest(".tool-button");
    if (button) setTool(button.dataset.tool);
  });
  $("#save-button").addEventListener("click", () => saveCity(true));
  $("#export-button").addEventListener("click", exportSave);
  $("#import-input").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) importSave(file);
    event.target.value = "";
  });
  $("#language-select").addEventListener("change", async (event) => {
    const code = supportedLanguages.includes(event.target.value) ? event.target.value : "en";
    localStorage.setItem("civitas-language", code);
    await loadLocale(code);
  });
  $("#city-name").addEventListener("change", (event) => {
    const value = event.target.value.trim();
    if (!/^[A-Za-z][A-Za-z' -]{0,47}$/.test(value)) {
      event.target.value = city.name;
      showToast(t("nameRequired"));
      return;
    }
    city.name = value;
    markDirty(true);
  });
  $("#pause-button").addEventListener("click", () => {
    simulationRunning = !simulationRunning;
    lastTick = performance.now();
    updateClockDisplay();
    markDirty(true);
  });
  $("#speed-select").addEventListener("change", (event) => {
    simulationSpeed = Number(event.target.value);
    markDirty(true);
  });
  window.addEventListener("beforeunload", (event) => {
    if (dirtyRevision !== savedRevision) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && dirtyRevision !== savedRevision) saveCity(false);
  });
}

async function init() {
  initScene();
  bindUI();
  const preferred = (navigator.language || "en").slice(0, 2).toLowerCase();
  const storedLanguage = localStorage.getItem("civitas-language");
  const initialLanguage = supportedLanguages.includes(storedLanguage)
    ? storedLanguage
    : (supportedLanguages.includes(preferred) ? preferred : "en");
  $("#language-select").value = initialLanguage;
  try {
    await loadLocale(initialLanguage);
  } catch (error) {
    console.error(error);
    await loadLocale("en");
  }
  await loadFacilityDefinitions();
  await loadSimulationCatalogs();
  renderBuildTools();
  $("#tool-note").textContent = toolHint(activeTool);
  try {
    db = await openDatabase();
    const saved = await databaseRead();
    if (saved) {
      restoreCity(saved);
      dirtyRevision = 0;
      savedRevision = 0;
      $("#save-status").textContent = t("saved");
    }
  } catch (error) {
    console.error("Local database unavailable:", error);
    $("#save-status").textContent = t("saveError");
    $("#save-button").disabled = true;
    $("#save-button").title = "IndexedDB is unavailable in this browser context.";
  }
  updateObjectCount();
  updatePopulationDisplay();
  updateClockDisplay();
  bindMunicipalControls();
  setInterval(() => {
    if (!db) return;
    if (simulationRunning && dirtyRevision === savedRevision) markDirty(false);
    if (dirtyRevision !== savedRevision) saveCity(false);
  }, 5 * 60 * 1000);
  simulationLoop();
}

init().catch((error) => {
  console.error(error);
  $("#viewport").textContent = "Civitas could not initialize. Check that WebGL is enabled and the Three.js CDN is reachable.";
});