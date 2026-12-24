const DAY = 86400000;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a,b) => Math.hypot((a.x||0)-(b.x||0),(a.z||0)-(b.z||0));
const id = (prefix, n) => prefix + "-" + n;

export function createWorldState() {
  return {
    version: 1, sequence: 1, lastDate: "2026-01-01T00:00:00.000Z",
    property: { titles: [], leases: [], transactions: [], marketIndex: 1, averageLandValueCentsPerM2: 1200 },
    supply: { chains: [], shipments: [], shortages: [], priceIndex: 1, productionValueCents: 0, tradeBalanceCents: 0 },
    banking: { loans: [], depositsCents: 0, outstandingCents: 0, defaults: 0, baseRate: 0.045, creditTightness: 0.25 },
    transport: { vehicles: [], pedestrians: [], freight: [], routeGraph: [], dailyVehicleKm: 0, dailyFreightTonnes: 0, averageDelayMinutes: 0, modeShares: { walk: 0.3, transit: 0.25, private: 0.35, cycle: 0.1 } },
    utilities: { nodes: [], edges: [], flows: [], reliability: { electricity: 1, water: 1, sewage: 1, data: 1 }, undergroundAssets: [] },
    ecology: { watersheds: [], rivers: [], habitats: [], species: [], pollutionSources: [], disasters: [], carbonTonnes: 0, biodiversityIndex: 0.75, floodDamageCents: 0 },
    society: { cultures: [], organizations: [], incidents: [], legalCases: [], publicTrust: 0.6, communityParticipation: 0.2, inequalityIndex: 0.25 },
    education: { institutions: [], researchProjects: [], literacy: 0.8, researchPoints: 0 },
    outside: { agents: [], regions: [], tradeRoutes: [], migrationFlows: [], aggregatePopulation: 0, lodBands: [50, 250, 1000, 5000] },
    planning: { parcels: [], plans: [], permits: [], buildingFloors: [], undergroundLevels: 2, floorAreaRatio: 0, maintenanceOrders: [] },
    player: { objectives: [], achievements: [], alerts: [], score: 0, lastReport: null },
    history: []
  };
}

export function validateWorldState(state) {
  if (!state || typeof state !== "object") throw new Error("Invalid world simulation state");
  const defaults = createWorldState();
  for (const [key, value] of Object.entries(defaults)) if (state[key] === undefined) state[key] = value;
  for (const key of ["property","supply","banking","transport","utilities","ecology","society","education","outside","planning","player"]) state[key] = { ...defaults[key], ...(state[key] || {}) };
  for (const [key, value] of Object.entries(defaults)) if (Array.isArray(value) && !Array.isArray(state[key])) state[key] = [];
  for (const [parent, child] of [["property","titles"],["property","leases"],["property","transactions"],["supply","chains"],["supply","shipments"],["supply","shortages"],["banking","loans"],["transport","vehicles"],["transport","pedestrians"],["transport","freight"],["transport","routeGraph"],["utilities","nodes"],["utilities","edges"],["utilities","flows"],["utilities","undergroundAssets"],["ecology","watersheds"],["ecology","rivers"],["ecology","habitats"],["ecology","species"],["ecology","pollutionSources"],["ecology","disasters"],["society","cultures"],["society","organizations"],["society","incidents"],["society","legalCases"],["education","institutions"],["education","researchProjects"],["outside","agents"],["outside","regions"],["outside","tradeRoutes"],["outside","migrationFlows"],["planning","parcels"],["planning","plans"],["planning","permits"],["planning","buildingFloors"],["planning","maintenanceOrders"],["player","objectives"],["player","achievements"],["player","alerts"]]) if (!Array.isArray(state[parent][child])) state[parent][child] = [];
  state.sequence = Number.isInteger(state.sequence) && state.sequence > 0 ? state.sequence : 1;
  state.transport.modeShares = { ...defaults.transport.modeShares, ...(state.transport.modeShares || {}) };
  state.utilities.reliability = { ...defaults.utilities.reliability, ...(state.utilities.reliability || {}) };
  return state;
}

export function createSpatialIndex(objects, cellSize = 100) {
  const cells = new Map();
  for (const object of objects) {
    const key = Math.floor(object.x/cellSize)+":"+Math.floor(object.z/cellSize);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(object);
  }
  return {
    cellSize, cells,
    query(x,z,radius=100) {
      const out = [], minX=Math.floor((x-radius)/cellSize), maxX=Math.floor((x+radius)/cellSize), minZ=Math.floor((z-radius)/cellSize), maxZ=Math.floor((z+radius)/cellSize);
      for(let ix=minX;ix<=maxX;ix++) for(let iz=minZ;iz<=maxZ;iz++) for(const item of cells.get(ix+":"+iz)||[]) if(Math.hypot(item.x-x,item.z-z)<=radius) out.push(item);
      return out;
    }
  };
}

function buildRoadGraph(roads, connectionDistance = 16) {
  const graph = new Map(roads.map(road => [road.id, []]));
  const index = createSpatialIndex(roads, 100);
  for (const road of roads) {
    for (const neighbor of index.query(road.x, road.z, connectionDistance)) {
      if (neighbor.id === road.id) continue;
      const length = distance(road, neighbor);
      graph.get(road.id).push({ id: neighbor.id, length });
    }
  }
  return graph;
}

function nearestRoad(graph, roads, point, maxDistance = 45) {
  let nearest = null, best = maxDistance;
  for (const road of roads) {
    const d = distance(road, point);
    if (d < best) { best = d; nearest = road; }
  }
  return nearest ? { road: nearest, accessDistance: best } : null;
}

export function findRoadRoute(roads, start, end, connectionDistance = 16, graphOverride = null) {
  if (!start || !end || !roads.length) return null;
  const graph = graphOverride || buildRoadGraph(roads, connectionDistance);
  const origin = nearestRoad(graph, roads, start);
  const destination = nearestRoad(graph, roads, end);
  if (!origin || !destination) return null;
  if (origin.road.id === destination.road.id) {
    return { roadIds: [origin.road.id], distance: origin.accessDistance + destination.accessDistance, connected: true };
  }
  const distances = new Map(roads.map(road => [road.id, Infinity]));
  const previous = new Map();
  const pending = new Set(roads.map(road => road.id));
  distances.set(origin.road.id, origin.accessDistance);
  while (pending.size) {
    let current = null, best = Infinity;
    for (const candidate of pending) {
      const value = distances.get(candidate);
      if (value < best) { best = value; current = candidate; }
    }
    if (current === null || !Number.isFinite(best)) break;
    pending.delete(current);
    if (current === destination.road.id) break;
    for (const edge of graph.get(current) || []) {
      if (!pending.has(edge.id)) continue;
      const next = best + edge.length;
      if (next < distances.get(edge.id)) {
        distances.set(edge.id, next);
        previous.set(edge.id, current);
      }
    }
  }
  if (!Number.isFinite(distances.get(destination.road.id))) return null;
  const route = [];
  let cursor = destination.road.id;
  while (cursor !== undefined) {
    route.unshift(cursor);
    cursor = previous.get(cursor);
  }
  return { roadIds: route, distance: distances.get(destination.road.id) + destination.accessDistance, connected: true };
}

export function subdivideLandParcel(world, parcelId, count = 2) {
  const parcel = world.planning.parcels.find(p => p.id === parcelId);
  if (!parcel || !Number.isInteger(count) || count < 2 || count > 16) return [];
  const children = [];
  const columns = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count/columns);
  for(let i=0;i<count;i++) {
    const col=i%columns,row=Math.floor(i/columns);
    children.push({ ...parcel, id: id("lot",world.sequence++), parentId: parcelId,
      x: parcel.x-parcel.width/2+(col+0.5)*parcel.width/columns,
      z: parcel.z-parcel.depth/2+(row+0.5)*parcel.depth/rows,
      width: parcel.width/columns, depth: parcel.depth/rows, area: parcel.width*parcel.depth/count,
      titleHolder: parcel.titleHolder || "municipality", status: "vacant-lot" });
  }
  parcel.status="subdivided"; parcel.children=children.map(c=>c.id);
  world.planning.parcels.push(...children);
  return children;
}

export function transferProperty(world, propertyId, buyer, priceCents, date) {
  const title=world.property.titles.find(t=>t.propertyId===propertyId);
  if(!title || !buyer || !Number.isSafeInteger(priceCents) || priceCents<0 || title.owner===buyer) return false;
  const seller=title.owner; title.owner=buyer; title.lastTransfer=date; title.valueCents=priceCents;
  world.property.transactions.push({id:id("sale",world.sequence++),propertyId,seller,buyer,priceCents,date});
  world.property.marketIndex=clamp(world.property.marketIndex+(priceCents/Math.max(1,title.valueCents)-1)*0.01,0.5,2.5);
  return true;
}

export function issueWorldLoan(world, borrower, principalCents, annualRate = world.banking.baseRate, termDays = 3650) {
  if(!borrower || !Number.isSafeInteger(principalCents) || principalCents<=0 || principalCents>50000000000) return null;
  const exposure=world.banking.outstandingCents;
  const creditLimit=Math.max(1000000,world.banking.depositsCents*(1-world.banking.creditTightness)*0.85+50000000);
  if(exposure+principalCents>creditLimit) return null;
  const loan={id:id("loan",world.sequence++),borrower,principalCents,balanceCents:principalCents,annualRate:clamp(annualRate,0,0.4),termDays,daysRemaining:termDays,status:"performing"};
  world.banking.loans.push(loan);world.banking.outstandingCents+=principalCents;return loan;
}

function ensureProperty(world, citySystems, objects, date) {
  const known=new Set(world.property.titles.map(t=>t.propertyId));
  for(const parcel of citySystems.land.parcels) {
    if(known.has(parcel.id)) continue;
    const title={propertyId:parcel.id,owner:parcel.owner==="municipality"?"municipality":parcel.owner==="corporate"?"corporate":"private",valueCents:parcel.assessedValueCents||0,createdAt:date,lastTransfer:null};
    world.property.titles.push(title);
    const object=objects.find(o=>o.id===parcel.id);
    if(object) world.planning.parcels.push({id:object.id,x:object.x,z:object.z,width:parcel.width||20,depth:parcel.depth||20,area:(parcel.width||20)*(parcel.depth||20),zone:parcel.zone,height:0,floorArea:0,titleHolder:title.owner,underground:false,status:parcel.status});
  }
  for(const household of world._households||[]) void household;
}

function updateProperty(world, society, citySystems, date, random) {
  const residents=society.households.length;
  const demand=clamp(residents/Math.max(1,citySystems.housing.units),0.1,1.8);
  world.property.marketIndex=clamp(world.property.marketIndex*0.985+(demand*0.015),0.5,2.5);
  world.property.averageLandValueCentsPerM2=Math.round(1200*world.property.marketIndex);
  for(const household of society.households) {
    if(!household.homeObjectId) continue;
    const title=world.property.titles.find(t=>t.propertyId===household.homeObjectId);
    if(!title) continue;
    if(household.tenure==="owner" && !household.mortgageBalanceCents && random()<0.00002) title.owner="private";
    if(household.tenure==="renter") {
      const rent=Math.round(citySystems.housing.averageMonthlyRentCents/30.437*world.property.marketIndex);
      household.dailyRentCents=rent;
      household.rentArrearsCents=Math.max(0,(household.rentArrearsCents||0)+(household.disposableIncomeCents||0)<rent? (household.rentArrearsCents||0)+rent: Math.max(0,(household.rentArrearsCents||0)-rent*0.5));
    }
  }
  world.property.leases=world.property.leases.filter(l=>new Date(l.endsAt).getTime()>new Date(date).getTime());
}

function updateSupplyChain(world, society, citySystems, random) {
  const businesses=society.businesses.filter(b=>b.operating);
  const totalDemand=Math.max(1,businesses.length*20+society.households.length*3);
  let production=0,shortages=[];
  const available=new Map();
  for(const business of businesses) {
    const sector=business.sector;
    const raw=business.inventory?.rawMaterials ?? 100;
    const inputs=sector==="industrial"?{rawMaterials:0.9,electricity:0.25,water:0.08,transport:0.12}:{food:0.2,electricity:0.08,water:0.03,transport:0.04};
    const electricityFactor=citySystems.utilities.electricityDemand>0?clamp(citySystems.utilities.electricityCapacity/citySystems.utilities.electricityDemand,0,1):1;
    const waterFactor=citySystems.utilities.waterDemand>0?clamp(citySystems.utilities.waterCapacity/citySystems.utilities.waterDemand,0,1):1;
    const supplyFactor=clamp(raw/100,0.05,1)*electricityFactor*waterFactor;
    const output=Math.max(0,(business.outputPerDay||1)*supplyFactor);
    business.outputPerDay=output;
    business.inventory??={rawMaterials:100,finishedGoods:20};
    business.inventory.rawMaterials=Math.max(0,raw-output*inputs.rawMaterials);
    business.inventory.finishedGoods=Math.min(10000,(business.inventory.finishedGoods||0)+output);
    const sold=Math.min(business.inventory.finishedGoods,Math.max(0,1.5+random()*3));
    business.inventory.finishedGoods-=sold;
    business.dailyUnitsSold=sold;
    production+=output*(business.priceCents||10000);
    for(const [resource,amount] of Object.entries(inputs)) available.set(resource,(available.get(resource)||0)+amount);
    if(supplyFactor<0.65)shortages.push({businessId:business.id,sector,availability:supplyFactor});
  }
  world.supply.productionValueCents=Math.round(production);
  world.supply.shortages=shortages;
  world.supply.priceIndex=clamp(0.98+shortages.length/Math.max(1,businesses.length)*0.5,0.65,3);
  world.supply.chains=businesses.map(b=>({businessId:b.id,sector:b.sector,inputs:["materials","energy","water","transport"],output:b.outputPerDay||0,inventory:b.inventory?.finishedGoods||0}));
  world.supply.tradeBalanceCents=citySystems.world.exportsCents-citySystems.world.importsCents;
  citySystems.markets.resourceAvailability=clamp(1-shortages.length/Math.max(1,businesses.length),0,1);
  citySystems.markets.priceIndex=world.supply.priceIndex;
}

function updateBanking(world, society, citySystems, random) {
  const deposits=society.households.reduce((s,h)=>s+Math.max(0,h.savingsCents||0),0)+society.businesses.reduce((s,b)=>s+Math.max(0,b.capitalCents||0),0);
  world.banking.depositsCents=deposits;
  world.banking.creditTightness=clamp(0.15+citySystems.society.unemploymentRate*0.7+citySystems.society.crimeIndex*0.2,0.1,0.9);
  for(const loan of world.banking.loans.filter(l=>l.status==="performing")) {
    const payment=Math.min(loan.balanceCents,Math.round(loan.balanceCents*loan.annualRate/365.2425));
    loan.balanceCents-=payment;loan.daysRemaining--;
    if(loan.daysRemaining<=0||loan.balanceCents<=0){loan.status="repaid";world.banking.outstandingCents=Math.max(0,world.banking.outstandingCents-loan.principalCents);}
    else if(random()<0.00001+citySystems.society.unemploymentRate*0.0001){loan.status="default";world.banking.defaults++;world.banking.outstandingCents=Math.max(0,world.banking.outstandingCents-loan.balanceCents);}
  }
  world.banking.loans=world.banking.loans.filter(l=>l.status!=="repaid"&&l.status!=="default");
  citySystems.banking.depositsCents=deposits;
  citySystems.banking.loansCents=world.banking.outstandingCents;
  citySystems.banking.creditAvailableCents=Math.max(0,Math.round(deposits*(1-world.banking.creditTightness)-world.banking.outstandingCents));
}

function updateMobility(world, society, objects, citySystems, date, random) {
  const residents=society.people.filter(p=>p.alive&&p.resident!==false);
  const businesses=society.businesses.filter(b=>b.operating);
  const roads=objects.filter(o=>o.type==="road");
  const stations=objects.filter(o=>o.type==="transit");
  const graph=buildRoadGraph(roads);
  world.transport.routeGraph=roads.map(road=>({id:road.id,neighbors:(graph.get(road.id)||[]).map(edge=>edge.id)}));
  const active=Math.min(2500,Math.ceil(residents.length*0.12));
  const ids=new Set(residents.map(p=>p.id));
  world.transport.vehicles=world.transport.vehicles.filter(v=>ids.has(v.personId));
  while(world.transport.vehicles.length<active) {
    const person=residents[world.transport.vehicles.length%Math.max(1,residents.length)];
    if(!person)break;
    world.transport.vehicles.push({id:id("vehicle",world.sequence++),personId:person.id,mode:random()<0.65?"private":"cycle",x:0,z:0,tripKm:0,delayMinutes:0});
  }
  let km=0,delay=0;
  const routeCache=new Map();
  for(const vehicle of world.transport.vehicles) {
    const person=residents.find(p=>p.id===vehicle.personId);
    const household=society.households.find(h=>h.id===person?.householdId);
    const home=objects.find(o=>o.id===household?.homeObjectId);
    const employer=[...society.businesses,...(society.publicEmployers||[])].find(e=>e.id===person?.employerId);
    const work=objects.find(o=>o.id===employer?.facilityObjectId);
    if(home&&work){
      vehicle.x=home.x;vehicle.z=home.z;
      const routeKey=home.id+":"+work.id;
      if(!routeCache.has(routeKey))routeCache.set(routeKey,findRoadRoute(roads,home,work,16,graph));
      const route=routeCache.get(routeKey);
      vehicle.routeRoadIds=route?.roadIds||[];
      vehicle.routeConnected=Boolean(route);
      vehicle.tripKm=(route?.distance??distance(home,work))/1000;
    } else {
      vehicle.routeRoadIds=[];
      vehicle.routeConnected=false;
      vehicle.tripKm=0;
    }
    const routePenalty=vehicle.routeConnected?0:Math.min(35,vehicle.tripKm*2);
    vehicle.delayMinutes=clamp(citySystems.transport.congestion*22+Math.max(0,vehicle.tripKm-5)*0.8+routePenalty,0,90);
    km+=vehicle.tripKm*2;delay+=vehicle.delayMinutes;
  }
  world.transport.dailyVehicleKm=km;
  world.transport.averageDelayMinutes=world.transport.vehicles.length?delay/world.transport.vehicles.length:0;
  world.transport.dailyFreightTonnes=businesses.reduce((sum,b)=>sum+Math.max(0,b.dailyUnitsSold||0)*0.08,0);
  world.transport.freight=businesses.map(b=>({businessId:b.id,tonnes:Math.max(0,b.dailyUnitsSold||0)*0.08,origin:b.facilityObjectId,destination:"local-market",status:"delivered"}));
  world.transport.modeShares={walk:0.3,transit:stations.length?0.25:0,private:world.transport.vehicles.length?0.35:0,cycle:0.1};
  citySystems.transport.freightDemand=world.transport.dailyFreightTonnes;
}

function updateUtilityNetworks(world, objects, citySystems) {
  const facilities=objects.filter(o=>["power-plant","solar-farm","waterworks","sewage-plant","waste-facility"].includes(o.type));
  const types={electricity:["power-plant","solar-farm"],water:["waterworks"],sewage:["sewage-plant"],waste:["waste-facility"]};
  world.utilities.nodes=facilities.map(f=>({id:f.id,type:f.type,x:f.x,z:f.z,underground:true}));
  world.utilities.edges=[];
  for(const [kind,ids] of Object.entries(types)) {
    const nodes=facilities.filter(f=>ids.includes(f.type));
    for(let i=1;i<nodes.length;i++)world.utilities.edges.push({id:id("pipe",world.sequence++),kind,from:nodes[i-1].id,to:nodes[i].id,length:distance(nodes[i-1],nodes[i]),capacity:Math.max(1,citySystems.utilities[kind==="electricity"?"electricityCapacity":kind==="water"?"waterCapacity":kind==="sewage"?"sewageCapacity":"wasteCapacity"]||1),underground:true});
  }
  world.utilities.flows=world.utilities.edges.map(e=>({...e,flow:Math.min(e.capacity,1),loss:Math.min(0.2,e.length*0.0001)}));
  for(const kind of Object.keys(world.utilities.reliability)) {
    const capacity=kind==="electricity"?citySystems.utilities.electricityCapacity:kind==="water"?citySystems.utilities.waterCapacity:kind==="sewage"?citySystems.utilities.sewageCapacity:citySystems.utilities.wasteCapacity;
    const demand=kind==="electricity"?citySystems.utilities.electricityDemand:kind==="water"?citySystems.utilities.waterDemand:kind==="sewage"?citySystems.utilities.sewageDemand:citySystems.utilities.wasteGenerated;
    world.utilities.reliability[kind]=demand>0?clamp(capacity/demand,0,1):1;
  }
  world.utilities.undergroundAssets=facilities.map(f=>({facilityId:f.id,depth:2+(f.type==="waterworks"?2:0),networkType:f.type,condition:1}));
}

function updateEcology(world, citySystems, objects, date, random) {
  const env=citySystems.environment;
  const precipitation=env.precipitationMm||0;
  env.soilMoisture=clamp((env.soilMoisture||0.5)+precipitation*0.0005-(env.temperatureC>25?0.008:0.002),0.05,1);
  env.groundwater=clamp((env.groundwater||0.5)+precipitation*0.00015-(citySystems.utilities.waterDemand*0.0000001),0.02,1);
  env.riverFlow=clamp((env.riverFlow||0.5)*0.97+precipitation*0.0002+env.groundwater*0.03,0.02,1.5);
  env.floodRisk=clamp(0.01+env.riverFlow*0.16+precipitation*0.002+Math.max(0,0.4-env.soilMoisture)*0.1,0,1);
  env.landslideRisk=clamp((1-env.soilQuality)*0.15+env.soilMoisture*0.1+env.floodRisk*0.2,0,1);
  env.ecosystemHealth=clamp(env.ecosystemHealth+(env.vegetation-env.pollution)*0.0005,0,1);
  const parks=objects.filter(o=>o.type==="park");
  world.ecology.watersheds=[{id:"urban-catchment",areaKm2:Math.max(0.1,objects.length*0.002),runoff:precipitation*env.floodRisk,groundwater:env.groundwater}];
  world.ecology.rivers=[{id:"main-river",flow:env.riverFlow,waterQuality:env.waterQuality,floodStage:env.floodRisk>0.7?"high":"normal"}];
  world.ecology.habitats=[{id:"urban-green",areaM2:parks.length*1000,quality:env.ecosystemHealth}];
  world.ecology.biodiversityIndex=clamp(env.ecosystemHealth*0.65+env.vegetation*0.35,0,1);
  world.ecology.carbonTonnes=Math.max(0,objects.filter(o=>["industrial","commercial"].includes(o.type)).length*0.35+citySystems.transport.dailyTrips*0.001-parks.length*0.12);
  if(random()<env.floodRisk*0.0002) {
    const event={id:id("hazard",world.sequence++),type:"flood",date, severity:clamp(env.floodRisk+random()*0.2,0,1),damageCents:Math.round(env.floodRisk*10000000)};
    world.ecology.disasters.push(event);world.ecology.floodDamageCents+=event.damageCents;
    world.player.alerts.push({date,type:"flood-risk",severity:event.severity,message:"Flood event recorded"});
  }
  if(world.ecology.disasters.length>100)world.ecology.disasters.splice(0,world.ecology.disasters.length-100);
}

function updateSociety(world, society, citySystems, date, random) {
  const people=society.people.filter(p=>p.alive&&p.resident!==false);
  const cultures=new Map();
  for(const p of people){const culture=p.cultureId||"local";cultures.set(culture,(cultures.get(culture)||0)+1);}
  world.society.cultures=[...cultures].map(([cultureId,population])=>({cultureId,population,share:population/Math.max(1,people.length)}));
  const organizations=new Map();
  for(const relation of world.society.organizations)organizations.set(relation.id,relation);
  for(const p of people) if(p.personality?.sociability>0.75 && random()<0.0001 && organizations.size<Math.max(1,Math.floor(people.length/20))) {
    const org={id:id("association",world.sequence++),name:"Community Association "+world.sequence,founderId:p.id,members:[p.id],type:"neighborhood",foundedAt:date};
    world.society.organizations.push(org);organizations.set(org.id,org);
  }
  const incidents=[];
  for(const p of people) {
    p.crimeRisk??=clamp((1-(p.health||0.8))*0.1+(p.personality?.conscientiousness<0.2?0.04:0),0,0.2);
    const risk=p.crimeRisk*(1+citySystems.society.unemploymentRate*1.8+citySystems.society.inequality*0.7)*(1-world.society.publicTrust*0.2);
    if(random()<risk/365.2425) {
      const incident={id:id("incident",world.sequence++),personId:p.id,type:"property-offence",date,status:"reported"};
      incidents.push(incident);world.society.incidents.push(incident);
      citySystems.justice.reportedIncidents++;
      if(random()<citySystems.justice.responseRate)world.society.legalCases.push({id:id("case",world.sequence++),incidentId:incident.id,personId:p.id,status:"pending",filedAt:date,evidence:clamp(0.35+citySystems.services.safetyCoverage*0.5,0,1)});
    }
  }
  const capacity=Math.max(1,citySystems.justice.courtCapacityPerDay);
  const resolved=world.society.legalCases.filter(c=>c.status==="pending").slice(0,capacity);
  for(const legalCase of resolved){legalCase.status="resolved";legalCase.resolvedAt=date;legalCase.outcome=legalCase.evidence>0.65?"substantiated":"insufficient-evidence";citySystems.justice.casesResolved++;}
  world.society.publicTrust=clamp(world.society.publicTrust+(citySystems.society.wellbeing-0.5)*0.0005-citySystems.society.crimeIndex*0.0002,0,1);
  world.society.inequalityIndex=citySystems.society.inequality;
  if(world.society.incidents.length>10000)world.society.incidents.splice(0,world.society.incidents.length-10000);
}

function updateEducationResearch(world, society, citySystems, date) {
  const graduates=society.people.filter(p=>p.alive&&p.resident!==false&&p.education==="higher").length;
  world.education.literacy=clamp(0.5+graduates/Math.max(1,society.people.length)*0.45,0,1);
  world.education.researchPoints+=Math.max(0,graduates*0.0002+citySystems.services.schoolSeats*0.0001);
  for(const project of world.education.researchProjects) {
    if(project.status!=="active")continue;
    project.progress=clamp(project.progress+world.education.researchPoints/Math.max(1,project.cost),0,1);
    if(project.progress>=1){project.status="completed";project.completedAt=date;if(project.unlock)citySystems.technologies=[...new Set([...citySystems.technologies,project.unlock])];}
  }
}

function updateOutsideWorld(world, citySystems, date, random) {
  world.outside.regions=citySystems.world.regions.map(region=>{
    const distanceKm=Math.max(0,region.distanceKm||0);
    const fidelity=clamp(1/(1+Math.pow(distanceKm/100,1.35)),0.005,1);
    const old=world.outside.regions.find(r=>r.id===region.id);
    const population=Math.max(0,Math.round((old?.population??region.population)*(1+(random()-0.49)*0.0002*fidelity)));
    const sampleCount=Math.min(500,Math.max(1,Math.round(Math.log10(Math.max(10,population))*fidelity*8)));
    return {...region,fidelity,population,sampleCount,employmentRate:clamp((old?.employmentRate??0.94)+(random()-0.5)*0.001*fidelity,0.5,0.99),priceIndex:clamp((old?.priceIndex??1)*(1+(random()-0.5)*0.001*fidelity),0.5,3)};
  });
  const agents=[];
  for(const region of world.outside.regions) {
    const previous=world.outside.agents.filter(a=>a.regionId===region.id);
    for(let i=0;i<region.sampleCount;i++) {
      const prior=previous[i];
      agents.push(prior?{...prior,age:clamp(prior.age+1/365.2425,0,110),savingsCents:Math.max(0,prior.savingsCents+(prior.incomeCents||0)/30.437-(prior.consumptionCents||0)/30.437)}:
        {id:id("regional-person",world.sequence++),regionId:region.id,age:18+random()*55,employed:random()<region.employmentRate,incomeCents:180000+Math.round(random()*220000),savingsCents:Math.round(random()*1000000),consumptionCents:200000+Math.round(random()*100000)});
    }
  }
  world.outside.agents=agents;
  world.outside.aggregatePopulation=world.outside.regions.reduce((sum,r)=>sum+r.population,0);
  world.outside.migrationFlows=world.outside.regions.map(r=>({regionId:r.id,inflow:Math.round(r.population*citySystems.world.migrationPressure*0.000002*r.fidelity),outflow:Math.round(r.population*0.000001*r.fidelity)}));
  world.outside.tradeRoutes=world.outside.regions.map(r=>({regionId:r.id,distanceKm:r.distanceKm,capacity:Math.max(1,Math.round(r.population*r.fidelity*0.00001)),costMultiplier:1+Math.log1p(r.distanceKm)/10}));
  citySystems.world.regions=world.outside.regions.map(r=>({...citySystems.world.regions.find(x=>x.id===r.id),population:r.population,fidelity:r.fidelity,economicIndex:r.priceIndex}));
}

function updatePlanning(world, citySystems, objects) {
  const known=new Set(world.planning.parcels.map(p=>p.id));
  for(const parcel of citySystems.land.parcels) {
    if(known.has(parcel.id))continue;
    const object=objects.find(o=>o.id===parcel.id);
    if(!object)continue;
    world.planning.parcels.push({id:parcel.id,x:object.x,z:object.z,width:parcel.width||20,depth:parcel.depth||20,area:(parcel.width||20)*(parcel.depth||20),zone:parcel.zone,owner:parcel.owner,floorArea:parcel.floorArea||0,height:0,underground:false,status:parcel.status});
  }
  const total=world.planning.parcels.filter(p=>p.status!=="subdivided").reduce((s,p)=>s+p.area,0);
  const built=world.planning.parcels.reduce((s,p)=>s+(p.floorArea||0),0);
  world.planning.floorAreaRatio=total?built/total:0;
  world.planning.buildingFloors=objects.filter(o=>!["road","park"].includes(o.type)).map(o=>({objectId:o.id,floors:Math.max(1,Math.round((o.height||10)/3.2)),undergroundFloors:world.planning.parcels.find(p=>p.id===o.id)?.underground?world.planning.undergroundLevels:0}));
}

function updatePlayer(world, citySystems, society, date) {
  const population=society.people.filter(p=>p.alive&&p.resident!==false).length;
  const goals=[
    {id:"population-100",label:"Reach 100 residents",progress:clamp(population/100,0,1)},
    {id:"business-10",label:"Establish 10 operating businesses",progress:clamp(society.businesses.filter(b=>b.operating).length/10,0,1)},
    {id:"utility-stability",label:"Maintain utility reliability above 90%",progress:clamp(Math.min(...Object.values(world.utilities.reliability))/0.9,0,1)},
    {id:"ecology-70",label:"Maintain ecosystem health above 70%",progress:clamp(citySystems.environment.ecosystemHealth/0.7,0,1)}
  ];
  world.player.objectives=goals.map(g=>({...g,completed:g.progress>=1}));
  world.player.score=Math.round(population*2+society.businesses.length*20+citySystems.society.wellbeing*100+citySystems.environment.ecosystemHealth*100);
  world.player.lastReport={date,population,employment:society.statistics.employed,crimeIndex:citySystems.society.crimeIndex,wellbeing:citySystems.society.wellbeing,ecosystemHealth:citySystems.environment.ecosystemHealth,treasuryCents:citySystems.finance.treasuryCents};
  world.player.alerts=world.player.alerts.filter(a=>new Date(date).getTime()-new Date(a.date).getTime()<30*DAY);
  if(world.player.alerts.length>100)world.player.alerts.splice(0,world.player.alerts.length-100);
}


export function registerWorldFacility(world, parcel, object, date) {
  if (!world.property.titles.some(t=>t.propertyId===object.id)) {
    world.property.titles.push({propertyId:object.id,owner:parcel.owner==="municipality"?"municipality":parcel.owner==="corporate"?"corporate":"private",valueCents:parcel.assessedValueCents||0,createdAt:date,lastTransfer:null});
  }
  if (!world.planning.parcels.some(p=>p.id===object.id)) {
    world.planning.parcels.push({id:object.id,x:object.x,z:object.z,width:parcel.width||20,depth:parcel.depth||20,area:(parcel.width||20)*(parcel.depth||20),zone:parcel.zone,owner:parcel.owner,floorArea:0,height:0,underground:false,status:parcel.status});
  }
}

export function orderMaintenance(world, objectId, priority = "normal") {
  if (!world.planning.parcels.some(p=>p.id===objectId)) return false;
  if (world.planning.maintenanceOrders.some(o=>o.objectId===objectId&&o.status==="scheduled")) return false;
  world.planning.maintenanceOrders.push({id:id("maintenance",world.sequence++),objectId,priority,status:"scheduled",daysRemaining:priority==="urgent"?1:3,costCents:priority==="urgent"?250000:100000});
  return true;
}

export function startResearchProject(world, title, cost = 100, unlock = null) {
  if (typeof title!=="string"||!title.trim()||!Number.isFinite(cost)||cost<=0) return null;
  const project={id:id("research",world.sequence++),title:title.trim(),cost,progress:0,status:"active",unlock,startedAt:world.lastDate};
  world.education.researchProjects.push(project);
  return project;
}

export function stepWorldSystems(world, society, citySystems, objects, date, random=Math.random) {
  validateWorldState(world);
  const stamp=new Date(date).toISOString();
  ensureProperty(world,citySystems,objects,stamp);
  updateProperty(world,society,citySystems,stamp,random);
  updateSupplyChain(world,society,citySystems,random);
  updateBanking(world,society,citySystems,random);
  updateMobility(world,society,objects,citySystems,stamp,random);
  updateUtilityNetworks(world,objects,citySystems);
  updateEcology(world,citySystems,objects,stamp,random);
  updateSociety(world,society,citySystems,stamp,random);
  updateEducationResearch(world,society,citySystems,stamp);
  updateOutsideWorld(world,citySystems,stamp,random);
  updatePlanning(world,citySystems,objects);
  for(const order of world.planning.maintenanceOrders.filter(o=>o.status==="scheduled")) { order.daysRemaining--; if(order.daysRemaining<=0){order.status="completed";order.completedAt=stamp;} }
  updatePlayer(world,citySystems,society,stamp);
  world.lastDate=stamp;
  world.history.push({date:stamp,population:world.player.lastReport.population,regionalPopulation:world.outside.aggregatePopulation,productionValueCents:world.supply.productionValueCents,vehicleKm:world.transport.dailyVehicleKm,crimeIndex:citySystems.society.crimeIndex,ecosystemHealth:citySystems.environment.ecosystemHealth});
  if(world.history.length>365)world.history.splice(0,world.history.length-365);
  return world;
}

export function getWorldSummary(world) {
  return {
    landTitles:world.property.titles.length,landValue:world.property.averageLandValueCentsPerM2,transactions:world.property.transactions.length,
    productionValueCents:world.supply.productionValueCents,shortages:world.supply.shortages.length,bankDepositsCents:world.banking.depositsCents,loansCents:world.banking.outstandingCents,
    vehicles:world.transport.vehicles.length,vehicleKm:world.transport.dailyVehicleKm,freightTonnes:world.transport.dailyFreightTonnes,travelDelay:world.transport.averageDelayMinutes,
    utilityEdges:world.utilities.edges.length,utilityReliability:Math.min(...Object.values(world.utilities.reliability)),
    biodiversity:world.ecology.biodiversityIndex,carbonTonnes:world.ecology.carbonTonnes,disasters:world.ecology.disasters.length,
    cultures:world.society.cultures.length,organizations:world.society.organizations.length,incidents:world.society.incidents.length,legalCases:world.society.legalCases.filter(c=>c.status==="pending").length,
    literacy:world.education.literacy,researchPoints:world.education.researchPoints,regionalPopulation:world.outside.aggregatePopulation,regionalAgents:world.outside.agents.length,
    parcels:world.planning.parcels.length,floorAreaRatio:world.planning.floorAreaRatio,score:world.player.score,objectives:world.player.objectives.filter(o=>!o.completed).length,alerts:world.player.alerts.length
  };
}
