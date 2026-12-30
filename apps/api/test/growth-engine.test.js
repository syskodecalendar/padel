import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPlan, knockoutPlan, qualifierKnockoutPlan, roundRobinPlan, seedPositions, standings, validateScore, DEFAULT_SCORE_RULES } from '../src/services/growth/tournamentEngine.js';
import { decodeAdminPermissions } from '../src/utils/adminPermissionCodec.js';

const entries=n=>Array.from({length:n},(_,i)=>({id:`team-${i+1}`,teamName:`Team ${i+1}`}));
test('knockout uses standard seed positions and explicit first-round byes',()=>{
  assert.deepEqual(seedPositions(8),[1,8,4,5,2,7,3,6]);
  const plan=knockoutPlan(entries(5));assert.equal(plan.length,7);
  const first=plan.filter(m=>m.round===1);assert.equal(first.filter(m=>Boolean(m.teamAId)!==Boolean(m.teamBId)).length,3);
  assert.equal(plan.filter(m=>!m.nextKey).length,1);
});
test('odd-team round robin has each pair once and no self-opponent',()=>{
  const plan=roundRobinPlan(entries(5));assert.equal(plan.length,10);
  assert.equal(new Set(plan.map(m=>[m.teamAId,m.teamBId].sort().join(':'))).size,10);
  for(const m of plan)assert.notEqual(m.teamAId,m.teamBId);
});
test('group draw balances teams and validates qualifier limits and seeds',()=>{
  const plan=drawPlan({format:'GROUP_KNOCKOUT',groupCount:2,qualifiersPerGroup:2},entries(7),false);
  assert.deepEqual(Object.values(plan.groups).map(x=>x.length).sort(),[3,4]);
  assert.throws(()=>drawPlan({format:'GROUP_KNOCKOUT',groupCount:4,qualifiersPerGroup:2},entries(5),false));
  assert.throws(()=>drawPlan({format:'KNOCKOUT'},[{id:'a',seed:2},{id:'b',seed:null}],false),/consecutive/);
});
test('qualified knockout avoids first-round group rematches for two, three and four groups',()=>{
  for(const count of [2,3,4]){
    const q=[];for(let rank=1;rank<=2;rank++)for(let group=0;group<count;group++)q.push({id:`g${group}-${rank}`,group});
    const map=new Map(q.map(x=>[x.id,x.group]));
    for(const m of qualifierKnockoutPlan(q).filter(m=>m.round===1&&m.teamAId&&m.teamBId))assert.notEqual(map.get(m.teamAId),map.get(m.teamBId));
  }
});
test('score validation handles complete sets, tiebreaks and match tiebreaks',()=>{
  assert.equal(validateScore([[6,4],[7,6]]).winnerSlot,'A');
  assert.equal(validateScore([[4,6],[6,3],[12,10]],{...DEFAULT_SCORE_RULES,finalSetMatchTiebreak:true}).winnerSlot,'A');
  for(const score of [[[6,5],[6,0]],[[6,4]],[[6,0],[6,0],[6,0]],[[8,6],[6,2]],[[-1,6],[6,2]],[[6,6],[6,0]]])assert.throws(()=>validateScore(score));
});
test('standings award table points and do not fabricate walkover games',()=>{
  const e=entries(3);const rows=standings(e,[{status:'COMPLETED',outcome:'WALKOVER',teamAId:e[0].id,teamBId:e[1].id,winnerId:e[0].id,score:[]}]);
  assert.equal(rows[0].entryId,e[0].id);assert.equal(rows[0].tablePoints,2);assert.equal(rows[0].gamesFor,0);
});
test('unresolved statistical ties need explicit official order',()=>{
  const e=entries(2);assert.ok(standings(e,[]).every(r=>r.unresolvedTie));
  const ordered=standings(e,[],[e[1].id,e[0].id]);assert.equal(ordered[0].entryId,e[1].id);assert.ok(ordered.every(r=>!r.unresolvedTie));
});
test('saved Super Admin and Owner accounts gain every growth section; Admin does not',()=>{
  for(const roleLabel of ['Super Admin','Owner'])for(const key of ['tournaments','loyalty','feedback'])assert.ok(decodeAdminPermissions({pages:['dashboard'],roleLabel}).pages.includes(key),`${roleLabel} ${key}`);
  assert.deepEqual(decodeAdminPermissions({pages:['dashboard'],roleLabel:'Admin'}).pages,['dashboard']);
});
test('growth permissions are explicit; existing owner gains new sections without reseeding',()=>{
  assert.deepEqual(decodeAdminPermissions({pages:['tournaments','loyalty'],roleLabel:'Staff'}).pages,['tournaments','loyalty']);
  const owner=decodeAdminPermissions({pages:['dashboard'],roleLabel:'Owner'});assert.ok(owner.pages.includes('tournaments'));assert.ok(owner.pages.includes('loyalty'));
  assert.ok(!decodeAdminPermissions({pages:['bookings'],roleLabel:'Staff'}).pages.includes('loyalty'));
});
