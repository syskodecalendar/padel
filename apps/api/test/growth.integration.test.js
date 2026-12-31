import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const database=process.env.GROWTH_TEST_DATABASE_URL;
if(!database){test('growth PostgreSQL integration (set GROWTH_TEST_DATABASE_URL for isolated local DB)',{skip:true},()=>{});}
else {
  const url=new URL(database);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname==='/padel_club_local','Integration tests only use an isolated loopback padel_club_local database');
  process.env.DATABASE_URL=database;process.env.NODE_ENV='test';process.env.LOCAL_ISOLATED='false';delete process.env.APP_PROFILE;
  process.env.FRONTEND_URL='http://localhost:5173';process.env.JWT_ACCESS_SECRET='test-access-only-'.repeat(4);process.env.JWT_REFRESH_SECRET='test-refresh-only-'.repeat(4);process.env.JWT_REGISTRATION_SECRET='test-registration-only-'.repeat(4);
  for(const key of ['BENEFIT_GATEWAY_ENABLED','BENEFIT_PAY_ENABLED','BENEFIT_ENABLED','EAZY_GATEWAY_ENABLED','EAZY_APPLE_PAY_ENABLED'])process.env[key]='false';
  const request=(await import('supertest')).default;
  const bcrypt=(await import('bcryptjs')).default;
  const {default:app}=await import('../src/app.js');
  const{prisma}=await import('../src/db.js');
  const{signAccessToken,AUTH_PORTALS}=await import('../src/services/tokenService.js');
  const loyalty=await import('../src/services/growth/loyaltyService.js');
  const club=await prisma.club.create({data:{name:'Growth integration club',currencyCode:'BHD',timezone:'Asia/Bahrain'}});
  const otherClub=await prisma.club.create({data:{name:'Other isolated club'}});
  const passwordHash=await bcrypt.hash('TestOnlyPassword_2026',4);
  const admin=await prisma.user.create({data:{email:`admin-${randomUUID()}@local.test`,fullName:'Test owner',role:'CLUB_ADMIN',clubId:club.id,passwordHash}});
  const users=[];
  for(let i=0;i<40;i++)users.push(await prisma.user.create({data:{email:`customer-${i}-${randomUUID()}@local.test`,fullName:`Player ${i+1}`,role:'MEMBER',clubId:club.id,passwordHash}}));
  const outsider=await prisma.user.create({data:{email:`outsider-${randomUUID()}@local.test`,fullName:'Other customer',role:'MEMBER',clubId:otherClub.id,passwordHash}});
  const courts=[];for(let i=0;i<3;i++)courts.push(await prisma.court.create({data:{name:`Test court ${i+1}`,clubId:club.id,surface:'INDOOR',pricingMode:'HOURLY_LEGACY',basePrice:12,basePriceMinor:1200n,currencyCode:'BHD',allowedDurationMinutes:[60,90,120]}}));
  const templates=[];for(const court of courts)for(let day=0;day<7;day++)for(let minute=360;minute<1440;minute+=30){const time=m=>m>=1440?'00:00':`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;templates.push({courtId:court.id,dayOfWeek:day,startLocalTime:time(minute),endLocalTime:time(minute+30),priceMinor:600n,currencyCode:'BHD'});}
  await prisma.courtSlotTemplate.createMany({data:templates});
  const tokens=new Map();
  for(const u of [...users,outsider]){const s=await prisma.authSession.create({data:{userId:u.id,refreshTokenHash:randomUUID(),expiresAt:new Date(Date.now()+86400000)}});tokens.set(u.id,signAccessToken(u,s.id));}
  const adminCookie=`${AUTH_PORTALS.admin.access}=${signAccessToken(admin)}`;
  const api='/api/admin/v1',mobile='/api/mobile/v1';
  function staff(method,path,body){const r=request(app)[method](api+path).set('Cookie',adminCookie).set('X-Auth-Portal','admin').set('Origin','http://localhost:5173');return body===undefined?r:r.send(body);}
  function customer(u,method,path,body,key){const r=request(app)[method](mobile+path).set('Authorization',`Bearer ${tokens.get(u.id)}`);if(key)r.set('X-Idempotency-Key',key);return body===undefined?r:r.send(body);}
  const future=new Date(Date.now()+10*86400000),later=new Date(Date.now()+12*86400000);
  async function eventAndCategory(format='KNOCKOUT',extra={}){
    const e=(await staff('post','/tournaments',{title:`Integration ${format}`,venue:'Test venue',description:'Test event',startsAt:future.toISOString(),endsAt:later.toISOString(),registrationOpensAt:new Date(Date.now()-86400000).toISOString(),registrationClosesAt:new Date(Date.now()+5*86400000).toISOString(),rules:'Test best of three; head-to-head, set and game tiebreaks.',refundPolicy:'Contact the club before registration closes.',prizes:'Trophy'}).expect(201)).body.data;
    const c=(await staff('post',`/tournaments/${e.id}/categories`,{name:'Open doubles',format,capacity:16,entryFeeFils:0,...extra}).expect(201)).body.data;
    await staff('post',`/tournaments/${e.id}/actions`,{action:'PUBLISH',version:e.version}).expect(200);return{event:e,category:c};
  }
  async function addTeam(category,index,extra={}){
    const u=users[index*2],partner=users[index*2+1];
    return(await staff('post','/tournaments/entries',{categoryId:category.id,teamName:`Team ${index+1}`,captainId:u.id,partnerEmail:partner.email,acceptedTerms:true,partnerConsentRecorded:true,notes:'Both players accepted test event rules.',...extra}).set('X-Idempotency-Key',randomUUID()).expect(201)).body.data;
  }
  async function detail(id){return(await staff('get',`/tournaments/${id}`).expect(200)).body.data;}
  async function publishDraw(e){let c=(await detail(e.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,random:false}).expect(200);c=(await detail(e.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_DRAW',version:c.version}).expect(200);}
  async function finishMatches(e,stage){
    for(let count=0;count<150;count++){
      const c=(await detail(e.id)).categories[0];
      const m=c.matches.find(m=>m.status!=='COMPLETED'&&m.teamAId&&m.teamBId&&(!stage||m.stage===stage));if(!m)return c;
      await staff('post',`/tournaments/matches/${m.id}/result`,{version:m.version,outcome:'PLAYED',score:[[6,4],[6,3]],reason:'Score verified by test official'}).expect(200);
    }throw Error('Progression did not terminate');
  }
  test.after(async()=>{assert.equal((await prisma.user.findUnique({where:{id:admin.id}})).passwordHash,passwordHash,'Admin password remains unchanged');await prisma.$disconnect();});

  test('customer API cannot access staff sections; cross-club event is private',async()=>{
    await request(app).get(api+'/tournaments').expect(401);
    await customer(users[0],'get','/admin/v1/tournaments').expect(404);
    await request(app).get(api+'/tournaments').set('Cookie',`${AUTH_PORTALS.member.access}=${signAccessToken(users[0])}`).expect(403);
    const{event}=await eventAndCategory();await customer(outsider,'get',`/tournaments/${event.id}`).expect(404);
    const scoped=await prisma.user.create({data:{email:`limited-${randomUUID()}@local.test`,fullName:'Limited staff',clubId:club.id,role:'CLUB_ADMIN',adminPermission:{create:{clubId:club.id,permissions:{pages:['bookings'],roleLabel:'Staff'}}}}});
    await request(app).get(api+'/loyalty/program').set('Cookie',`${AUTH_PORTALS.admin.access}=${signAccessToken(scoped)}`).expect(403);
  });
  test('feedback is limited to real players, is private to staff and can be reviewed',async()=>{
    const bookingAt=(u,start,status='COMPLETED')=>prisma.booking.create({data:{id:randomUUID(),clubId:club.id,courtId:courts[2].id,userId:u.id,startTime:start,endTime:new Date(start.getTime()+3600000),durationMinutes:60,totalAmount:12,status}});
    const [a,b]=[users[38],users[39]];
    const past=await bookingAt(a,new Date(Date.now()-40*86400000)),upcoming=await bookingAt(a,new Date(Date.now()+40*86400000),'CONFIRMED');
    const body={type:'BOOKING',bookingId:past.id,rating:5,message:'Great court'};
    await request(app).post(mobile+'/feedback').send(body).expect(401);
    await customer(b,'post','/feedback',body).expect(404);
    await customer(a,'post','/feedback',{...body,bookingId:upcoming.id}).expect(409);
    await customer(a,'post','/feedback',{...body,rating:6}).expect(400);
    const created=(await customer(a,'post','/feedback',body).expect(201)).body.data;
    assert.equal(created.booking.court.name,courts[2].name);assert.equal(created.adminNote,undefined);
    await customer(a,'post','/feedback',body).expect(409);
    const{event,category}=await eventAndCategory();await addTeam(category,19);
    const rate={type:'TOURNAMENT',eventId:event.id,rating:4};
    await customer(a,'post','/feedback',rate).expect(409);
    await prisma.tournamentEvent.update({where:{id:event.id},data:{startsAt:new Date(Date.now()-7200000),endsAt:new Date(Date.now()-3600000)}});
    await customer(users[0],'post','/feedback',rate).expect(403);
    await customer(b,'post','/feedback',rate).expect(201);
    await customer(a,'post','/feedback',{type:'GENERAL',message:''}).expect(400);
    for(let i=0;i<10;i++)await customer(a,'post','/feedback',{type:'GENERAL',message:`Suggestion ${i}`}).expect(201);
    await customer(a,'post','/feedback',{type:'GENERAL',message:'One too many'}).expect(429);
    const list=(await staff('get','/feedback?type=BOOKING').expect(200)).body.data;assert.equal(list.length,1);assert.equal(list[0].user.id,a.id);
    const summary=(await staff('get','/feedback/summary').expect(200)).body.data;assert.equal(summary.total,12);assert.equal(summary.byType.find(x=>x.type==='BOOKING').averageRating,5);
    await staff('patch',`/feedback/${created.id}`,{status:'RESOLVED',adminNote:'Thanked in person',version:1}).expect(200);
    await staff('patch',`/feedback/${created.id}`,{status:'NEW',version:1}).expect(409);
    const mine=(await customer(a,'get','/me/feedback?limit=100').expect(200)).body.data;assert.equal(mine.length,11);assert.ok(mine.every(x=>!('adminNote' in x)&&!('status' in x)));
    const make=roleLabel=>prisma.user.create({data:{email:`${randomUUID()}@local.test`,fullName:roleLabel,clubId:club.id,role:'CLUB_ADMIN',adminPermission:{create:{clubId:club.id,permissions:{pages:['bookings'],roleLabel}}}}});
    for(const [role,code] of [['Super Admin',200],['Admin',403]]){const u=await make(role);for(const path of ['/feedback','/tournaments','/loyalty/program'])await request(app).get(api+path).set('Cookie',`${AUTH_PORTALS.admin.access}=${signAccessToken(u)}`).expect(code);}
  });
  test('mobile partner acceptance confirms a free team; retries are idempotent',async()=>{
    const{event,category}=await eventAndCategory();const key=randomUUID(),body={categoryId:category.id,teamName:'Mobile team',partnerEmail:users[1].email,acceptedTerms:true};
    const created=(await customer(users[0],'post',`/tournaments/${event.id}/entries`,body,key).expect(201)).body.data;assert.equal(created.status,'HELD');assert.equal(created.partnerStatus,'INVITED');
    assert.equal((await customer(users[0],'post',`/tournaments/${event.id}/entries`,body,key).expect(201)).body.data.id,created.id);
    // Simulate a persisted pre-upgrade request hash: no new default pass fields.
    const {requestHash}=await import('../src/services/growth/common.js');
    const legacyHash=requestHash({categoryId:category.id,teamName:body.teamName,partnerEmail:body.partnerEmail,acceptedTerms:true,notes:'',captainId:users[0].id,staff:false});
    await prisma.tournamentEntry.update({where:{id:created.id},data:{requestHash:legacyHash}});
    assert.equal((await customer(users[0],'post',`/tournaments/${event.id}/entries`,body,key).expect(201)).body.data.id,created.id);
    await customer(users[0],'post',`/tournaments/${event.id}/entries`,{...body,teamName:'Changed'},key).expect(409);
    await customer(users[0],'post',`/tournaments/${event.id}/entries`,body,randomUUID()).expect(409);
    await customer(users[2],'post',`/tournament-invitations/${created.id}/respond`,{accept:true}).expect(404);
    const accepted=(await customer(users[1],'post',`/tournament-invitations/${created.id}/respond`,{accept:true}).expect(200)).body.data;assert.equal(accepted.status,'CONFIRMED');
    assert.ok((await detail(event.id)).categories[0].entries.some(e=>e.id===created.id&&e.status==='CONFIRMED'));
  });
  test('last-place requests serialize and paid entries never fake confirmation',async()=>{
    const{category}=await eventAndCategory('KNOCKOUT',{capacity:2,waitlistEnabled:false,entryFeeFils:1001});
    const first=await addTeam(category,0);assert.equal(first.paymentStatus,'PENDING');assert.equal(first.status,'HELD');assert.equal(first.amountFils,1001);
    const make=i=>staff('post','/tournaments/entries',{categoryId:category.id,teamName:`Race team ${i}`,captainId:users[i*2].id,partnerEmail:users[i*2+1].email,acceptedTerms:true,partnerConsentRecorded:true,notes:'Consent recorded for concurrency test'}).set('X-Idempotency-Key',randomUUID());
    const results=await Promise.all([make(1),make(2)]);assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  });
  test('waitlist promotion is an expiring offer requiring captain acceptance',async()=>{
    const{category}=await eventAndCategory('KNOCKOUT',{capacity:2});
    const first=await addTeam(category,0);await addTeam(category,1);const waiting=await addTeam(category,2);assert.equal(waiting.status,'WAITLIST');
    await staff('post',`/tournaments/entries/${first.id}/actions`,{action:'WITHDRAW',reason:'Test captain requested withdrawal'}).expect(200);
    const offer=(await staff('post',`/tournaments/entries/${waiting.id}/actions`,{action:'PROMOTE',reason:'First waitlisted team offered open place'}).expect(200)).body.data;assert.equal(offer.status,'OFFERED');
    await customer(users[5],'post',`/waitlist-offers/${waiting.id}/respond`,{accept:true}).expect(404);
    const accepted=(await customer(users[4],'post',`/waitlist-offers/${waiting.id}/respond`,{accept:true}).expect(200)).body.data;assert.equal(accepted.status,'CONFIRMED');
  });
  test('five-team knockout handles byes, publishes winners and safely reopens a final',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{capacity:8});for(let i=0;i<5;i++)await addTeam(category,i);
    await publishDraw(event);let c=(await detail(event.id)).categories[0];assert.equal(c.matches.length,7);assert.equal(c.matches.filter(m=>m.outcome==='BYE').length,3);
    c=await finishMatches(event);assert.equal(c.status,'COMPLETED');assert.equal(c.placements.length,2);
    const prior=(await customer(users[0],'get',`/tournaments/${event.id}/winners`).expect(200)).body.data[0];assert.equal(prior.placements.length,0);
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(200);
    assert.equal((await customer(users[0],'get',`/tournaments/${event.id}/winners`).expect(200)).body.data[0].placements.length,2);
    const final=c.matches.find(m=>!m.nextMatchId);await staff('post',`/tournaments/matches/${final.id}/reopen`,{version:final.version,reason:'Official correction requested'}).expect(200);
    assert.equal((await customer(users[0],'get',`/tournaments/${event.id}/winners`).expect(200)).body.data[0].placements.length,0);
  });
  test('round robin and group qualifiers generate valid charts and standings',async()=>{
    for(const format of ['ROUND_ROBIN','GROUP_KNOCKOUT']){
      const{event,category}=await eventAndCategory(format,{capacity:8,groupCount:2,qualifiersPerGroup:2});const count=format==='ROUND_ROBIN'?5:8;
      for(let i=0;i<count;i++)await addTeam(category,i);await publishDraw(event);
      let c=(await detail(event.id)).categories[0];assert.equal(c.matches.filter(m=>m.stage==='GROUP').length,format==='ROUND_ROBIN'?10:12);
      c=await finishMatches(event,'GROUP');
      if(c.status!=='COMPLETED'&&!c.matches.some(m=>m.stage==='KNOCKOUT'))await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'RESOLVE_TIE',version:c.version,reason:'Official order recorded after complete statistics',order:c.entries.filter(e=>e.status==='CONFIRMED').map(e=>e.id)}).expect(200);
      c=(await detail(event.id)).categories[0];
      if(format==='ROUND_ROBIN')assert.equal(c.status,'COMPLETED');else{assert.equal(c.matches.filter(m=>m.stage==='KNOCKOUT').length,3);assert.equal((await finishMatches(event)).status,'COMPLETED');}
    }
  });
  test('court/player reservations reject overlapping matches, bookings and maintenance',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{capacity:4});for(let i=0;i<4;i++)await addTeam(category,i);await publishDraw(event);
    let c=(await detail(event.id)).categories[0];const [a,b]=c.matches.filter(m=>m.round===1);const start=new Date(future.getTime()+3600000).toISOString();
    await staff('post',`/tournaments/matches/${a.id}/schedule`,{version:a.version,courtId:courts[0].id,startsAt:start,durationMinutes:90}).expect(200);
    await staff('post',`/tournaments/matches/${b.id}/schedule`,{version:b.version,courtId:courts[0].id,startsAt:start,durationMinutes:90}).expect(409);
    await assert.rejects(()=>prisma.booking.create({data:{id:'BK-GROWTH-CONFLICT',clubId:club.id,courtId:courts[0].id,userId:users[30].id,startTime:new Date(start),endTime:new Date(Date.parse(start)+3600000),durationMinutes:60,totalAmount:12,totalMinor:1200n,currencyCode:'BHD'}}),/GROWTH_SCHEDULE_CONFLICT/);
    await assert.rejects(()=>prisma.slotBlock.create({data:{clubId:club.id,courtId:courts[0].id,blockDate:new Date(start.slice(0,10)),reason:'Maintenance'}}),/GROWTH_SCHEDULE_CONFLICT/);
    const cOther=await eventAndCategory();await addTeam(cOther.category,0);await addTeam(cOther.category,1);await publishDraw(cOther.event);
    const other=(await detail(cOther.event.id)).categories[0].matches[0];await staff('post',`/tournaments/matches/${other.id}/schedule`,{version:other.version,courtId:courts[1].id,startsAt:start,durationMinutes:90}).expect(409);
  });
  test('loyalty starts disabled; configured enrollment creates a private real QR identity',async()=>{
    const p=(await staff('get','/loyalty/program').expect(200)).body.data;assert.equal(p.enabled,false);
    await customer(users[0],'post','/loyalty/enroll',{acceptedTerms:true}).expect(409);
    await staff('put','/loyalty/program',{...p,enabled:true,terms:'Test loyalty terms: eligible net paid completed bookings earn points.'}).expect(200);
    for(const u of users.slice(0,4))await customer(u,'post','/loyalty/enroll',{acceptedTerms:true}).expect(201);
    const card=(await customer(users[0],'get','/loyalty/me/card').expect(200)).body.data;assert.ok(card.qrPayload.startsWith('padel-loyalty:PTC-'));assert.equal(card.availablePoints,0);
    await staff('get',`/loyalty/accounts/${users[0].id}/card.svg`).expect('Content-Type',/svg/).expect(200);
    await customer(outsider,'get',`/loyalty/accounts/${users[0].id}`).expect(404);
  });
  test('booking earning and refund reversal are idempotent; spent points become recoverable debt',async()=>{
    const booking=await prisma.booking.create({data:{id:`BK-GROWTH-EARN-${randomUUID()}`,clubId:club.id,courtId:courts[0].id,userId:users[0].id,startTime:new Date(Date.now()-7200000),endTime:new Date(Date.now()-3600000),durationMinutes:60,totalAmount:12,totalMinor:1200n,currencyCode:'BHD',status:'COMPLETED',paymentStatus:'CONFIRMED',completedAt:new Date(Date.now()+1000)}});
    await loyalty.syncBookingLoyalty(booking.id);await loyalty.syncBookingLoyalty(booking.id);
    assert.equal((await customer(users[0],'get','/loyalty/me').expect(200)).body.data.availablePoints,120);
    const reward=(await staff('post','/loyalty/rewards',{title:'Test rental voucher',description:'Test reward',type:'EQUIPMENT',pointsCost:100,valueFils:1000,stock:1,perMemberLimit:1,validityDays:30,terms:'Test terms',isActive:true}).expect(201)).body.data;
    const key=randomUUID();const redemption=(await customer(users[0],'post',`/loyalty/rewards/${reward.id}/redeem`,{},key).expect(201)).body.data;
    assert.equal((await customer(users[0],'post',`/loyalty/rewards/${reward.id}/redeem`,{},key).expect(201)).body.data.id,redemption.id);
    await prisma.booking.update({where:{id:booking.id},data:{paymentStatus:'REFUNDED'}});await loyalty.syncBookingLoyalty(booking.id);await loyalty.syncBookingLoyalty(booking.id);
    const s=(await customer(users[0],'get','/loyalty/me').expect(200)).body.data;assert.equal(s.availablePoints,-100);assert.equal(s.debtPoints,100);
    const rows=(await customer(users[0],'get','/loyalty/me/transactions').expect(200)).body.data;assert.equal(rows.filter(r=>r.kind==='EARNED').length,1);assert.equal(rows.filter(r=>r.kind==='REVERSED').length,1);
    await assert.rejects(()=>prisma.loyaltyLedger.update({where:{id:rows[0].id},data:{points:99999}}),/append-only/);
  });
  test('reward stock and point spending cannot be duplicated concurrently; card replacement invalidates old code',async()=>{
    for(const u of users.slice(1,3))await staff('post',`/loyalty/accounts/${u.id}/adjust`,{points:300,reason:'Test credit for redemption concurrency'}).set('X-Idempotency-Key',randomUUID()).expect(200);
    const reward=(await staff('post','/loyalty/rewards',{title:'Last test reward',description:'Only one remaining',type:'MERCHANDISE',pointsCost:200,valueFils:2000,stock:1,perMemberLimit:1,validityDays:30,terms:'Test only',isActive:true}).expect(201)).body.data;
    const responses=await Promise.all(users.slice(1,3).map(u=>customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{},randomUUID())));assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
    assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,0);
    const prior=(await customer(users[1],'get','/loyalty/me/card').expect(200)).body.data;
    await staff('post',`/loyalty/accounts/${users[1].id}/card`,{action:'REPLACE_CARD',reason:'Old physical card was lost'}).expect(200);
    await staff('post','/loyalty/cards/lookup',{code:prior.qrPayload}).expect(404);
    const replaced=(await customer(users[1],'get','/loyalty/me/card').expect(200)).body.data;assert.notEqual(replaced.cardNumber,prior.cardNumber);assert.equal(replaced.availablePoints,prior.availablePoints);
  });
  test('simultaneous booking and match scheduling have only one winner',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{capacity:2});await addTeam(category,18);await addTeam(category,19);await publishDraw(event);
    const match=(await detail(event.id)).categories[0].matches[0],start=new Date(future.getTime()+6*3600000),end=new Date(start.getTime()+3600000);
    const book=prisma.booking.create({data:{id:`BK-RACE-${randomUUID()}`,clubId:club.id,courtId:courts[2].id,userId:users[35].id,startTime:start,endTime:end,durationMinutes:60,totalAmount:12,totalMinor:1200n,currencyCode:'BHD'}}).then(()=>true,err=>{assert.match(err.message,/GROWTH_SCHEDULE_CONFLICT/);return false;});
    const schedule=staff('post',`/tournaments/matches/${match.id}/schedule`,{version:match.version,courtId:courts[2].id,startsAt:start.toISOString(),durationMinutes:60}).then(r=>{assert.ok([200,409].includes(r.status));return r.status===200;});
    const results=await Promise.all([book,schedule]);assert.equal(results.filter(Boolean).length,1);
  });
  test('delayed earning uses the rule version at activity time; expiry and spending stay consistent',async()=>{
    const u=users[3],completedAt=new Date();
    const b=await prisma.booking.create({data:{id:`BK-VERSION-${randomUUID()}`,clubId:club.id,courtId:courts[1].id,userId:u.id,startTime:new Date(Date.now()-6*3600000),endTime:new Date(Date.now()-5*3600000),durationMinutes:60,totalAmount:12,totalMinor:1200n,currencyCode:'BHD',status:'COMPLETED',paymentStatus:'CONFIRMED',completedAt}});
    await new Promise(resolve=>setTimeout(resolve,10));
    const p=(await staff('get','/loyalty/program').expect(200)).body.data;
    await staff('put','/loyalty/program',{...p,rules:{...p.rules,pointsPerBhd:20}}).expect(200);
    await loyalty.syncBookingLoyalty(b.id);
    assert.equal((await customer(u,'get','/loyalty/me').expect(200)).body.data.availablePoints,120);
    const oldLot=await prisma.loyaltyLot.findFirst({where:{account:{userId:u.id}}});
    await prisma.loyaltyLot.update({where:{id:oldLot.id},data:{expiresAt:new Date(Date.now()-1000)}});
    assert.equal((await customer(u,'get','/loyalty/me').expect(200)).body.data.availablePoints,0);
    await staff('post','/loyalty/reconcile',{}).expect(200);await staff('post','/loyalty/reconcile',{}).expect(200);
    const rows=(await customer(u,'get','/loyalty/me/transactions').expect(200)).body.data;assert.equal(rows.filter(r=>r.kind==='EXPIRED').length,1);
    await staff('post',`/loyalty/accounts/${u.id}/adjust`,{points:300,reason:'Concurrency test setup credit'}).set('X-Idempotency-Key',randomUUID()).expect(200);
    const reward=(await staff('post','/loyalty/rewards',{title:'Points concurrency reward',description:'Test',type:'MERCHANDISE',pointsCost:200,valueFils:2000,stock:2,perMemberLimit:2,validityDays:30,terms:'Test',isActive:true}).expect(201)).body.data;
    const results=await Promise.all([customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{},randomUUID()),customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{},randomUUID())]);assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  });
  test('signup, birthday and qualified referral campaigns award once and reverse only qualifying referral awards',async()=>{
    for(const[type,bonus]of [['SIGNUP',100],['BIRTHDAY',50],['REFERRAL',80]])await staff('post','/loyalty/campaigns',{name:`Test ${type}`,type,bonusPoints:bonus,multiplierBps:10000,startsAt:new Date(Date.now()-86400000).toISOString(),endsAt:new Date(Date.now()+86400000).toISOString(),isActive:true}).expect(201);
    const ref=(await customer(users[1],'get','/loyalty/me/referrals').expect(200)).body.data.code;
    const mmdd=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Bahrain',month:'2-digit',day:'2-digit'}).format(new Date()).replace('/','-');
    const u=users[4];const enrollment={acceptedTerms:true,birthday:mmdd,referralCode:ref};
    await customer(u,'post','/loyalty/enroll',enrollment).expect(201);await customer(u,'post','/loyalty/enroll',enrollment).expect(201);
    assert.equal((await customer(u,'get','/loyalty/me').expect(200)).body.data.availablePoints,100);
    const b=await prisma.booking.create({data:{id:`BK-REFERRAL-${randomUUID()}`,clubId:club.id,courtId:courts[1].id,userId:u.id,startTime:new Date(Date.now()-9*3600000),endTime:new Date(Date.now()-8*3600000),durationMinutes:60,totalAmount:12,totalMinor:1200n,currencyCode:'BHD',status:'COMPLETED',paymentStatus:'CONFIRMED',completedAt:new Date(Date.now()+10)}});
    await loyalty.syncBookingLoyalty(b.id);await loyalty.syncBookingLoyalty(b.id);
    await staff('post','/loyalty/reconcile',{}).expect(200);await staff('post','/loyalty/reconcile',{}).expect(200);
    const rows=(await customer(u,'get','/loyalty/me/transactions').expect(200)).body.data;
    assert.equal(rows.filter(r=>r.reason.startsWith('Welcome bonus')).length,1);assert.equal(rows.filter(r=>r.reason.startsWith('Birthday bonus')).length,1);assert.equal(rows.filter(r=>r.reason.startsWith('Qualified referral')).length,1);
    await prisma.booking.update({where:{id:b.id},data:{paymentStatus:'REFUNDED'}});await loyalty.syncBookingLoyalty(b.id);
    assert.equal((await customer(u,'get','/loyalty/me').expect(200)).body.data.availablePoints,150);
  });
  test('published tournament awards are idempotent and result reopening compensates every participant',async()=>{
    for(const[type,bonus]of [['TOURNAMENT_WIN',500],['TOURNAMENT_PARTICIPATION',20]])await staff('post','/loyalty/campaigns',{name:`Test ${type}`,type,bonusPoints:bonus,multiplierBps:10000,startsAt:new Date(Date.now()-86400000).toISOString(),endsAt:new Date(Date.now()+86400000).toISOString(),isActive:true}).expect(201);
    const{event,category}=await eventAndCategory('KNOCKOUT',{capacity:2});await addTeam(category,0);await addTeam(category,1);await publishDraw(event);const c=await finishMatches(event);
    const before=await Promise.all(users.slice(0,4).map(async u=>(await customer(u,'get','/loyalty/me').expect(200)).body.data.availablePoints));
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(200);
    const current=(await detail(event.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:current.version}).expect(409);
    const winning=current.entries.find(e=>e.id===current.placements[0].entryId);
    for(let i=0;i<4;i++){const value=(await customer(users[i],'get','/loyalty/me').expect(200)).body.data.availablePoints;assert.equal(value-before[i],[winning.captainId,winning.partnerId].includes(users[i].id)?520:20);}
    const final=current.matches[0];await staff('post',`/tournaments/matches/${final.id}/reopen`,{version:final.version,reason:'Official result correction test'}).expect(200);
    for(let i=0;i<4;i++)assert.equal((await customer(users[i],'get','/loyalty/me').expect(200)).body.data.availablePoints,before[i]);
  });
  test('club-assessed levels are scoped, versioned and customer read-only',async()=>{
    const u=users[32];
    assert.equal((await customer(u,'get','/me/padel-level').expect(200)).body.data.level,null);
    await customer(u,'put',`/tournaments/players/${u.id}/level`,{level:3,version:0,reason:'Self assessment'}).expect(404);
    await staff('put',`/tournaments/players/${outsider.id}/level`,{level:3,version:0,reason:'Wrong club test'}).expect(404);
    await staff('put',`/tournaments/players/${u.id}/level`,{level:8,version:0,reason:'Invalid level test'}).expect(400);
    const saved=(await staff('put',`/tournaments/players/${u.id}/level`,{level:0,version:0,reason:'Coach assessed beginner'}).expect(200)).body.data;
    assert.equal(saved.level,0);assert.equal(saved.version,1);
    await staff('put',`/tournaments/players/${u.id}/level`,{level:4,version:0,reason:'Stale level test'}).expect(409);
    const mine=(await customer(u,'get','/me/padel-level').expect(200)).body.data;
    assert.equal(mine.level,0);assert.equal(mine.scale.id,'CLUB_0_7');assert.ok(!('assessedById' in mine));
    const audit=await prisma.auditLog.findFirst({where:{clubId:club.id,action:'ASSESS_PLAYER_LEVEL'},orderBy:{createdAt:'desc'}});assert.equal(audit.payload.previousLevel,null);assert.equal(audit.payload.level,0);
  });
  async function assess(u,level){const old=await prisma.tournamentPlayerLevel.findUnique({where:{clubId_userId:{clubId:club.id,userId:u.id}}});return staff('put',`/tournaments/players/${u.id}/level`,{level,version:old?.version??0,reason:'Coach assessed for tournament test'}).expect(200);}
  test('category restrictions check each player on registration and again at draw time',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{minLevel:2,maxLevel:4});
    await assess(users[32],3);
    await staff('post','/tournaments/entries',{categoryId:category.id,teamName:'Unrated partner test',captainId:users[32].id,partnerEmail:users[33].email,acceptedTerms:true,partnerConsentRecorded:true,notes:'Recorded test consent'}).set('X-Idempotency-Key',randomUUID()).expect(400);
    await assess(users[33],4.5);
    await staff('post','/tournaments/entries',{categoryId:category.id,teamName:'Outside range test',captainId:users[32].id,partnerEmail:users[33].email,acceptedTerms:true,partnerConsentRecorded:true,notes:'Recorded test consent'}).set('X-Idempotency-Key',randomUUID()).expect(400);
    for(const u of users.slice(32,36))await assess(u,3);
    await addTeam(category,16);await addTeam(category,17);
    await assess(users[33],4.5);
    let c=(await detail(event.id)).categories[0];assert.equal(c.entries[0].roster.find(p=>p.id===users[33].id).level,4.5);
    await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'RANDOM'}).expect(400);
    assert.equal((await detail(event.id)).categories[0].matches.length,0);
    await assess(users[33],3);c=(await detail(event.id)).categories[0];
    await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'LEVEL'}).expect(200);
  });
  test('manual draft preserves chosen opponents, advances byes, stays hidden and locks after publication',async()=>{
    const{event,category}=await eventAndCategory();
    const teams=[];for(const i of [16,17,18])teams.push(await addTeam(category,i));
    let c=(await detail(event.id)).categories[0];const slots=[teams[1].id,teams[0].id,teams[2].id,null];
    await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'MANUAL',slots:[teams[0].id,teams[0].id,teams[1].id,null]}).expect(400);
    const draft=(await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'MANUAL',slots}).expect(200)).body.data;
    assert.deepEqual(draft.matches.filter(m=>m.round===1).flatMap(m=>[m.teamAId,m.teamBId]),slots);
    const bye=draft.matches.find(m=>m.outcome==='BYE');assert.equal(bye.winnerId,teams[2].id);assert.equal(draft.matches.find(m=>m.id===bye.nextMatchId).teamBId,teams[2].id);
    assert.equal((await customer(users[32],'get',`/tournaments/${event.id}`).expect(200)).body.data.categories[0].matches.length,0);
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_DRAW',version:draft.version}).expect(200);
    c=(await detail(event.id)).categories[0];
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'RESET_DRAFT_DRAW',version:c.version}).expect(409);
    await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'MANUAL',slots}).expect(409);
    const before=c.entries.find(e=>e.id===teams[0].id).roster;await assess(users[32],6);
    assert.deepEqual((await detail(event.id)).categories[0].entries.find(e=>e.id===teams[0].id).roster,before);
    const mobileEvent=(await customer(users[32],'get',`/tournaments/${event.id}`).expect(200)).body.data;
    assert.equal(mobileEvent.categories[0].entries.find(e=>e.id===teams[0].id).teamLevel,3);assert.ok(!('roster' in mobileEvent.categories[0].entries[0]));
    await finishMatches(event);assert.equal((await detail(event.id)).categories[0].status,'COMPLETED');
  });
  test('manual group placement and level-seeded automatic draws use actual confirmed entries',async()=>{
    const {event,category}=await eventAndCategory('GROUP_KNOCKOUT',{groupCount:2,qualifiersPerGroup:1});
    const teams=[];for(const i of [16,17,18,19]){for(const u of users.slice(i*2,i*2+2))await assess(u,i-15);teams.push(await addTeam(category,i));}
    let c=(await detail(event.id)).categories[0];
    const groups={'Group A':[teams[0].id,teams[3].id],'Group B':[teams[1].id,teams[2].id]};
    await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'MANUAL',groups}).expect(200);
    c=(await detail(event.id)).categories[0];for(const m of c.matches)assert.ok(groups[m.group].includes(m.teamAId)&&groups[m.group].includes(m.teamBId));
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'RESET_DRAFT_DRAW',version:c.version}).expect(200);
    c=(await detail(event.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'LEVEL'}).expect(200);
    c=(await detail(event.id)).categories[0];assert.equal(c.matches.length,2);
    const memberships=c.matches.map(m=>[m.teamAId,m.teamBId]);assert.ok(memberships.some(pair=>pair.includes(teams[3].id)&&pair.includes(teams[0].id)));
  });

  async function pointBalance(u){return(await customer(u,'get','/loyalty/me').expect(200)).body.data.availablePoints;}
  async function preparePoints(u){
    if(!await prisma.loyaltyAccount.findUnique({where:{clubId_userId:{clubId:club.id,userId:u.id}}}))await customer(u,'post','/loyalty/enroll',{acceptedTerms:true}).expect(201);
    await staff('post',`/loyalty/accounts/${u.id}/adjust`,{points:1000,reason:'Tournament fee test setup'}).set('X-Idempotency-Key',randomUUID()).expect(200);
  }
  test('creation can atomically include singles, format, fee policy, grades and structured prizes',async()=>{
    const before=await prisma.tournamentEvent.count({where:{clubId:club.id}});
    const body={title:'All settings at creation',venue:'Test venue',startsAt:future.toISOString(),endsAt:later.toISOString(),registrationOpensAt:new Date(Date.now()-86400000).toISOString(),registrationClosesAt:new Date(Date.now()+5*86400000).toISOString(),rules:'Published club format rules',refundPolicy:'Contact staff for refunds',initialCategory:{name:'Singles C',playType:'SINGLES',format:'ROUND_ROBIN',capacity:8,entryMode:'POINTS',entryPoints:100,entryFeeFils:0,allowedLevelCodes:['C','C+'],prizeDefinitions:[{position:1,type:'RACKET',title:'Champion racket',quantity:1,allocation:'PER_PLAYER'}]}};
    const e=(await staff('post','/tournaments',body).expect(201)).body.data;
    const c=(await detail(e.id)).categories[0];assert.equal(c.playType,'SINGLES');assert.equal(c.entryMode,'POINTS');assert.equal(c.prizeDefinitions[0].type,'RACKET');assert.ok(c.prizeDefinitions[0].key);
    await staff('post','/tournaments',{...body,initialCategory:{...body.initialCategory,entryMode:'FREE'}}).expect(400);
    assert.equal(await prisma.tournamentEvent.count({where:{clubId:club.id}}),before+1);
  });
  test('singles supports knockout, round robin and groups without partner invitations or null-user awards',async()=>{
    for(const format of ['KNOCKOUT','ROUND_ROBIN','GROUP_KNOCKOUT']){
      const{event,category}=await eventAndCategory(format,{playType:'SINGLES',capacity:8,groupCount:2,qualifiersPerGroup:1});
      for(const u of users.slice(24,format==='GROUP_KNOCKOUT'?28:27)){
        const entry=(await customer(u,'post',`/tournaments/${event.id}/entries`,{categoryId:category.id,teamName:u.fullName,acceptedTerms:true},randomUUID()).expect(201)).body.data;
        assert.equal(entry.partnerId,null);assert.equal(entry.partnerStatus,'NOT_REQUIRED');assert.equal(entry.roster.length,1);assert.equal(entry.payments.length,1);assert.equal(entry.status,'CONFIRMED');
      }
      await customer(users[28],'post',`/tournaments/${event.id}/entries`,{categoryId:category.id,teamName:'Invalid partner in singles',acceptedTerms:true,partnerEmail:users[29].email},randomUUID()).expect(400);
      await publishDraw(event);let c=await finishMatches(event);assert.equal(c.status,'COMPLETED');
      await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(200);
    }
  });
  test('letter eligibility requires a real letter assessment and stays separate from numeric ratings',async()=>{
    for(const [u,levelCode]of [[users[24],'C'],[users[25],'C+']])await staff('put',`/tournaments/players/${u.id}/level`,{level:null,levelCode,version:0,reason:'Coach letter category assessment'}).expect(200);
    const{event,category}=await eventAndCategory('KNOCKOUT',{playType:'SINGLES',allowedLevelCodes:['C','C+']});
    await customer(users[26],'post',`/tournaments/${event.id}/entries`,{categoryId:category.id,teamName:'Unassessed letter',acceptedTerms:true},randomUUID()).expect(400);
    for(const u of users.slice(24,26))await customer(u,'post',`/tournaments/${event.id}/entries`,{categoryId:category.id,teamName:u.fullName,acceptedTerms:true},randomUUID()).expect(201);
    const c=(await detail(event.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,mode:'LEVEL'}).expect(200);
    const profile=(await customer(users[24],'get','/me/padel-level').expect(200)).body.data;assert.equal(profile.level,null);assert.equal(profile.levelCode,'C');
  });
  test('each doubles player pays their own exact mixed fee share; retries never charge twice',async()=>{
    const captain=users[26],partner=users[27];for(const u of [captain,partner])await preparePoints(u);
    const before=await Promise.all([pointBalance(captain),pointBalance(partner)]);
    const{event,category}=await eventAndCategory('KNOCKOUT',{entryMode:'MIXED',entryFeeFils:1001,entryPoints:201});
    const entry=(await customer(captain,'post',`/tournaments/${event.id}/entries`,{categoryId:category.id,teamName:'Split fee doubles',partnerEmail:partner.email,acceptedTerms:true},randomUUID()).expect(201)).body.data;
    assert.deepEqual([captain,partner].map(u=>entry.payments.find(p=>p.userId===u.id)).map(p=>[p.amountFils,p.pointsCost]),[[501,101],[500,100]]);
    await customer(captain,'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:true}).expect(409);
    await customer(partner,'post',`/tournament-invitations/${entry.id}/respond`,{accept:true}).expect(200);
    await customer(users[28],'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:true}).expect(404);
    await customer(captain,'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:false}).expect(400);
    const results=await Promise.all([customer(captain,'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:true}),customer(captain,'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:true})]);assert.deepEqual(results.map(r=>r.status),[200,200]);assert.equal(await pointBalance(captain),before[0]-101);assert.equal(await pointBalance(partner),before[1]);
    await staff('post',`/tournaments/entries/${entry.id}/actions`,{action:'CASH_RECEIVED',reason:'Missing payer test'}).expect(400);
    await staff('post',`/tournaments/entries/${entry.id}/actions`,{action:'CASH_RECEIVED',payerUserId:captain.id,reference:'Receipt C',reason:'Captain paid own cash share'}).expect(200);
    await staff('post',`/tournaments/entries/${entry.id}/actions`,{action:'CASH_RECEIVED',payerUserId:partner.id,reference:'Receipt P',reason:'Partner paid own cash share'}).expect(200);
    let current=(await detail(event.id)).categories[0].entries[0];assert.equal(current.status,'HELD');
    await staff('post',`/tournaments/entries/${entry.id}/actions`,{action:'PAY_POINTS',payerUserId:partner.id,reason:'Missing authorization test'}).expect(400);
    current=(await customer(partner,'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:true}).expect(200)).body.data;assert.equal(current.status,'CONFIRMED');assert.equal(current.pointsPaid,201);assert.equal(current.cashPaidFils,1001);assert.equal(await pointBalance(partner),before[1]-100);
    await customer(captain,'post',`/tournament-entries/${entry.id}/withdraw`,{reason:'Customer withdrawal test'}).expect(200);
    assert.deepEqual(await Promise.all([pointBalance(captain),pointBalance(partner)]),before);
    current=(await detail(event.id)).categories[0].entries[0];assert.equal(current.paymentStatus,'REFUND_DUE');assert.equal(current.pointsRefunded,201);
    await staff('post',`/tournaments/entries/${entry.id}/actions`,{action:'REFUND_RECORDED',reference:'Both cash shares refunded',reason:'Returned cash to both players'}).expect(200);
  });
  test('honorary/free passes waive fees without byes or bypassing registration checks',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{entryMode:'MIXED',entryFeeFils:2000,entryPoints:200,capacity:2});
    const base={categoryId:category.id,teamName:'Invalid honorary request',partnerEmail:users[25].email,acceptedTerms:true,entryType:'HONORARY',waiverReason:'Guest of club'};
    await customer(users[24],'post',`/tournaments/${event.id}/entries`,base,randomUUID()).expect(403);
    await staff('post','/tournaments/entries',{...base,captainId:users[24].id,partnerConsentRecorded:true,notes:'Both accepted club rules',waiverReason:''}).set('X-Idempotency-Key',randomUUID()).expect(400);
    const honorary=await addTeam(category,12,{entryType:'HONORARY',waiverReason:'Honorary invited pair'}),pass=await addTeam(category,13,{entryType:'FREE_PASS',waiverReason:'Sponsor invitation'});
    assert.equal(honorary.paymentStatus,'WAIVED');assert.equal(pass.paymentStatus,'WAIVED');assert.equal(honorary.status,'CONFIRMED');
    await customer(users[24],'post',`/tournament-entries/${honorary.id}/pay-points`,{acceptedPointsPayment:true}).expect(409);
    await publishDraw(event);const c=(await detail(event.id)).categories[0];assert.equal(c.matches.length,1);assert.ok(!c.matches.some(m=>m.outcome==='BYE'));
    assert.equal(await prisma.loyaltyLedger.count({where:{reference:honorary.id,kind:'TOURNAMENT_ENTRY'}}),0);
  });
  test('expiry refunds each paid points share once and insufficient funds cannot partially settle',async()=>{
    const u=users[28],partner=users[29];for(const player of [u,partner])await preparePoints(player);
    const{event,category}=await eventAndCategory('KNOCKOUT',{entryMode:'POINTS',entryFeeFils:0,entryPoints:200});
    const entry=await addTeam(category,14),before=await pointBalance(u);
    await customer(u,'post',`/tournament-entries/${entry.id}/pay-points`,{acceptedPointsPayment:true}).expect(200);
    await prisma.tournamentEntry.update({where:{id:entry.id},data:{holdExpiresAt:new Date(Date.now()-1000)}});
    let c=(await detail(event.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version}).expect(409);
    // A failing draw rolls back the expiry sweep; a successful subsequent registration commits it.
    await addTeam(category,16);assert.equal(await pointBalance(u),before);
    await addTeam(category,17);assert.equal(await pointBalance(u),before);
    assert.equal(await prisma.loyaltyLedger.count({where:{reference:entry.id,kind:'RETURNED'}}),1);
    const other=await eventAndCategory('KNOCKOUT',{playType:'SINGLES',entryMode:'POINTS',entryFeeFils:0,entryPoints:100000});
    const single=(await customer(u,'post',`/tournaments/${other.event.id}/entries`,{categoryId:other.category.id,teamName:'Insufficient points',acceptedTerms:true},randomUUID()).expect(201)).body.data;
    await customer(u,'post',`/tournament-entries/${single.id}/pay-points`,{acceptedPointsPayment:true}).expect(409);assert.equal(await pointBalance(u),before);assert.equal((await detail(other.event.id)).categories[0].entries[0].pointsPaid,0);
  });
  test('structured prizes issue once, split points correctly, and reverse on corrected results',async()=>{
    for(const u of users.slice(24,28))await preparePoints(u);
    const {event,category}=await eventAndCategory('KNOCKOUT',{capacity:2,prizeDefinitions:[{position:1,type:'POINTS',title:'Champion points',points:101,quantity:1,allocation:'PER_ENTRY'},{position:1,type:'RACKET',title:'Winner rackets',quantity:1,allocation:'PER_PLAYER'},{position:2,type:'CASH',title:'Runner up cash',valueFils:10000,quantity:1,allocation:'PER_ENTRY'}]});
    await addTeam(category,12);await addTeam(category,13);await publishDraw(event);let c=await finishMatches(event);
    assert.equal(c.prizeAwards.length,0);await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(200);c=(await detail(event.id)).categories[0];assert.equal(c.prizeAwards.length,3);
    const points=c.prizeAwards.find(p=>p.snapshot.type==='POINTS');assert.equal(points.status,'FULFILLED');assert.deepEqual(points.snapshot.recipients.map(r=>r.points),[51,50]);
    const rows=await prisma.loyaltyLedger.findMany({where:{reference:`prize:${points.id}`,kind:'PRIZE'}});assert.deepEqual(rows.map(r=>r.points).sort(),[50,51]);assert.ok(rows.every(r=>r.qualifyingPoints===0));
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(409);assert.equal(await prisma.tournamentPrizeAward.count({where:{categoryId:c.id}}),3);
    const racket=c.prizeAwards.find(p=>p.snapshot.type==='RACKET');await staff('post',`/tournaments/prizes/${racket.id}/fulfill`,{categoryVersion:c.version,reason:'Handed over to both winners'}).expect(400);
    await staff('post',`/tournaments/prizes/${racket.id}/fulfill`,{categoryVersion:c.version,reference:'Signed handover 01',reason:'Handed over to both winners'}).expect(200);
    await staff('post',`/tournaments/prizes/${racket.id}/fulfill`,{categoryVersion:c.version,reference:'Signed handover 01',reason:'Idempotent handover retry'}).expect(200);
    const final=c.matches[0];await staff('post',`/tournaments/matches/${final.id}/reopen`,{version:final.version,reason:'Official score correction'}).expect(200);c=(await detail(event.id)).categories[0];assert.equal(c.prizeAwards.find(p=>p.id===racket.id).status,'RECOVERY_REQUIRED');assert.equal(c.prizeAwards.find(p=>p.id===points.id).status,'REVOKED');
    assert.equal(await prisma.loyaltyLedger.count({where:{kind:'REVERSED',reference:`prize:${points.id}`}}),2);
    await staff('post',`/tournaments/prizes/${racket.id}/fulfill`,{action:'RECOVER',categoryVersion:c.version,reference:'Recovery receipt 01',reason:'Recovered both rackets'}).expect(200);
    assert.equal((await detail(event.id)).categories[0].prizeAwards.find(p=>p.id===racket.id).status,'RECOVERED');
    assert.ok((await customer(users[24],'get','/me/tournament-prizes').expect(200)).body.data.length>0);
  });

  test('pending points prizes can be fulfilled after enrollment; court prizes require valid winner bookings',async()=>{
    const u=users[30],v=users[31];
    const {event,category}=await eventAndCategory('KNOCKOUT',{playType:'SINGLES',capacity:2,prizeDefinitions:[{position:1,type:'POINTS',title:'Club champion points',points:150,allocation:'PER_PLAYER'},{position:1,type:'COURT_TIME',title:'Champion court hour',minutes:60,allocation:'PER_ENTRY'},{position:2,type:'CASH',title:'Runner-up cash prize',valueFils:5000,allocation:'PER_ENTRY'}]});
    for(const player of [u,v])await customer(player,'post',`/tournaments/${event.id}/entries`,{categoryId:category.id,teamName:player.fullName,acceptedTerms:true},randomUUID()).expect(201);
    await publishDraw(event);let c=await finishMatches(event);await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(200);c=(await detail(event.id)).categories[0];
    const award=c.prizeAwards.find(p=>p.snapshot.type==='POINTS'),courtPrize=c.prizeAwards.find(p=>p.snapshot.type==='COURT_TIME'),cash=c.prizeAwards.find(p=>p.snapshot.type==='CASH');assert.equal(award.status,'PENDING');
    await staff('post',`/tournaments/prizes/${award.id}/fulfill`,{categoryVersion:c.version,reason:'Winner has not enrolled yet'}).expect(400);
    const winner=c.entries.find(e=>e.id===award.entryId),player=users.find(p=>p.id===winner.captainId);await customer(player,'post','/loyalty/enroll',{acceptedTerms:true}).expect(201);const before=await pointBalance(player);
    await staff('post',`/tournaments/prizes/${award.id}/fulfill`,{categoryVersion:c.version,reason:'Winner enrolled; issue points'}).expect(200);await staff('post',`/tournaments/prizes/${award.id}/fulfill`,{categoryVersion:c.version,reason:'Safe issue retry'}).expect(200);assert.equal(await pointBalance(player),before+150);
    await staff('post',`/tournaments/prizes/${courtPrize.id}/fulfill`,{categoryVersion:c.version,reason:'Invalid booking must be rejected',reference:'missing-booking'}).expect(400);
    const start=new Date(Date.now()+40*86400000),end=new Date(start.getTime()+60*60000);
    const booking=await prisma.booking.create({data:{id:`BK-PRIZE-${randomUUID()}`,clubId:club.id,courtId:courts[0].id,userId:player.id,startTime:start,endTime:end,durationMinutes:60,totalAmount:0,totalMinor:0n,currencyCode:'BHD',status:'CONFIRMED',paymentStatus:'CONFIRMED'}});
    await staff('post',`/tournaments/prizes/${courtPrize.id}/fulfill`,{categoryVersion:c.version,reason:'Winner court time booked and waived',reference:booking.id}).expect(200);
    await staff('post',`/tournaments/prizes/${cash.id}/fulfill`,{categoryVersion:c.version,reason:'Cash payout recorded',reference:'Signed cash receipt'}).expect(200);
    const own=(await customer(player,'get','/me/tournament-prizes').expect(200)).body.data;assert.ok(own.some(p=>p.id===award.id));assert.ok(own.every(p=>!('reason' in p)&&!('reference' in p)));
    const current=await detail(event.id);await staff('post',`/tournaments/${event.id}/actions`,{action:'CANCEL',version:current.version,reason:'Event cancelled after publication test'}).expect(200);
    assert.equal(await pointBalance(player),before);c=(await detail(event.id)).categories[0];assert.equal(c.prizeAwards.find(p=>p.id===courtPrize.id).status,'RECOVERY_REQUIRED');assert.equal(c.prizeAwards.find(p=>p.id===cash.id).status,'RECOVERY_REQUIRED');
  });

  const categoryInput=(c,extra={})=>({...Object.fromEntries(['name','playType','format','capacity','entryFeeFils','entryMode','entryPoints','allowedLevelCodes','prizeDefinitions','eligibility','minLevel','maxLevel','approvalRequired','waitlistEnabled','holdMinutes','groupCount','qualifiersPerGroup','minRestMinutes','scoreRules','version'].map(k=>[k,c[k]])),...extra});
  const eventInput=(e,extra={})=>({...Object.fromEntries(['title','description','venue','bannerUrl','startsAt','endsAt','registrationOpensAt','registrationClosesAt','rules','refundPolicy','prizes','announcement','version'].map(k=>[k,e[k]])),...extra});
  test('combined tournament editing changes future fees and prizes without rewriting registered player charges',async()=>{
    const{event,category}=await eventAndCategory();const first=await addTeam(category,0);let e=await detail(event.id),c=e.categories[0];
    const updated=eventInput(e,{title:'Edited event with fees',categoryUpdate:{id:c.id,data:categoryInput(c,{entryMode:'MIXED',entryFeeFils:10000,entryPoints:200,prizeDefinitions:[{position:1,type:'BALLS',title:'New champion balls',quantity:2}]})}});
    await staff('put',`/tournaments/${e.id}`,updated).expect(200);e=await detail(e.id);c=e.categories[0];assert.equal(e.title,'Edited event with fees');assert.equal(c.entryPoints,200);assert.equal(c.entries[0].amountFils,0);assert.equal(c.entries[0].pointsCost,0);assert.equal(c.entries[0].status,'CONFIRMED');assert.equal(c.entries[0].payments.length,2);
    const next=await addTeam(c,1);assert.equal(next.amountFils,10000);assert.equal(next.pointsCost,200);assert.equal(next.status,'HELD');
    await staff('put',`/tournaments/${e.id}`,eventInput(e,{title:'Must roll back',categoryUpdate:{id:c.id,data:categoryInput(c,{playType:'SINGLES'})}})).expect(409);assert.equal((await detail(e.id)).title,'Edited event with fees');
    assert.equal((await detail(e.id)).categories[0].entries.find(x=>x.id===first.id).amountFils,0);
  });
  test('finished tournaments allow additional prizes but preserve already published prize snapshots',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{capacity:2});await addTeam(category,0);await addTeam(category,1);await publishDraw(event);let c=await finishMatches(event);await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_WINNERS',version:c.version}).expect(200);c=(await detail(event.id)).categories[0];
    await staff('put',`/tournaments/${event.id}/categories/${c.id}`,categoryInput(c,{prizeDefinitions:[{position:1,type:'POINTS',title:'Additional champion points',points:50,allocation:'PER_PLAYER'}]})).expect(200);c=(await detail(event.id)).categories[0];assert.equal(c.prizeAwards.length,1);assert.equal(c.prizeAwards[0].status,'FULFILLED');
    await staff('put',`/tournaments/${event.id}/categories/${c.id}`,categoryInput(c,{prizeDefinitions:[]})).expect(409);
    await staff('put',`/tournaments/${event.id}/categories/${c.id}`,categoryInput(c,{entryMode:'BHD',entryFeeFils:1000})).expect(200);const current=(await detail(event.id)).categories[0];assert.equal(current.prizeAwards.length,1);assert.equal(current.entries[0].amountFils,0);
  });
  test('generated and published unplayed draws can be manually edited with audited schedule release',async()=>{
    const{event,category}=await eventAndCategory('KNOCKOUT',{capacity:4});const teams=[];for(let i=0;i<4;i++)teams.push(await addTeam(category,i));let c=(await detail(event.id)).categories[0];await staff('post',`/tournaments/categories/${c.id}/draw`,{version:c.version,random:false}).expect(200);c=(await detail(event.id)).categories[0];const slots=teams.map(e=>e.id);
    await staff('put',`/tournaments/categories/${c.id}/draw`,{version:c.version,reason:'Manual organizer pairing review',slots}).expect(200);c=(await detail(event.id)).categories[0];assert.deepEqual(c.matches.filter(m=>m.round===1).flatMap(m=>[m.teamAId,m.teamBId]),slots);
    await staff('post',`/tournaments/categories/${c.id}/actions`,{action:'PUBLISH_DRAW',version:c.version}).expect(200);c=(await detail(event.id)).categories[0];const first=c.matches.find(m=>m.round===1),start=new Date(future);start.setUTCDate(start.getUTCDate()+1);start.setUTCHours(14,0,0,0);
    await staff('post',`/tournaments/matches/${first.id}/schedule`,{version:first.version,courtId:courts[2].id,startsAt:start.toISOString(),durationMinutes:90}).expect(200);
    const before=(await detail(event.id)).categories[0];await staff('put',`/tournaments/categories/${c.id}/draw`,{version:before.version,reason:'Published pairing correction',slots:[slots[0],slots[2],slots[1],slots[3]]}).expect(200);c=(await detail(event.id)).categories[0];assert.ok(c.drawPublishedAt);assert.ok(c.matches.every(m=>!m.courtId&&!m.startsAt));assert.ok(c.matches.every(m=>m.id!==first.id));
    const m=c.matches.find(m=>m.round===1);await staff('post',`/tournaments/matches/${m.id}/result`,{version:m.version,outcome:'PLAYED',score:[[6,4],[6,3]],reason:'Verified actual score'}).expect(200);c=(await detail(event.id)).categories[0];await staff('put',`/tournaments/categories/${c.id}/draw`,{version:c.version,reason:'Must not erase scores',slots}).expect(409);
    assert.ok(await prisma.auditLog.count({where:{clubId:club.id,action:'EDIT_DRAW',entityId:c.id}})>=2);
  });
  test('qualifier knockout editing preserves group results and rejects duplicates',async()=>{
    const{event,category}=await eventAndCategory('GROUP_KNOCKOUT',{capacity:4,groupCount:2,qualifiersPerGroup:2});for(let i=0;i<4;i++)await addTeam(category,i);await publishDraw(event);let c=await finishMatches(event,'GROUP');const groups=c.matches.filter(m=>m.stage==='GROUP'),ids=c.matches.filter(m=>m.stage==='KNOCKOUT'&&m.round===1).flatMap(m=>[m.teamAId,m.teamBId]);assert.equal(ids.length,4);
    await staff('put',`/tournaments/categories/${c.id}/draw`,{version:c.version,scope:'KNOCKOUT',reason:'Invalid duplicate qualifier test',slots:[ids[0],ids[0],ids[2],ids[3]]}).expect(400);
    await staff('put',`/tournaments/categories/${c.id}/draw`,{version:c.version,scope:'KNOCKOUT',reason:'Organizer cross-group pairing review',slots:[ids[0],ids[2],ids[1],ids[3]]}).expect(200);c=(await detail(event.id)).categories[0];assert.deepEqual(c.matches.filter(m=>m.stage==='GROUP'),groups);
  });
  async function openRewardBookings(){const old=await prisma.clubSettings.findUnique({where:{clubId:club.id}});await prisma.clubSettings.upsert({where:{clubId:club.id},create:{clubId:club.id,currencyCode:'BHD',timezone:'Asia/Bahrain',leadTimeMinutes:0,metadata:{bookingsOpen:true}},update:{leadTimeMinutes:0,metadata:{...old?.metadata,bookingsOpen:true}}});}
  const rewardStart=(days=20,hour=10)=>{const d=new Date(Date.now()+days*86400000);d.setUTCHours(hour,0,0,0);return d.toISOString();};
  async function directReward(extra={}){return(await staff('post','/loyalty/rewards',{title:'Bookable court time',description:'Choose an available court',type:'COURT_TIME',courtBookingEnabled:true,courtMinutes:60,pointsCost:100,valueFils:0,stock:10,perMemberLimit:5,validityDays:90,terms:'Club booking policies apply',isActive:true,...extra}).expect(201)).body.data;}
  test('customers book real available court time with points atomically and retries return the same booking',async()=>{
    await openRewardBookings();const u=users[6];await preparePoints(u);const before=await pointBalance(u),reward=await directReward(),key=randomUUID(),body={courtId:courts[0].id,startTime:rewardStart(),rewardVersion:reward.version,acceptedPointsCost:100,acceptedTerms:true};
    const row=(await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,body,key).expect(201)).body.data;assert.equal(row.status,'BOOKED');assert.ok(row.bookingId.startsWith('RWD-'));assert.equal(await pointBalance(u),before-100);
    const retry=(await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,body,key).expect(201)).body.data;assert.equal(retry.bookingId,row.bookingId);assert.equal(await pointBalance(u),before-100);
    await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,{...body,startTime:rewardStart(20,12)},key).expect(409);
    const booking=await prisma.booking.findUnique({where:{id:row.bookingId}});assert.equal(booking.totalMinor,0n);assert.equal(booking.status,'CONFIRMED');assert.equal(booking.durationMinutes,60);
    const response=await request(app).get(`/api/mobile/v1/bookings/${booking.id}`).set('Authorization',`Bearer ${tokens.get(u.id)}`).expect(200);assert.equal(response.body.id,booking.id);
    await request(app).post(`/api/mobile/v1/bookings/${booking.id}/reschedule`).set('Authorization',`Bearer ${tokens.get(u.id)}`).send({startTime:rewardStart(20,12),durationMinutes:120}).expect(409);
    await staff('post',`/loyalty/redemptions/${row.id}/actions`,{action:'CANCEL',reason:'Customer requested cancellation through the club'}).expect(200);await staff('post',`/loyalty/redemptions/${row.id}/actions`,{action:'CANCEL',reason:'Safe cancellation retry'}).expect(200);assert.equal(await pointBalance(u),before);assert.equal((await prisma.booking.findUnique({where:{id:booking.id}})).status,'CANCELLED');
  });
  test('court reward availability races and invalid requests never deduct points or stock',async()=>{
    const a=users[7],b=users[8];for(const u of [a,b])await preparePoints(u);const balances=await Promise.all([pointBalance(a),pointBalance(b)]),reward=await directReward(),body={courtId:courts[1].id,startTime:rewardStart(21,12),rewardVersion:reward.version,acceptedPointsCost:100,acceptedTerms:true};
    const responses=await Promise.all([customer(a,'post',`/loyalty/rewards/${reward.id}/book-court`,body,randomUUID()),customer(b,'post',`/loyalty/rewards/${reward.id}/book-court`,body,randomUUID())]);assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
    const after=await Promise.all([pointBalance(a),pointBalance(b)]);assert.equal(balances[0]+balances[1]-after[0]-after[1],100);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,9);
    await customer(a,'post',`/loyalty/rewards/${reward.id}/book-court`,{...body,startTime:rewardStart(22),acceptedPointsCost:1},randomUUID()).expect(409);
    const otherCourt=await prisma.court.create({data:{clubId:otherClub.id,name:'Other club court',surface:'INDOOR',basePrice:12}});await customer(a,'post',`/loyalty/rewards/${reward.id}/book-court`,{...body,courtId:otherCourt.id},randomUUID()).expect(404);assert.deepEqual(await Promise.all([pointBalance(a),pointBalance(b)]),after);
    await customer(a,'post',`/loyalty/rewards/${reward.id}/redeem`,{},randomUUID()).expect(400);
  });
  test('staff booking cancellation returns court reward points once and ordinary booking edits cannot bypass it',async()=>{
    const u=users[9];await preparePoints(u);const before=await pointBalance(u),reward=await directReward(),row=(await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,{courtId:courts[2].id,startTime:rewardStart(23),rewardVersion:reward.version,acceptedPointsCost:100,acceptedTerms:true},randomUUID()).expect(201)).body.data;
    const core=(method,path,body)=>{const req=request(app)[method]('/api/bookings/'+row.bookingId+path).set('Cookie',adminCookie).set('X-Auth-Portal','admin').set('Origin','http://localhost:5173');return body?req.send(body):req;};
    await core('patch','',{durationMinutes:120}).expect(409);await core('delete','').expect(409);await core('post','/payment-intent',{}).expect(409);
    await core('post','/cancel',{reason:'Actual customer cancellation'}).expect(200);await core('post','/cancel',{reason:'Duplicate cancellation retry'}).expect(200);assert.equal(await pointBalance(u),before);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,10);
  });
  test('demo examples create ready and finished tournaments plus rewards once and preserve admin edits',async()=>{
    const result=(await staff('post','/tournaments/demo-examples',{}).expect(200)).body.data;assert.equal(result.created,true);assert.equal(result.eventIds.length,2);
    const ready=await detail(result.eventIds[0]),finished=await detail(result.eventIds[1]);assert.ok(new Date(ready.startsAt)<new Date());assert.equal(ready.categories[0].status,'DRAW_PUBLISHED');assert.equal(ready.categories[0].entries.length,4);assert.equal(finished.categories[0].status,'COMPLETED');assert.ok(finished.categories[0].winnersPublishedAt);
    await staff('put',`/tournaments/${ready.id}`,eventInput(ready,{title:'Demo edited by admin'})).expect(200);const again=(await staff('post','/tournaments/demo-examples',{}).expect(200)).body.data;assert.equal(again.created,false);assert.equal((await detail(ready.id)).title,'Demo edited by admin');assert.equal(await prisma.loyaltyReward.count({where:{clubId:club.id,title:{startsWith:'Demo:'}}}),3);
    const profiles=await prisma.user.findMany({where:{email:{startsWith:'showcase.player'}}});assert.equal(profiles.length,8);assert.ok(profiles.every(p=>p.passwordHash===null));
  });

  test('court reward policy failures leave balances and stock unchanged and completed redemptions earn no extra points',async()=>{
    const u=users[10];await preparePoints(u);const before=await pointBalance(u),reward=await directReward({courtIds:[courts[0].id]}),base={courtId:courts[0].id,startTime:rewardStart(25,10),rewardVersion:reward.version,acceptedPointsCost:100,acceptedTerms:true};
    await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,{...base,courtId:courts[1].id},randomUUID()).expect(400);
    await prisma.clubSettings.update({where:{clubId:club.id},data:{metadata:{bookingsOpen:false}}});await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,base,randomUUID()).expect(403);await openRewardBookings();
    const day=new Date(base.startTime).getUTCDay(),segment=await prisma.courtSlotTemplate.findFirst({where:{courtId:courts[0].id,dayOfWeek:day,startLocalTime:'10:30'}});await prisma.courtSlotTemplate.update({where:{id:segment.id},data:{isActive:false}});
    await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,base,randomUUID()).expect(409);await prisma.courtSlotTemplate.update({where:{id:segment.id},data:{isActive:true}});
    const expensive=await directReward({pointsCost:100000});await customer(u,'post',`/loyalty/rewards/${expensive.id}/book-court`,{...base,rewardVersion:expensive.version,acceptedPointsCost:100000},randomUUID()).expect(409);
    assert.equal(await pointBalance(u),before);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,10);
    const row=(await customer(u,'post',`/loyalty/rewards/${reward.id}/book-court`,base,randomUUID()).expect(201)).body.data;
    await prisma.booking.update({where:{id:row.bookingId},data:{status:'COMPLETED',completedAt:new Date()}});await loyalty.syncBookingLoyalty(row.bookingId);assert.equal(await pointBalance(u),before-100);assert.equal(await prisma.loyaltyLedger.count({where:{reference:row.bookingId,kind:'EARNED'}}),0);
    await staff('post',`/loyalty/redemptions/${row.id}/actions`,{action:'CANCEL',reason:'Cannot refund played court time'}).expect(409);assert.equal(await pointBalance(u),before-100);
    assert.equal((await staff('post','/tournaments/demo-examples',{}).expect(200)).body.data.created,false,'Durable demo marker survives booking settings edits');
  });

  async function buyCourtVoucher(u,reward,key=randomUUID()){
    return(await customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{rewardVersion:reward.version,acceptedPointsCost:reward.pointsCost,acceptedTerms:true},key).expect(201)).body.data;
  }
  const voucherSlot=(courtId,days=30,hour=10)=>({courtId,startTime:rewardStart(days,hour),acceptedTerms:true});
  test('customers purchase a court voucher once with accepted price and save its immutable entitlement',async()=>{
    const u=users[11];await preparePoints(u);const before=await pointBalance(u),reward=await directReward({courtIds:[courts[0].id]}),key=randomUUID();
    const input={rewardVersion:reward.version,acceptedPointsCost:100,acceptedTerms:true};
    await customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{},randomUUID()).expect(400);
    await customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{...input,acceptedPointsCost:1},randomUUID()).expect(409);
    await customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{...input,rewardVersion:99},randomUUID()).expect(409);
    assert.equal(await pointBalance(u),before);
    const row=await buyCourtVoucher(u,reward,key),retry=await buyCourtVoucher(u,reward,key);
    assert.equal(row.id,retry.id);assert.equal(row.status,'ISSUED');assert.equal(row.bookingId,null);assert.equal(row.rewardSnapshot.courtMinutes,60);assert.deepEqual(row.rewardSnapshot.courtIds,[courts[0].id]);assert.equal(row.rewardSnapshot.courtBookingEnabled,true);
    assert.equal(await pointBalance(u),before-100);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,9);
    await customer(u,'post',`/loyalty/rewards/${reward.id}/redeem`,{...input,acceptedPointsCost:200},key).expect(409);
    await staff('post',`/loyalty/redemptions/${row.id}/actions`,{action:'FULFILL',reason:'Cannot bypass slot selection'}).expect(409);
    assert.ok((await customer(u,'get','/loyalty/me/redemptions?limit=100').expect(200)).body.data.some(r=>r.id===row.id&&r.status==='ISSUED'));
  });
  test('saved court vouchers book without a second points charge and honour purchased terms after catalogue changes',async()=>{
    const u=users[12];await preparePoints(u);const reward=await directReward({courtIds:[courts[0].id]}),row=await buyCourtVoucher(u,reward),before=await pointBalance(u),key=randomUUID(),body=voucherSlot(courts[0].id,30);
    await prisma.loyaltyReward.update({where:{id:reward.id},data:{isActive:false,stock:0,pointsCost:9999,courtMinutes:120,courtIds:[courts[1].id]}});
    const p=(await staff('get','/loyalty/program').expect(200)).body.data;await staff('put','/loyalty/program',{...p,enabled:false}).expect(200);
    const booked=(await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,key).expect(201)).body.data;
    const retry=(await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,key).expect(201)).body.data;assert.equal(booked.bookingId,retry.bookingId);assert.equal(booked.status,'BOOKED');assert.equal(booked.requestKey,row.requestKey);assert.equal(booked.pointsCost,100);assert.equal(booked.rewardSnapshot.courtMinutes,60);assert.equal(await pointBalance(u),before);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,0);
    const b=await prisma.booking.findUnique({where:{id:booked.bookingId}});assert.equal(b.durationMinutes,60);assert.equal(b.totalMinor,0n);assert.equal(b.courtId,courts[0].id);
    await request(app).get(`/api/mobile/v1/bookings/${b.id}`).set('Authorization',`Bearer ${tokens.get(u.id)}`).expect(200);
    await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,{...body,startTime:rewardStart(30,12)},key).expect(409);
    await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,randomUUID()).expect(409);
    const latest=(await staff('get','/loyalty/program').expect(200)).body.data;await staff('put','/loyalty/program',{...latest,enabled:true}).expect(200);
  });
  test('simultaneous uses of one voucher create one booking and a slot loser retains an unused voucher',async()=>{
    const a=users[13],b=users[14];for(const u of [a,b])await preparePoints(u);const reward=await directReward();
    const first=await buyCourtVoucher(a,reward),body=voucherSlot(courts[1].id,31),key=randomUUID();
    const retry=await Promise.all([customer(a,'post',`/loyalty/me/redemptions/${first.id}/book-court`,body,key),customer(a,'post',`/loyalty/me/redemptions/${first.id}/book-court`,body,key)]);assert.deepEqual(retry.map(r=>r.status),[201,201]);assert.equal(retry[0].body.data.bookingId,retry[1].body.data.bookingId);
    const current=await prisma.loyaltyReward.findUnique({where:{id:reward.id}}),second=await buyCourtVoucher(a,current),third=await buyCourtVoucher(b,await prisma.loyaltyReward.findUnique({where:{id:reward.id}}));
    const balances=await Promise.all([pointBalance(a),pointBalance(b)]),stock=(await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock;
    const race=await Promise.all([customer(a,'post',`/loyalty/me/redemptions/${second.id}/book-court`,voucherSlot(courts[2].id,32),randomUUID()),customer(b,'post',`/loyalty/me/redemptions/${third.id}/book-court`,voucherSlot(courts[2].id,32),randomUUID())]);assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);
    const loser=race[0].status===409?second:third;assert.equal((await prisma.loyaltyRedemption.findUnique({where:{id:loser.id}})).status,'ISSUED');assert.deepEqual(await Promise.all([pointBalance(a),pointBalance(b)]),balances);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,stock);
    const owner=race[0].status===409?a:b,other=owner.id===a.id?b:a,booked=race.find(r=>r.status===201).body.data;
    await customer(other,'post',`/loyalty/me/redemptions/${loser.id}/book-court`,voucherSlot(courts[0].id,33),randomUUID()).expect(404);
    await customer(owner,'post',`/loyalty/me/redemptions/${loser.id}/book-court`,voucherSlot(courts[0].id,33),booked.bookingRequestKey).expect(201); // Keys are scoped to the owning account.
  });
  test('voucher booking rejects foreign, expired, legacy and suspended entitlements without consuming them',async()=>{
    const u=users[15];await preparePoints(u);const reward=await directReward({courtIds:[courts[0].id]}),row=await buyCourtVoucher(u,reward),body=voucherSlot(courts[0].id,34),balance=await pointBalance(u);
    await customer(outsider,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,randomUUID()).expect(404);
    await customer(users[16],'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,randomUUID()).expect(404);
    await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,{...body,courtId:courts[1].id},randomUUID()).expect(400);
    await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,{...body,startTime:rewardStart(100)},randomUUID()).expect(400);
    await staff('post',`/loyalty/accounts/${u.id}/card`,{action:'SUSPEND_CARD',reason:'Temporary test suspension'}).expect(200);await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,randomUUID()).expect(403);await staff('post',`/loyalty/accounts/${u.id}/card`,{action:'ACTIVATE_CARD',reason:'Test suspension cleared'}).expect(200);
    await prisma.loyaltyRedemption.update({where:{id:row.id},data:{expiresAt:new Date(Date.now()-1000)}});await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,randomUUID()).expect(409);
    const legacy=await prisma.loyaltyRedemption.create({data:{accountId:row.accountId,rewardId:reward.id,code:randomUUID(),pointsCost:100,requestKey:randomUUID(),rewardSnapshot:{title:'Old court voucher',type:'COURT_TIME',valueFils:1000,terms:'Club desk fulfilment'},expiresAt:new Date(Date.now()+90*86400000)}});await customer(u,'post',`/loyalty/me/redemptions/${legacy.id}/book-court`,body,randomUUID()).expect(400);
    assert.equal(await pointBalance(u),balance);assert.equal((await prisma.loyaltyRedemption.findUnique({where:{id:row.id}})).bookingId,null);assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,9);
  });
  test('prepaid court voucher cancellation refunds once before or after slot use and forbids later reuse',async()=>{
    const u=users[17];await preparePoints(u);const before=await pointBalance(u),reward=await directReward(),row=await buyCourtVoucher(u,reward),body=voucherSlot(courts[0].id,35),key=randomUUID();
    const booked=(await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,key).expect(201)).body.data;
    for(let i=0;i<2;i++)await staff('post',`/loyalty/redemptions/${row.id}/actions`,{action:'CANCEL',reason:'Club approved customer cancellation'}).expect(200);
    assert.equal(await pointBalance(u),before);assert.equal((await prisma.booking.findUnique({where:{id:booked.bookingId}})).status,'CANCELLED');assert.equal((await prisma.loyaltyReward.findUnique({where:{id:reward.id}})).stock,10);
    assert.equal((await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,key).expect(201)).body.data.status,'CANCELLED');await customer(u,'post',`/loyalty/me/redemptions/${row.id}/book-court`,body,randomUUID()).expect(409);
    const next=await buyCourtVoucher(u,await prisma.loyaltyReward.findUnique({where:{id:reward.id}}));await staff('post',`/loyalty/redemptions/${next.id}/actions`,{action:'CANCEL',reason:'Unused voucher refunded by club'}).expect(200);await customer(u,'post',`/loyalty/me/redemptions/${next.id}/book-court`,body,randomUUID()).expect(409);assert.equal(await pointBalance(u),before);
  });
  test('voucher booking obeys booking-open policy and account-scoped idempotency without extra spending',async()=>{
    const u=users[18];await preparePoints(u);const reward=await directReward(),first=await buyCourtVoucher(u,reward),second=await buyCourtVoucher(u,await prisma.loyaltyReward.findUnique({where:{id:reward.id}})),body=voucherSlot(courts[0].id,36),balance=await pointBalance(u),key=randomUUID();
    await prisma.clubSettings.update({where:{clubId:club.id},data:{metadata:{bookingsOpen:false}}});await customer(u,'post',`/loyalty/me/redemptions/${first.id}/book-court`,body,key).expect(403);await openRewardBookings();
    const saved=(await customer(u,'post',`/loyalty/me/redemptions/${first.id}/book-court`,body,key).expect(201)).body.data;await customer(u,'post',`/loyalty/me/redemptions/${second.id}/book-court`,voucherSlot(courts[0].id,37),key).expect(409);
    assert.equal((await prisma.loyaltyRedemption.findUnique({where:{id:second.id}})).status,'ISSUED');assert.equal(await pointBalance(u),balance);assert.equal(await prisma.loyaltyLedger.count({where:{accountId:first.accountId,kind:'REDEEMED',reference:{in:[first.id,second.id]}}}),2);assert.equal(saved.status,'BOOKED');
  });
  test('only the demo owner can request full population and an explicit confirmation is required',async()=>{
    await request(app).post(api+'/demo/populate').set('Origin','http://localhost:5173').send({confirm:'POPULATE DEMO'}).expect(401);
    await request(app).post(api+'/demo/populate').set('Origin','http://localhost:5173').set('Authorization',`Bearer ${tokens.get(users[0].id)}`).send({confirm:'POPULATE DEMO'}).expect(401);
    const limited=await prisma.user.create({data:{email:`demo-staff-${randomUUID()}@local.test`,fullName:'Dashboard only staff',clubId:club.id,role:'CLUB_ADMIN',adminPermission:{create:{clubId:club.id,permissions:{pages:['dashboard'],roleLabel:'Staff'}}}}});
    await request(app).post(api+'/demo/populate').set('Cookie',`${AUTH_PORTALS.admin.access}=${signAccessToken(limited)}`).set('X-Auth-Portal','admin').set('Origin','http://localhost:5173').send({confirm:'POPULATE DEMO'}).expect(403);
    await staff('post','/demo/populate',{confirm:'yes'}).expect(400);assert.equal((await staff('get','/demo/status').expect(200)).body.data.complete,false);
  });
  test('full demo population creates coherent shared records once and preserves existing users, balances, rules and edits',async()=>{
    const programBefore=await prisma.loyaltyProgram.findUnique({where:{clubId:club.id}}),balanceBefore=await pointBalance(users[0]),bookingBefore=await prisma.booking.findFirst({where:{clubId:club.id}}),courtsBefore=await prisma.court.findMany({where:{clubId:club.id},orderBy:{id:'asc'}});
    const result=(await staff('post','/demo/populate',{confirm:'POPULATE DEMO'}).expect(200)).body.data;assert.equal(result.created,true);assert.equal(result.counts.customers,30);assert.equal(result.counts.loyaltyMembers,24);assert.ok(result.counts.bookings>=90);assert.equal(result.counts.rewards,6);assert.equal(result.counts.redemptions,8);
    const marker=await prisma.auditLog.findFirst({where:{clubId:club.id,action:'CREATE_DEMO_CORE'}}),ids=marker.payload.customerIds,bookingIds=marker.payload.bookingIds;
    const customers=await prisma.user.findMany({where:{id:{in:ids}}});assert.ok(customers.every(c=>c.fullName.endsWith('(Demo)')&&c.email.endsWith('@example.invalid')&&c.passwordHash===null));assert.equal(customers.filter(c=>c.role==='GUEST').length,6);
    const bookings=await prisma.booking.findMany({where:{id:{in:bookingIds}},include:{payment:true}});assert.ok(bookings.some(b=>b.status==='COMPLETED'));assert.ok(bookings.some(b=>b.status==='CANCELLED'));assert.ok(bookings.some(b=>b.paymentStatus==='FAILED'));assert.ok(bookings.some(b=>b.startTime>new Date()));assert.ok(bookings.every(b=>b.totalAmount===Number(b.totalMinor)/100));
    const bookedVoucher=await prisma.loyaltyRedemption.findFirst({where:{account:{userId:{in:ids}},status:'BOOKED'},include:{booking:true}});assert.ok(bookedVoucher.bookingId.startsWith('RWD-'));assert.equal(bookedVoucher.booking.totalMinor,0n);assert.equal(bookedVoucher.booking.userId,customers.find(c=>c.id===bookedVoucher.booking.userId).id);assert.equal(await prisma.payment.count({where:{bookingId:bookedVoucher.bookingId}}),0);
    const account=await prisma.loyaltyAccount.findFirst({where:{userId:ids[0]}}),ledger=await prisma.loyaltyLedger.findMany({where:{accountId:account.id}}),lots=await prisma.loyaltyLot.findMany({where:{accountId:account.id}});assert.equal(ledger.reduce((n,r)=>n+r.points,0),lots.reduce((n,l)=>n+l.remainingPoints,0));assert.ok(ledger.some(r=>r.kind==='BONUS'&&r.qualifyingPoints===0));assert.ok(await prisma.dailyRevenueMetrics.count({where:{clubId:club.id}})>=30);
    assert.equal(await pointBalance(users[0]),balanceBefore);assert.deepEqual(await prisma.loyaltyProgram.findUnique({where:{clubId:club.id}}),programBefore);assert.deepEqual(await prisma.booking.findUnique({where:{id:bookingBefore.id}}),bookingBefore);assert.deepEqual(await prisma.court.findMany({where:{clubId:club.id},orderBy:{id:'asc'}}),courtsBefore);
    const userId=ids[0];await prisma.user.update({where:{id:userId},data:{fullName:'Demo name edited by admin'}});const n=await prisma.booking.count({where:{clubId:club.id}}),pointN=await prisma.loyaltyLedger.count({where:{account:{clubId:club.id}}});
    const again=(await staff('post','/demo/populate',{confirm:'POPULATE DEMO'}).expect(200)).body.data;assert.equal(again.created,false);assert.equal(await prisma.booking.count({where:{clubId:club.id}}),n);assert.equal(await prisma.loyaltyLedger.count({where:{account:{clubId:club.id}}}),pointN);assert.equal((await prisma.user.findUnique({where:{id:userId}})).fullName,'Demo name edited by admin');assert.equal((await staff('get','/demo/status').expect(200)).body.data.complete,true);
  });
}
