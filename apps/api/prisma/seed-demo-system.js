import { randomUUID } from 'node:crypto';
import { prisma } from '../src/db.js';
import { audit, check, growthTx, opaqueCode } from '../src/services/growth/common.js';
import { DEFAULT_LOYALTY_RULES } from '../src/services/growth/loyaltyService.js';
import { listAllowedDurationsFromCourt, resolveCourtPriceMinorFromCourt } from '../src/services/courtPricingService.js';
import { refreshDailyMetricsForDate } from '../src/services/report/dailyMetricsService.js';
import { invalidateReportDashboardCache } from '../src/services/report/reportDashboardCache.js';
import { seedDemoShowcase } from './seed-demo-showcase.js';
import { seedDemoTournaments } from './seed-demo-tournaments.js';
import * as tournaments from '../src/services/growth/tournamentService.js';

const DAY=86400000, MARKER='fullDemoSystem20261231', CORE='fullDemoCore20261231';
const NAMES=['Omar','Yousif','Ali','Hassan','Khalid','Faisal','Sami','Tariq','Layla','Noor','Mariam','Sara','Huda','Reem','Dana','Amal','Adam','Zain','Rami','Nadia','Lina','Salma','Ryan','Leila','Sam','Alex','Kim','Robin','Chris','Dani'];

export function assertDemoTarget(env=process.env){
  let db;try{db=new URL(env.DATABASE_URL);}catch{check(false,'DEMO_DATABASE_REQUIRED','A separate demo database is required',403);}
  const local=['localhost','127.0.0.1'].includes(db.hostname)&&db.pathname==='/padel_club_local'&&(env.NODE_ENV==='test'||env.LOCAL_ISOLATED==='true');
  const render=env.APP_PROFILE==='render-staging'&&db.pathname==='/padel_club_staging';
  check(local||render,'DEMO_DATABASE_REQUIRED','Demo population is restricted to the separate padel_club_staging database or loopback padel_club_local',403);
}
function calendar(now){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bahrain',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
  const midnight=Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day));
  // Booking slots inherit the application's club-clock ISO convention.
  return(days,hour=0,minute=0)=>new Date(midnight+days*DAY+(hour*60+minute)*60000);
}
const overlaps=(a,b)=>a.startTime<b.endTime&&a.endTime>b.startTime;
function validTemplate(court,startTime,endTime,duration,blocks){
  const day=startTime.getUTCDay(),lo=startTime.getUTCHours()*60+startTime.getUTCMinutes(),hi=lo+duration;
  const date=startTime.toISOString().slice(0,10),minutes=s=>{const[h,m]=s.split(':').map(Number);return h*60+m;};
  const slots=court.slotTemplates.filter(s=>s.isActive&&s.dayOfWeek===day).map(s=>({id:s.id,lo:minutes(s.startLocalTime),hi:s.endLocalTime==='00:00'?1440:minutes(s.endLocalTime)})).sort((a,b)=>a.lo-b.lo);
  let cursor=lo;
  for(const s of slots){if(s.lo>cursor)break;if(s.hi<=cursor)continue;
    if(blocks.some(b=>b.courtId===court.id&&b.blockDate.toISOString().slice(0,10)===date&&(!b.slotTemplateId||b.slotTemplateId===s.id)))return false;
    cursor=Math.max(cursor,s.hi);if(cursor>=hi)return true;
  }
  return false;
}
function demoPrice(court,start,duration){
  if(court.pricingMode==='HOURLY_LEGACY')return BigInt(Math.round(Number(court.basePriceMinor||Math.round(court.basePrice*100))*duration/60));
  const price=resolveCourtPriceMinorFromCourt(court,start,duration);if(!price)return null;
  const band=court.rateBands.find(b=>b.id===price.bandId),[h,m]=band.endLocalTime.split(':').map(Number),endMinute=h*60+m||1440;
  return start.getUTCHours()*60+start.getUTCMinutes()+duration<=endMinute?price.priceMinor:null;
}
export function buildDemoBookings({clubId,players,courts,existing=[],matches=[],blocks=[],now=new Date()}){
  const at=calendar(now),rows=[];let index=0;
  for(let day=-28;day<=11;day++)for(let position=0;position<Math.min(3,courts.length);position++){
    const court=courts[position],duration=listAllowedDurationsFromCourt(court).find(n=>[60,90,120].includes(n));if(!duration)continue;
    for(let attempt=0;attempt<24;attempt++){
      const startTime=at(day,10+Math.floor(attempt/2),attempt%2?30:0),endTime=new Date(startTime.getTime()+duration*60000);
      if(endTime.getUTCDate()!==startTime.getUTCDate()||!validTemplate(court,startTime,endTime,duration,blocks))continue;
      const player=players[index%24],candidate={courtId:court.id,userId:player.id,startTime,endTime};
      if([...existing,...rows].some(b=>b.status!=='CANCELLED'&&overlaps(candidate,b)&&(b.courtId===court.id||b.userId===player.id)))continue;
      if(matches.some(m=>m.courtId===court.id&&overlaps(candidate,{startTime:m.startsAt,endTime:m.endsAt})))continue;
      const subtotal=demoPrice(court,startTime,duration);if(subtotal==null||subtotal<=0n)continue;
      const past=endTime<now,status=past?(index%13===0?'CANCELLED':index%17===0?'NO_SHOW':'COMPLETED'):'CONFIRMED';
      const paymentStatus=status==='CANCELLED'?'REFUNDED':index%19===0?'FAILED':index%11===0?'PENDING':'CONFIRMED';
      // All amounts use the inherited exponent-2 booking convention.
      const discountMinor=index%7===0?subtotal/10n:0n,totalMinor=subtotal-discountMinor;
      rows.push({id:`DEMO-${randomUUID()}`,clubId,courtId:court.id,userId:player.id,startTime,endTime,bookingDate:at(day),durationMinutes:duration,totalAmount:Number(totalMinor)/100,subtotalMinor:subtotal,discountMinor,totalMinor,currencyCode:'BHD',pricingVersion:1,status,paymentStatus,customerSource:['INSTAGRAM','GOOGLE','REFERRAL','WALK_IN','WHATSAPP','OTHER'][index%6],notes:'DEMO: fictional booking for client presentation. No real payment was collected.',createdAt:at(day-2,9),completedAt:status==='COMPLETED'?endTime:null,cancelledAt:status==='CANCELLED'?at(day-1,9):null,cancelReason:status==='CANCELLED'?'DEMO: customer cancellation':null});
      index++;break;
    }
  }
  return rows;
}

async function createCore(clubId,actor){
  return growthTx(clubId,async tx=>{
    const old=await tx.auditLog.findFirst({where:{clubId,action:'CREATE_DEMO_CORE',entityType:CORE}});if(old)return old.payload;
    const club=await tx.club.findUnique({where:{id:clubId}});check(club?.currencyCode==='BHD','DEMO_CLUB_REQUIRED','Choose the separate BHD demo club',400);
    const courts=await tx.court.findMany({where:{clubId,isActive:true,currencyCode:'BHD'},include:{rateBands:{include:{tiers:true}},slotTemplates:true},orderBy:{name:'asc'}});check(courts.length,'DEMO_COURTS_REQUIRED','Configure at least one active court with available slots first',400);
    const now=new Date(),at=calendar(now),prefix=`demo.system.${clubId.replaceAll('-','').slice(0,16)}`;
    const players=NAMES.map((name,i)=>({id:randomUUID(),clubId,email:`${prefix}.${i+1}@example.invalid`,fullName:`${name} ${String(i+1).padStart(2,'0')} (Demo)`,role:i<24?'MEMBER':'GUEST',customerSource:['INSTAGRAM','GOOGLE','REFERRAL','WALK_IN','WHATSAPP','OTHER'][i%6],createdAt:at(-90)}));
    check(!await tx.user.count({where:{email:{in:players.map(p=>p.email)}}}),'DEMO_ACCOUNT_CONFLICT','A demo customer email already exists; existing accounts were preserved');
    await tx.user.createMany({data:players});await tx.memberProfile.createMany({data:players.slice(0,24).map((p,i)=>({userId:p.id,status:'ACTIVE',skillLevel:['Beginner','Intermediate','Advanced'][i%3],preferences:{demo:true,preferredTime:i%2?'Evening':'Daytime'}}))});await tx.guestProfile.createMany({data:players.slice(24).map(p=>({userId:p.id,emailVerified:true,restrictions:{demo:true}}))});
    const staff=await tx.user.findFirst({where:{clubId,role:'CLUB_ADMIN'},orderBy:{createdAt:'asc'}});check(staff,'DEMO_OWNER_REQUIRED','An existing administrator is required',400);
    const demoStaff=[{id:randomUUID(),clubId,email:`${prefix}.reception@example.invalid`,fullName:'Demo Reception Staff',role:'CLUB_ADMIN'},{id:randomUUID(),clubId,email:`${prefix}.eventstaff@example.invalid`,fullName:'Demo Event Coordinator',role:'CLUB_ADMIN'}];
    await tx.user.createMany({data:demoStaff});await tx.adminPermission.createMany({data:demoStaff.map((p,i)=>({clubId,userId:p.id,status:i?'INACTIVE':'ACTIVE',permissions:{roleLabel:'Staff',pages:i?['dashboard','tournaments','loyalty']:['dashboard','schedule','bookings','members'],scopes:[]}}))});
    await tx.tournamentPlayerLevel.createMany({data:players.slice(0,24).map((p,i)=>({clubId,userId:p.id,level:Math.round((1.5+(i%10)*0.45)*100)/100,levelCode:['D','C-','C','C+','B-','B','B+','A'][i%8],assessedAt:at(-30),assessedById:staff.id}))});
    const existing=await tx.booking.findMany({where:{clubId,status:{not:'CANCELLED'},startTime:{lt:at(13)},endTime:{gt:at(-29)}},select:{courtId:true,userId:true,startTime:true,endTime:true,status:true}});
    const matches=await tx.tournamentMatch.findMany({where:{category:{event:{clubId}},courtId:{not:null},startsAt:{not:null},endsAt:{not:null}}});
    const blocks=await tx.slotBlock.findMany({where:{courtId:{in:courts.map(c=>c.id)},releasedAt:null,blockDate:{gte:at(-29),lte:at(13)}}});
    const bookings=buildDemoBookings({clubId,players,courts,existing,matches,blocks,now});check(bookings.length,'DEMO_AVAILABILITY_REQUIRED','No free configured slots are available for demo bookings',409);
    const voucherBooking=bookings.find(b=>b.userId===players[0].id&&b.startTime>now&&b.courtId===courts[0].id);
    if(voucherBooking)Object.assign(voucherBooking,{id:`RWD-${randomUUID()}`,totalAmount:0,totalMinor:0n,subtotalMinor:0n,discountMinor:0n,paymentStatus:'CONFIRMED',notes:'DEMO: booked using a prepaid court-time voucher. No additional points or BHD due.'});
    await tx.booking.createMany({data:bookings});await tx.bookingStatusEvent.createMany({data:bookings.map(b=>({bookingId:b.id,status:b.status,reason:'DEMO: imported presentation booking',createdAt:b.completedAt??b.createdAt}))});
    const payments=bookings.filter(b=>b!==voucherBooking).map((b,i)=>({id:randomUUID(),clubId,userId:b.userId,bookingId:b.id,amount:b.totalAmount,amountMinor:b.totalMinor,currency:'BHD',currencyCode:'BHD',provider:'MOCK',method:i%2?'CASH':'CARD',status:b.paymentStatus,providerRef:`DEMO-PAY-${i+1}-${b.id}`,paidAt:['CONFIRMED','REFUNDED'].includes(b.paymentStatus)?(b.completedAt??now):null,createdAt:b.status==='COMPLETED'?b.endTime:b.createdAt,transactionMeta:{demo:true,message:'Fictional record; no real gateway transaction or cash receipt.'}}));
    await tx.payment.createMany({data:payments});await tx.paymentStatusEvent.createMany({data:payments.map(p=>({paymentId:p.id,status:p.status,reason:'DEMO: sample payment state',createdAt:p.paidAt??p.createdAt}))});
    const invoiced=bookings.filter(b=>b.paymentStatus==='CONFIRMED'&&b.totalMinor>0n);await tx.invoice.createMany({data:invoiced.map((b,i)=>({bookingId:b.id,userId:b.userId,amount:b.totalAmount,invoiceNo:`DEMO-INV-${clubId.slice(0,8)}-${i+1}`,issueDate:b.createdAt,data:{demo:true,notice:'Demonstration document, not a tax invoice.'}}))});
    let program=await tx.loyaltyProgram.findUnique({where:{clubId}});
    if(!program){program=await tx.loyaltyProgram.create({data:{clubId,rules:DEFAULT_LOYALTY_RULES,enabled:true,enabledAt:now,terms:'DEMO programme for fictional presentation data only. Example rates and benefits require commercial review before real customer use.'}});await tx.loyaltyRuleVersion.create({data:{clubId,version:program.version,enabled:true,rules:program.rules}});}
    // Preserve any existing programme, its enablement, reviewed rules and terms.
    const accounts=players.slice(0,24).map((p,i)=>({id:randomUUID(),clubId,userId:p.id,cardNumber:opaqueCode('DEMO-PTC'),referralCode:opaqueCode('DEMO-REF'),termsVersion:program.version,birthday:`${String(i%12+1).padStart(2,'0')}-15`,enrolledAt:at(-90),status:i===23?'SUSPENDED':'ACTIVE',cardStatus:i===22?'SUSPENDED':'ACTIVE'}));
    accounts[1].referredById=accounts[0].id;await tx.loyaltyAccount.createMany({data:accounts});
    const ledgers=[],lots=[],addCredit=(a,points,qualifyingPoints,kind,sourceKey,reason,activityAt,reference=null,expiresAt=at(300),metadata={})=>{const id=randomUUID();ledgers.push({id,accountId:a.id,points,qualifyingPoints,kind,sourceKey,reason,reference,activityAt,createdAt:activityAt,metadata:{...metadata,demo:true}});lots.push({id:randomUUID(),accountId:a.id,ledgerId:id,remainingPoints:points,expiresAt});};
    for(const[i,a]of accounts.entries()){
      const tier=program.rules.tiers[Math.min(i%3,program.rules.tiers.length-1)],opening=Math.min(100000,Math.max(200,tier.threshold+200));
      addCredit(a,opening,opening,'EARNED','demo:opening','DEMO: imported paid-session earnings before the displayed booking window',at(-60));
      addCredit(a,150,0,'BONUS','demo:welcome','DEMO: welcome bonus (does not qualify for a tier)',at(-59));
      if(i===0)addCredit(a,80,0,'BONUS','demo:expiry','DEMO: example points expiring soon',at(-40),null,at(20));
    }
    const historicalMultipliers=await tx.loyaltyCampaign.findMany({where:{clubId,type:'MULTIPLIER',isActive:true}});
    const qualification=new Map(accounts.map(a=>[a.id,ledgers.filter(l=>l.accountId===a.id).reduce((n,l)=>n+l.qualifyingPoints,0)]));
    for(const b of bookings.filter(b=>b.status==='COMPLETED'&&b.paymentStatus==='CONFIRMED')){
      const a=accounts.find(a=>a.userId===b.userId),tier=[...program.rules.tiers].reverse().find(t=>qualification.get(a.id)>=t.threshold)??program.rules.tiers[0];
      const campaignBps=Math.max(10000,...historicalMultipliers.filter(c=>c.startsAt<=b.completedAt&&c.endsAt>b.completedAt).map(c=>c.multiplierBps));
      const points=Number(b.totalMinor*BigInt(program.rules.pointsPerBhd)*BigInt(tier.multiplierBps)*BigInt(campaignBps)/100n/10000n/10000n);
      if(points>0){addCredit(a,points,points,'EARNED',`booking:${b.id}`,'DEMO: paid and completed court booking',b.completedAt,b.id,at(300),{eligibleFils:(b.totalMinor*10n).toString(),bookingCurrencyExponent:2,rulesVersion:program.version,tier:tier.name,campaignBps});qualification.set(a.id,qualification.get(a.id)+points);}
    }
    const duration=listAllowedDurationsFromCourt(courts[0]).find(n=>[60,90,120,150,180].includes(n))??60;
    const rewards=[{title:`Demo: ${duration}-minute prepaid court voucher`,type:'COURT_TIME',pointsCost:300,courtBookingEnabled:true,courtMinutes:duration,courtIds:[courts[0].id]},{title:'Demo: Match ball tube',type:'EQUIPMENT',pointsCost:100},{title:'Demo: Club jersey',type:'MERCHANDISE',pointsCost:500},{title:'Demo: Partner café reward',type:'PARTNER',pointsCost:150},{title:'Demo: Tournament entry reward',type:'TOURNAMENT',pointsCost:600},{title:'Demo: Club desk gift voucher',type:'VOUCHER',pointsCost:200,valueFils:2000}].map(r=>({id:randomUUID(),clubId,description:'Fictional reward for the client demonstration.',courtBookingEnabled:false,courtMinutes:0,courtIds:[],valueFils:0,stock:50,perMemberLimit:10,validityDays:90,isActive:true,terms:'DEMO ONLY. Court time requires actual availability; other rewards are collected at the club.',...r}));
    const redemptions=[];
    for(let i=0;i<8;i++){
      const a=accounts[i],reward=rewards[i%rewards.length],cost=reward.pointsCost,id=randomUUID(),status=i===0&&voucherBooking?'BOOKED':i===6?'EXPIRED':i===7?'FULFILLED':'ISSUED';
      let remaining=cost;for(const lot of lots.filter(l=>l.accountId===a.id)){const used=Math.min(remaining,lot.remainingPoints);lot.remainingPoints-=used;remaining-=used;if(!remaining)break;}check(!remaining,'DEMO_POINTS_REQUIRED','Demo reward funding is insufficient');
      ledgers.push({id:randomUUID(),accountId:a.id,points:-cost,qualifyingPoints:0,kind:'REDEEMED',sourceKey:`redeem:${id}`,reference:id,reason:`DEMO: ${reward.title}`,activityAt:at(-2),createdAt:at(-2),metadata:{demo:true}});reward.stock--;
      redemptions.push({id,accountId:a.id,rewardId:reward.id,code:opaqueCode('DEMO-RW'),pointsCost:cost,status,expiresAt:status==='EXPIRED'?at(-1):at(80),usedAt:status==='BOOKED'?now:status==='FULFILLED'?at(-1):null,bookingId:status==='BOOKED'?voucherBooking.id:null,requestKey:`demo-purchase-${i}`,rewardSnapshot:{title:reward.title,type:reward.type,valueFils:reward.valueFils,terms:reward.terms,...(reward.courtBookingEnabled?{courtBookingEnabled:true,courtMinutes:reward.courtMinutes,courtIds:reward.courtIds,validityDays:90}:{}),...(status==='BOOKED'?{bookingId:voucherBooking.id,courtId:voucherBooking.courtId,courtName:courts[0].name,startTime:voucherBooking.startTime.toISOString(),endTime:voucherBooking.endTime.toISOString()}:{})},createdAt:at(-2)});
    }
    await tx.loyaltyLedger.createMany({data:ledgers});await tx.loyaltyLot.createMany({data:lots});await tx.loyaltyReward.createMany({data:rewards});await tx.loyaltyRedemption.createMany({data:redemptions});
    await tx.loyaltyCampaign.createMany({data:['SIGNUP','BIRTHDAY','REFERRAL','TOURNAMENT_WIN','TOURNAMENT_PARTICIPATION','MULTIPLIER'].map((type,i)=>({clubId,name:`Demo: ${type.toLowerCase().replaceAll('_',' ')} campaign`,type,bonusPoints:type==='MULTIPLIER'?0:50+i*25,multiplierBps:type==='MULTIPLIER'?15000:10000,startsAt:at(-7),endsAt:at(60),isActive:false}))});
    await tx.offer.createMany({data:['Weekday saver','Weekend pairs','Returning player'].map((name,i)=>({clubId,title:`Demo: ${name}`,description:'DEMO: draft promotion, not applied to customer checkout.',discountType:'PERCENTAGE',discountPercentBps:1000+i*500,activeFromDate:at(-7),activeToDate:at(60),daysOfWeek:['Mon','Tue','Wed','Thu'],status:'INACTIVE'}))});
    await tx.partnerEnquiry.createMany({data:Array.from({length:5},(_,i)=>({clubId,name:`Demo Partner Contact ${i+1}`,company:`Demo Sponsor ${i+1}`,email:`demo.partner${i+1}@example.invalid`,sponsorshipGoal:'DEMO: fictional tournament sponsorship enquiry.',status:['NEW','REVIEWED','CONTACTED','REJECTED','NEW'][i],adminNotes:'DEMO: presentation example; do not contact.',submittedAt:at(-i)}))});
    const played=bookings.filter(b=>b.status==='COMPLETED');await tx.feedback.createMany({data:played.slice(0,10).map((b,i)=>({clubId,userId:b.userId,type:'BOOKING',bookingId:b.id,rating:3+i%3,message:['DEMO: Great court and friendly staff.','DEMO: Enjoyed the session; more evening slots would help.','DEMO: Smooth booking and a good match.'][i%3],status:['NEW','REVIEWED','RESOLVED'][i%3],adminNote:i%3?'DEMO: feedback reviewed by the club.':'',createdAt:b.endTime}))});
    const equipment=await tx.equipment.create({data:{clubId,code:`demo-system-${clubId.slice(0,8)}`,name:'Demo: Rental rackets',quantityTotal:20,sessionRateMinor:0n,currencyCode:'BHD',notes:'DEMO: complimentary equipment for presentation bookings.'}});
    const addons=bookings.filter(b=>b.status!=='CANCELLED').slice(-6);await tx.bookingAddon.createMany({data:addons.map(b=>({bookingId:b.id,equipmentId:equipment.id,name:equipment.name,quantity:2,durationMinutes:b.durationMinutes,unitRateMinor:0n,totalMinor:0n}))});await tx.inventoryReservation.createMany({data:addons.map(b=>({equipmentId:equipment.id,bookingId:b.id,quantity:2,status:b.endTime<now?'RELEASED':'ACTIVE',releasedAt:b.endTime<now?b.endTime:null}))});
    const admins=await tx.user.findMany({where:{clubId,role:'CLUB_ADMIN'},select:{id:true}});await tx.notification.createMany({data:[...players.slice(0,8).map((p,i)=>({clubId,userId:p.id,channel:'IN_APP',subject:'DEMO: Your club rewards are ready',message:'Fictional points, vouchers and bookings for the client demonstration.',isRead:i%2===0,metadata:{demo:true}})),...admins.map(p=>({clubId,userId:p.id,channel:'IN_APP',subject:'DEMO: System populated for presentation',message:`${players.length} fictional customers, ${bookings.length} bookings and ${accounts.length} loyalty cards added.`,metadata:{demo:true}}))]});
    const manifest={customerIds:players.map(p=>p.id),bookingIds:bookings.map(b=>b.id),rewardIds:rewards.map(r=>r.id),redemptionIds:redemptions.map(r=>r.id),counts:{customers:players.length,staff:demoStaff.length,bookings:bookings.length,payments:payments.length,invoices:invoiced.length,loyaltyMembers:accounts.length,loyaltyTransactions:ledgers.length,rewards:rewards.length,redemptions:redemptions.length,campaigns:6,offers:3,partnerEnquiries:5,feedback:Math.min(10,played.length),equipment:1},createdAt:now.toISOString(),programmeEnabled:program.enabled};
    await audit(tx,actor,clubId,'CREATE_DEMO_CORE',CORE,clubId,manifest);return manifest;
  });
}

async function roundRobin(clubId,players,actor){
  const title='Demo: Singles Round Robin League';let event=await prisma.tournamentEvent.findFirst({where:{clubId,title}});
  if(!event){const at=calendar(new Date());event=await tournaments.saveEvent(clubId,actor,{title,description:'Fictional singles club-format round robin for demonstration.',venue:'Demo club',startsAt:at(5,10).toISOString(),endsAt:at(6,22).toISOString(),registrationOpensAt:at(-14).toISOString(),registrationClosesAt:at(4).toISOString(),rules:'Demo singles club format. Best of three sets. Staff approve results.',refundPolicy:'DEMO: Free entry.'});}
  let category=await prisma.tournamentCategory.findFirst({where:{eventId:event.id}});if(!category)category=await tournaments.saveCategory(clubId,actor,event.id,{name:'Demo Singles League',playType:'SINGLES',format:'ROUND_ROBIN',capacity:4,entryMode:'FREE',entryFeeFils:0});
  if(event.status==='DRAFT')await tournaments.eventAction(clubId,actor,event.id,{action:'PUBLISH',version:event.version});
  let c=await tournaments.categoryFor(prisma,clubId,category.id);if(c.status==='REGISTRATION'){for(const id of players.slice(0,4))await tournaments.createEntry(clubId,actor,{categoryId:c.id,captainId:id,teamName:`Demo Player ${players.indexOf(id)+1}`,acceptedTerms:true,notes:'Fictional demo entry.'},`full-demo-${c.id}-${id}`,true);c=await tournaments.makeDraw(clubId,actor,c.id,{version:c.version,random:false});}
  if(c.status==='DRAW_READY')await tournaments.categoryAction(clubId,actor,c.id,{action:'PUBLISH_DRAW',version:c.version});return event.id;
}
export async function demoSystemStatus(clubId){
  assertDemoTarget();const row=await prisma.auditLog.findFirst({where:{clubId,action:'POPULATE_DEMO_SYSTEM',entityType:MARKER}});return{available:true,complete:Boolean(row),...(row?{result:row.payload}:{})};
}
export async function populateDemoSystem(clubId,actor={id:null}){
  assertDemoTarget();const runId=randomUUID();
  const claimed=await growthTx(clubId,async tx=>{const done=await tx.auditLog.findFirst({where:{clubId,action:'POPULATE_DEMO_SYSTEM',entityType:MARKER}});if(done)return{done:done.payload};const settings=await tx.clubSettings.upsert({where:{clubId},create:{clubId},update:{}}),state=settings.metadata?.[MARKER];check(!(state?.status==='RUNNING'&&Date.now()-Date.parse(state.at)<300000),'DEMO_SEED_RUNNING','Demo data is already being prepared. Refresh in a moment.');await tx.clubSettings.update({where:{clubId},data:{metadata:{...settings.metadata,[MARKER]:{status:'RUNNING',runId,at:new Date().toISOString()}}}});return{};});
  if(claimed.done)return{created:false,...claimed.done};
  try{
    const core=await createCore(clubId,actor);await seedDemoTournaments(clubId);await seedDemoShowcase(clubId,actor);const roundRobinId=await roundRobin(clubId,core.customerIds,actor);
    const dates=await prisma.booking.findMany({where:{id:{in:core.bookingIds}},select:{startTime:true}});for(const day of new Set(dates.map(b=>b.startTime.toISOString().slice(0,10))))await refreshDailyMetricsForDate(clubId,new Date(`${day}T12:00:00Z`),'Asia/Bahrain');invalidateReportDashboardCache(clubId);
    const tournamentCount=await prisma.tournamentEvent.count({where:{clubId,title:{startsWith:'Demo:'}}});
    const result={counts:{...core.counts,tournaments:tournamentCount,playerLevels:24},roundRobinId,createdAt:core.createdAt,programmeEnabled:core.programmeEnabled,message:'Fictional demo customers, bookings, loyalty, rewards, tournaments and dashboard activity are ready.'};
    await growthTx(clubId,async tx=>{await audit(tx,actor,clubId,'POPULATE_DEMO_SYSTEM',MARKER,clubId,result);const settings=await tx.clubSettings.findUnique({where:{clubId}});await tx.clubSettings.update({where:{clubId},data:{metadata:{...settings.metadata,[MARKER]:{status:'DONE',runId,at:new Date().toISOString()}}}});});return{created:true,...result};
  }catch(error){await growthTx(clubId,async tx=>{const settings=await tx.clubSettings.findUnique({where:{clubId}});if(settings?.metadata?.[MARKER]?.runId===runId)await tx.clubSettings.update({where:{clubId},data:{metadata:{...settings.metadata,[MARKER]:{status:'FAILED',runId,at:new Date().toISOString()}}}});});throw error;}
}
