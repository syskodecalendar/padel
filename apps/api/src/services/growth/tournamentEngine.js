import { randomInt } from "node:crypto";
import { LETTER_LEVELS } from './playerLevels.js';
import { check } from "./common.js";

export const DEFAULT_SCORE_RULES = { bestOf: 3, gamesPerSet: 6, finalSetMatchTiebreak: false, goldenPoint: false };
export function shuffled(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function seedPositions(size) {
  let slots = [1, 2];
  while (slots.length < size) { const next = slots.length * 2 + 1; slots = slots.flatMap(seed => [seed, next - seed]); }
  return slots;
}

export function knockoutPlan(entries, stage = "KNOCKOUT") {
  check(entries.length >= 2, "TEAMS_REQUIRED", "At least two teams are required");
  const size = 2 ** Math.ceil(Math.log2(entries.length));
  const slots = seedPositions(size).map(seed => entries[seed - 1]?.id ?? null);
  const matches = [];
  for (let round = 1, count = size / 2; count >= 1; round++, count /= 2) {
    for (let position = 0; position < count; position++) {
      matches.push({ key: `${stage}:${round}:${position}`, stage, round, position, teamAId: round === 1 ? slots[position * 2] : null, teamBId: round === 1 ? slots[position * 2 + 1] : null,
        nextKey: count > 1 ? `${stage}:${round + 1}:${Math.floor(position / 2)}` : null, nextSlot: position % 2 === 0 ? "A" : "B" });
    }
  }
  return matches;
}

export function roundRobinPlan(entries, group = "League", positionOffset = 0) {
  const list = entries.map(e => e.id);
  if (list.length % 2) list.push(null);
  const matches = [];
  for (let round = 1; round < list.length; round++) {
    for (let i = 0; i < list.length / 2; i++) {
      const a = list[i], b = list[list.length - 1 - i];
      if (a && b) matches.push({ key: `GROUP:${group}:${round}:${i}`, stage: "GROUP", group, round, position: positionOffset + i, teamAId: a, teamBId: b });
    }
    list.splice(1, 0, list.pop());
  }
  return matches;
}

export function teamLevel(entry) {
  const roster = entry.roster ?? [];
  return (roster.length === 1 || roster.length === 2) && roster.every(p => Number.isFinite(p.level)) ? Math.round(roster.reduce((sum,p) => sum+p.level,0)/roster.length*100)/100 : null;
}

function manualDraw(category, entries, {slots,groups}) {
  const ids = new Set(entries.map(e => e.id));
  const validate = list => {
    check(list.length === ids.size && new Set(list).size === ids.size && list.every(id => ids.has(id)), 'INVALID_MANUAL_DRAW', 'Place every confirmed team exactly once; no duplicates or outside teams', 400);
  };
  if (category.format === 'GROUP_KNOCKOUT') {
    const names = Array.from({length:category.groupCount},(_,i)=>`Group ${String.fromCharCode(65+i)}`);
    check(groups && Object.keys(groups).length === names.length && names.every(name => Array.isArray(groups[name])), 'INVALID_GROUPS', 'Assign teams to each configured group', 400);
    validate(names.flatMap(name => groups[name]));
    check(names.every(name => groups[name].length >= Math.max(2,category.qualifiersPerGroup)), 'INVALID_GROUP_SIZE', 'Each group needs at least two teams and enough teams for its qualifiers', 400);
    return {matches:names.flatMap((name,i)=>roundRobinPlan(groups[name].map(id=>({id})),name,i*128)),groups};
  }
  check(Array.isArray(slots), 'MANUAL_SLOTS_REQUIRED', 'Select a team for each draw position', 400);
  validate(slots.filter(id=>id != null));
  if (category.format === 'ROUND_ROBIN') {
    check(slots.length === entries.length && slots.every(Boolean), 'INVALID_MANUAL_DRAW', 'The fixture order must contain every team without empty positions', 400);
    return {matches:roundRobinPlan(slots.map(id=>({id}))),groups:{League:slots}};
  }
  const size = 2 ** Math.ceil(Math.log2(entries.length));
  check(slots.length === size, 'INVALID_MANUAL_DRAW', `This draw needs exactly ${size} positions, including byes`, 400);
  for (let i=0;i<size;i+=2) check(slots[i] || slots[i+1], 'EMPTY_PAIRING', 'A first-round match cannot contain two byes', 400);
  const matches = knockoutPlan(entries);
  for (const match of matches.filter(m=>m.round===1)) {
    match.teamAId=slots[match.position*2];match.teamBId=slots[match.position*2+1];
  }
  return {matches,groups:{}};
}

export function drawPlan(category, entries, random = true, settings = {}) {
  check(entries.length >= 2, 'TEAMS_REQUIRED', 'At least two teams are required');
  if (settings.mode === 'MANUAL') return manualDraw(category,entries,settings);
  const seeded = entries.filter(e => e.seed != null).sort((a,b) => a.seed-b.seed);
  check(seeded.every((e,i)=>e.seed===i+1), "INVALID_SEEDS", "Assign consecutive seeds starting at 1, without gaps");
  const unseeded = entries.filter(e => e.seed == null);
  const letters=Boolean(category.allowedLevelCodes?.length)||!entries.every(e=>teamLevel(e)!=null)&&entries.every(e=>(e.roster?.length??0)>0&&e.roster.every(p=>LETTER_LEVELS.includes(p.levelCode)));
  const strength=e=>letters?e.roster?.every(p=>LETTER_LEVELS.includes(p.levelCode))?e.roster.reduce((sum,p)=>sum+LETTER_LEVELS.indexOf(p.levelCode),0)/e.roster.length:null:teamLevel(e);
  if (settings.mode === 'LEVEL') check(entries.every(e=>strength(e)!=null), 'PLAYER_LEVEL_REQUIRED', 'Assess every player on the same numeric or letter scale before generating a level-seeded draw', 400);
  const ordered = [...seeded, ...(settings.mode === 'LEVEL' ? [...unseeded].sort((a,b)=>strength(b)-strength(a)||a.id.localeCompare(b.id)) : random ? shuffled(unseeded) : unseeded)];
  if (category.format === "KNOCKOUT") return { matches: knockoutPlan(ordered), groups: {} };
  if (category.format === "ROUND_ROBIN") return { matches: roundRobinPlan(ordered), groups: { League: ordered.map(e => e.id) } };
  check(category.groupCount >= 2 && category.groupCount <= Math.floor(entries.length / 2), "INVALID_GROUP_COUNT", "Each group requires at least two teams");
  const groups = Object.fromEntries(Array.from({ length: category.groupCount }, (_,i) => [`Group ${String.fromCharCode(65+i)}`, []]));
  ordered.forEach((entry,i) => {
    const row = Math.floor(i / category.groupCount), col = i % category.groupCount;
    const group = Object.keys(groups)[row % 2 ? category.groupCount - col - 1 : col];
    groups[group].push(entry);
  });
  check(Object.values(groups).every(group => group.length >= category.qualifiersPerGroup), "INVALID_QUALIFIERS", "Qualifiers cannot exceed group size");
  return { matches: Object.entries(groups).flatMap(([name,group],i) => roundRobinPlan(group, name, i * 128)), groups: Object.fromEntries(Object.entries(groups).map(([name,group]) => [name, group.map(e=>e.id)])) };
}

export function qualifierKnockoutPlan(qualifiers) {
  const plan=knockoutPlan(qualifiers),groups=new Map(qualifiers.map(q=>[q.id,q.group]));
  const first=plan.filter(m=>m.round===1);
  for(const m of first){
    if(!m.teamAId||!m.teamBId||groups.get(m.teamAId)!==groups.get(m.teamBId))continue;
    const other=first.find(n=>n!==m&&n.teamAId&&n.teamBId&&groups.get(m.teamAId)!==groups.get(n.teamBId)&&groups.get(n.teamAId)!==groups.get(m.teamBId));
    check(other,'QUALIFIER_DRAW_CONFLICT','Qualifier placement needs organizer review; revise the group/qualification configuration before play');
    [m.teamBId,other.teamBId]=[other.teamBId,m.teamBId];
  }
  return plan;
}

export function validateScore(sets, rules = DEFAULT_SCORE_RULES) {
  check(Array.isArray(sets) && sets.length > 0 && sets.length <= rules.bestOf, "INVALID_SCORE", "Enter the completed set scores", 400);
  const need = Math.ceil(rules.bestOf / 2); let a = 0, b = 0;
  sets.forEach((set,index) => {
    check(a < need && b < need, "INVALID_SCORE", "No sets may follow a decided match", 400);
    const [x,y] = set;
    check(set.length === 2 && [x,y].every(n => Number.isInteger(n) && n >= 0 && n <= 99), "INVALID_SCORE", "Scores must be non-negative integers", 400);
    const high = Math.max(x,y), low = Math.min(x,y);
    const superTie = rules.finalSetMatchTiebreak && index === rules.bestOf - 1;
    const target = superTie ? 10 : rules.gamesPerSet;
    const legal = superTie ? high >= target && high-low === 2 || high === target && low <= target-2
      : high === target && low <= target-2 || high === target+1 && (low === target-1 || low === target);
    check(x !== y && legal, "INVALID_SCORE", "A set score is not complete under the published scoring rules", 400);
    if (x > y) a++; else b++;
  });
  check(a === need || b === need, "INVALID_SCORE", "The match is not decided yet", 400);
  return { winnerSlot: a > b ? "A" : "B", setsA: a, setsB: b };
}

export function standings(entries, matches, tieBreakOrder = []) {
  const rows = new Map(entries.map(e => [e.id, { entryId: e.id, teamName: e.teamName, played: 0, wins: 0, losses: 0, tablePoints: 0, setsFor: 0, setsAgainst: 0, gamesFor: 0, gamesAgainst: 0 }]));
  for (const m of matches.filter(m => m.status === "COMPLETED" && m.outcome !== "BYE")) {
    const a = rows.get(m.teamAId), b = rows.get(m.teamBId); if (!a || !b) continue;
    a.played++; b.played++;
    const winner = m.winnerId === m.teamAId ? a : b, loser = winner === a ? b : a;
    winner.wins++; winner.tablePoints += 2; loser.losses++;
    // Walkover / retirement advances the winner but adds no fabricated games.
    if (m.outcome === "PLAYED") for (const [x,y] of m.score) {
      a.gamesFor += x; a.gamesAgainst += y; b.gamesFor += y; b.gamesAgainst += x;
      if (x>y) { a.setsFor++; b.setsAgainst++; } else { b.setsFor++; a.setsAgainst++; }
    }
  }
  const all = [...rows.values()];
  // Head-to-head mini-table is calculated once for each points-tied cohort.
  for (const row of all) {
    const tied = all.filter(x=>x.tablePoints === row.tablePoints).map(x=>x.entryId);
    row.headToHead = matches.filter(m => m.status === "COMPLETED" && m.winnerId === row.entryId && tied.includes(m.teamAId) && tied.includes(m.teamBId)).length * 2;
    row.setDifference = row.setsFor-row.setsAgainst;
    row.gameDifference = row.gamesFor-row.gamesAgainst;
  }
  const fields = ["tablePoints","headToHead","setDifference","gameDifference","setsFor","gamesFor"];
  const compare = (a,b) => fields.reduce((n,key)=>n || b[key]-a[key],0);
  all.sort((a,b)=>compare(a,b) || (tieBreakOrder.indexOf(a.entryId)<0?1e6:tieBreakOrder.indexOf(a.entryId))-(tieBreakOrder.indexOf(b.entryId)<0?1e6:tieBreakOrder.indexOf(b.entryId)) || a.teamName.localeCompare(b.teamName));
  return all.map((row,i) => ({ ...row, position: i+1, unresolvedTie: all.some(other=>other.entryId!==row.entryId && compare(row,other)===0 && (!tieBreakOrder.includes(row.entryId)||!tieBreakOrder.includes(other.entryId))) }));
}
