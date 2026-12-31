import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPlan, knockoutPlan, qualifierKnockoutPlan, roundRobinPlan, seedPositions, standings, validateScore, teamLevel, DEFAULT_SCORE_RULES } from '../src/services/growth/tournamentEngine.js';
import { checkCategoryLevels, levelSchema } from '../src/services/growth/playerLevels.js';
import { rewardSchema, courtRewardInput, courtVoucherPurchaseInput, courtVoucherBookingInput } from '../src/services/growth/loyaltyService.js';
import { categorySchema } from '../src/services/growth/tournamentService.js';
import { prizeRecipients } from '../src/services/growth/tournamentPrizes.js';
import { assertDemoTarget, buildDemoBookings } from '../prisma/seed-demo-system.js';
import { decodeAdminPermissions } from '../src/utils/adminPermissionCodec.js';

const entries=n=>Array.from({length:n},(_,i)=>({id:`team-${i+1}`,teamName:`Team ${i+1}`}));
test('manual knockout preserves chosen opponents, supports byes and rejects invalid membership',()=>{
  const teams=entries(5),slots=[teams[4].id,null,teams[0].id,teams[1].id,teams[3].id,null,teams[2].id,null];
  const plan=drawPlan({format:'KNOCKOUT'},teams,true,{mode:'MANUAL',slots});
  assert.deepEqual(plan.matches.filter(m=>m.round===1).flatMap(m=>[m.teamAId,m.teamBId]),slots);
  assert.equal(plan.matches.filter(m=>m.nextKey).length,6);
  for(const invalid of [slots.slice(1),[...slots.slice(0,7),teams[0].id],slots.map(x=>x===teams[4].id?'outside-team':x),[null,null,...slots.filter(Boolean),null]])assert.throws(()=>drawPlan({format:'KNOCKOUT'},teams,true,{mode:'MANUAL',slots:invalid}));
});
test('manual groups retain every pair once within each chosen group',()=>{
  const teams=entries(6),groups={'Group A':teams.slice(0,3).map(t=>t.id),'Group B':teams.slice(3).map(t=>t.id)};
  const plan=drawPlan({format:'GROUP_KNOCKOUT',groupCount:2,qualifiersPerGroup:2},teams,true,{mode:'MANUAL',groups});
  assert.deepEqual(plan.groups,groups);assert.equal(plan.matches.length,6);
  for(const match of plan.matches)assert.ok(groups[match.group].includes(match.teamAId)&&groups[match.group].includes(match.teamBId));
  assert.throws(()=>drawPlan({format:'GROUP_KNOCKOUT',groupCount:2,qualifiersPerGroup:2},teams,true,{mode:'MANUAL',groups:{...groups,'Group B':[teams[0].id,teams[4].id,teams[5].id]}}));
  const robin=drawPlan({format:'ROUND_ROBIN'},teams,true,{mode:'MANUAL',slots:teams.map(t=>t.id).reverse()});
  assert.equal(robin.matches.length,15);assert.equal(new Set(robin.matches.map(m=>[m.teamAId,m.teamBId].sort().join(':'))).size,15);
});
test('level seeding spreads stronger pairs and keeps explicit staff seeds',()=>{
  const teams=entries(8).map((e,i)=>({...e,roster:[{level:i},{level:i}]}));
  assert.equal(teamLevel({...teams[0],roster:[{level:0},{level:1}]}),.5);
  const plan=drawPlan({format:'KNOCKOUT'},teams,true,{mode:'LEVEL'});
  assert.deepEqual(plan.matches.filter(m=>m.round===1).map(m=>[m.teamAId,m.teamBId]),[['team-8','team-1'],['team-5','team-4'],['team-7','team-2'],['team-6','team-3']]);
  teams[0].seed=1;assert.equal(drawPlan({format:'KNOCKOUT'},teams,true,{mode:'LEVEL'}).matches[0].teamAId,'team-1');
  teams[1].roster[0].level=null;assert.equal(teamLevel(teams[1]),null);assert.throws(()=>drawPlan({format:'KNOCKOUT'},teams,true,{mode:'LEVEL'}),/Assess every/);
});
test('club levels accept zero, reject invalid values and require both players within category range',()=>{
  for(const level of [0,3.25,7,null])assert.equal(levelSchema.parse({level,version:0,reason:'Club assessment'}).level,level);
  for(const level of [-1,7.01,NaN,Infinity,3.123,'3'])assert.equal(levelSchema.safeParse({level,version:0,reason:'Club assessment'}).success,false);
  checkCategoryLevels({minLevel:0,maxLevel:0},[{name:'New player',level:0}]);
  checkCategoryLevels({},[{name:'Unrated player',level:null}]);
  for(const level of [null,1.9,4.1])assert.throws(()=>checkCategoryLevels({minLevel:2,maxLevel:4},[{name:'Player',level}]));
});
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

test('category creation validates singles, entry fee modes, grade restrictions and prize positions',()=>{
  const base={name:'Club open',format:'KNOCKOUT',capacity:8,entryFeeFils:0};
  for(const extra of [{playType:'SINGLES',entryMode:'FREE'},{entryMode:'BHD',entryFeeFils:1000},{entryMode:'POINTS',entryPoints:100},{entryMode:'MIXED',entryFeeFils:1000,entryPoints:100}])assert.ok(categorySchema.safeParse({...base,...extra}).success);
  for(const extra of [{entryMode:'FREE',entryFeeFils:1},{entryMode:'POINTS',entryPoints:0},{entryMode:'BHD'},{entryMode:'MIXED',entryFeeFils:1000},{allowedLevelCodes:['C','C']},{allowedLevelCodes:['Z']},{allowedLevelCodes:['C'],minLevel:2},{prizeDefinitions:[{position:3,type:'RACKET',title:'Unsupported third place'}]}])assert.equal(categorySchema.safeParse({...base,...extra}).success,false);
});
test('letter-grade seeding and single-player numeric seeding retain independent scales',()=>{
  const teams=['D','C','A','S'].map((levelCode,i)=>({id:`letter-${i}`,roster:[{level:null,levelCode}]}));
  const plan=drawPlan({format:'KNOCKOUT',allowedLevelCodes:['D','C','A','S']},teams,true,{mode:'LEVEL'});
  assert.deepEqual(plan.matches.filter(m=>m.round===1).map(m=>[m.teamAId,m.teamBId]),[['letter-3','letter-0'],['letter-2','letter-1']]);
  checkCategoryLevels({allowedLevelCodes:['C','C+']},[{name:'Club player',levelCode:'C'}]);
  assert.throws(()=>checkCategoryLevels({allowedLevelCodes:['C']},[{name:'Club player',level:3,levelCode:null}]));
  assert.equal(teamLevel({roster:[{level:3.25}]}),3.25);
});
test('placement points split exactly per entry or award the configured amount per player',()=>{
  const entry={captainId:'captain',partnerId:'partner'},prize={type:'POINTS',points:101,quantity:1,allocation:'PER_ENTRY'};
  assert.deepEqual(prizeRecipients(prize,entry),[{userId:'captain',points:51},{userId:'partner',points:50}]);
  assert.deepEqual(prizeRecipients({...prize,allocation:'PER_PLAYER'},entry).map(r=>r.points),[101,101]);
  assert.deepEqual(prizeRecipients(prize,{...entry,partnerId:null}),[{userId:'captain',points:101}]);
});

test('direct court rewards require supported durations and explicit acceptance of the server points price',()=>{
  const base={title:'Court reward',type:'COURT_TIME',pointsCost:100,valueFils:0,stock:10,perMemberLimit:5,validityDays:90,isActive:true,courtBookingEnabled:true};
  for(const courtMinutes of [60,90,120,150,180])assert.ok(rewardSchema.safeParse({...base,courtMinutes}).success);
  for(const extra of [{courtMinutes:0},{courtMinutes:30},{courtMinutes:240},{courtMinutes:60,type:'MERCHANDISE'}])assert.equal(rewardSchema.safeParse({...base,...extra}).success,false);
  assert.equal(courtRewardInput.safeParse({courtId:'court',startTime:new Date().toISOString(),rewardVersion:1,acceptedPointsCost:100,acceptedTerms:false}).success,false);
});

test('court vouchers separate purchase price acceptance from later slot selection',()=>{
  const purchase={rewardVersion:2,acceptedPointsCost:300,acceptedTerms:true};
  assert.ok(courtVoucherPurchaseInput.safeParse(purchase).success);
  assert.equal(courtVoucherPurchaseInput.safeParse({...purchase,acceptedTerms:false}).success,false);
  const booking={courtId:'court',startTime:new Date().toISOString(),acceptedTerms:true};
  assert.ok(courtVoucherBookingInput.safeParse(booking).success);
  assert.equal(courtVoucherBookingInput.safeParse({...booking,acceptedPointsCost:300}).success,false,'A prepaid voucher cannot charge points again');
  assert.equal(courtVoucherBookingInput.safeParse({...booking,acceptedTerms:false}).success,false);
});

test('full demo population refuses production database targets even when test flags are present',()=>{
  assert.doesNotThrow(()=>assertDemoTarget({NODE_ENV:'test',DATABASE_URL:'postgresql://test@127.0.0.1/padel_club_local'}));
  assert.doesNotThrow(()=>assertDemoTarget({APP_PROFILE:'render-staging',DATABASE_URL:'postgresql://test@demo-db/padel_club_staging'}));
  for(const env of [{NODE_ENV:'test',DATABASE_URL:'postgresql://test@production-db/padel_club_local'},{LOCAL_ISOLATED:'true',DATABASE_URL:'postgresql://test@127.0.0.1/production'},{APP_PROFILE:'render-staging',DATABASE_URL:'postgresql://test@production-db/production'},{DATABASE_URL:'invalid'}])assert.throws(()=>assertDemoTarget(env));
});
test('demo booking planner uses real templates and prices, avoids existing slots and players, and does not mutate courts',()=>{
  const court={id:'court',pricingMode:'HOURLY_LEGACY',basePriceMinor:1300n,currencyCode:'BHD',slotTemplates:Array.from({length:7},(_,dayOfWeek)=>({id:`s${dayOfWeek}`,dayOfWeek,startLocalTime:'10:00',endLocalTime:'20:00',isActive:true}))};
  const original=structuredClone(court),players=Array.from({length:24},(_,i)=>({id:`player${i}`})),now=new Date('2026-12-31T09:00:00Z');
  const existing=[{courtId:'court',userId:'someone',startTime:new Date('2026-12-31T10:00:00Z'),endTime:new Date('2026-12-31T11:00:00Z'),status:'CONFIRMED'}];
  const rows=buildDemoBookings({clubId:'club',players,courts:[court],existing,now});
  assert.equal(rows.length,40);assert.deepEqual(court,original);assert.ok(rows.some(r=>r.status==='COMPLETED'));assert.ok(rows.some(r=>r.startTime>now));assert.ok(rows.every(r=>r.subtotalMinor===1300n&&r.totalMinor===r.subtotalMinor-r.discountMinor));
  assert.ok(!rows.some(r=>r.startTime<existing[0].endTime&&r.endTime>existing[0].startTime));
  assert.equal(buildDemoBookings({clubId:'club',players,courts:[{...court,slotTemplates:[]}],now}).length,0);
});
