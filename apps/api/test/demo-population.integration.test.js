import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const database=process.env.GROWTH_TEST_DATABASE_URL;
if(!database)test('demo population recovery (set isolated GROWTH_TEST_DATABASE_URL)',{skip:true},()=>{});
else{
  const url=new URL(database);assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname==='/padel_club_local');
  process.env.DATABASE_URL=database;process.env.NODE_ENV='test';delete process.env.APP_PROFILE;
  const{prisma}=await import('../src/db.js');
  const{populateDemoSystem,demoSystemStatus}=await import('../prisma/seed-demo-system.js');
  const{summary}=await import('../src/services/growth/loyaltyService.js');
  const club=await prisma.club.create({data:{name:'Fresh isolated demo',currencyCode:'BHD',timezone:'Asia/Bahrain'}});
  const admin=await prisma.user.create({data:{clubId:club.id,role:'CLUB_ADMIN',email:`${randomUUID()}@local.test`,fullName:'Existing admin',passwordHash:'existing-test-hash'}});
  const courts=[];for(let i=0;i<3;i++)courts.push(await prisma.court.create({data:{clubId:club.id,name:`Court ${i}`,surface:'INDOOR',basePrice:13,basePriceMinor:1300n,currencyCode:'BHD',pricingMode:'HOURLY_LEGACY'}}));
  test.after(async()=>prisma.$disconnect());
  let result,manifest;
  test('demo population rolls back incomplete core, resumes committed core, and initializes missing programme only',async()=>{
    await assert.rejects(populateDemoSystem(club.id,admin),e=>e.code==='DEMO_AVAILABILITY_REQUIRED');
    assert.equal(await prisma.loyaltyAccount.count({where:{clubId:club.id}}),0);assert.equal(await prisma.user.count({where:{clubId:club.id}}),1);assert.equal(await prisma.loyaltyProgram.count({where:{clubId:club.id}}),0);
    await prisma.courtSlotTemplate.createMany({data:courts.flatMap(c=>Array.from({length:7},(_,dayOfWeek)=>({courtId:c.id,dayOfWeek,startLocalTime:'10:00',endLocalTime:'23:00',priceMinor:1300n,currencyCode:'BHD'})))});
    const conflict=await prisma.user.create({data:{clubId:club.id,role:'GUEST',email:'demo.player01@example.com',fullName:'Conflicting fixture'}});
    await assert.rejects(populateDemoSystem(club.id,admin),/demo player email is already used/);
    const core=await prisma.auditLog.findFirst({where:{clubId:club.id,action:'CREATE_DEMO_CORE'}});assert.ok(core);manifest=core.payload;
    assert.equal((await demoSystemStatus(club.id)).complete,false);const count=await prisma.booking.count({where:{clubId:club.id}});
    await prisma.user.update({where:{id:manifest.customerIds[0]},data:{fullName:'Admin-edited demo name during recovery'}});
    await prisma.user.update({where:{id:conflict.id},data:{email:`fixture-${randomUUID()}@example.invalid`}});
    result=await populateDemoSystem(club.id,admin);assert.equal(result.created,true);assert.equal(result.counts.bookings,120);assert.equal(result.counts.staff,2);assert.equal(result.counts.tournaments,6);assert.equal(await prisma.booking.count({where:{clubId:club.id}}),count);assert.equal((await prisma.user.findUnique({where:{id:manifest.customerIds[0]}})).fullName,'Admin-edited demo name during recovery');
    const p=await prisma.loyaltyProgram.findUnique({where:{clubId:club.id}});assert.equal(p.enabled,true);assert.match(p.terms,/DEMO/);assert.equal((await prisma.user.findUnique({where:{id:admin.id}})).passwordHash,'existing-test-hash');
    const tiers=await Promise.all(manifest.customerIds.slice(0,3).map(id=>summary(club.id,id)));assert.deepEqual(tiers.map(t=>t.tier.name),['Bronze','Silver','Gold']);assert.ok(tiers.every(t=>t.availablePoints>=0));
  });
  test('completed seed stays repeat-safe after settings metadata and admin changes',async()=>{
    assert.ok(result);await prisma.clubSettings.update({where:{clubId:club.id},data:{metadata:{bookingsOpen:false}}});
    const n=await prisma.payment.count({where:{clubId:club.id}}),ledgerN=await prisma.loyaltyLedger.count({where:{account:{clubId:club.id}}});
    const repeats=await Promise.all([populateDemoSystem(club.id,admin),populateDemoSystem(club.id,admin)]);assert.ok(repeats.every(r=>r.created===false));assert.equal(await prisma.payment.count({where:{clubId:club.id}}),n);assert.equal(await prisma.loyaltyLedger.count({where:{account:{clubId:club.id}}}),ledgerN);assert.equal((await prisma.clubSettings.findUnique({where:{clubId:club.id}})).metadata.bookingsOpen,false);
  });
}
