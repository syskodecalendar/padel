import { z } from "zod";
import { prisma } from "../../db.js";
import { audit, check, expectVersion, growthTx, notifyUsers, opaqueCode, pageArgs, pageResult, requestHash } from "./common.js";

import { createCourtRewardBooking } from "./courtRewardBooking.js";

export const DEFAULT_LOYALTY_RULES={pointsPerBhd:10,redemptionPoints:100,redemptionValueFils:1000,maxDiscountPercent:50,expiryMonths:12,tiers:[{name:'Bronze',threshold:0,multiplierBps:10000,benefits:'Standard club rewards'},{name:'Silver',threshold:1000,multiplierBps:12500,benefits:'1.25× eligible earning'},{name:'Gold',threshold:3000,multiplierBps:15000,benefits:'1.5× eligible earning'}]};
const clean=(max)=>z.string().trim().max(max);
const tierSchema=z.object({name:clean(40).min(1),threshold:z.number().int().min(0).max(100000000),multiplierBps:z.number().int().min(10000).max(100000),benefits:clean(1000)}).strict();
const rulesSchema=z.object({pointsPerBhd:z.number().int().min(0).max(10000),redemptionPoints:z.number().int().min(1).max(1000000),redemptionValueFils:z.number().int().min(1).max(1000000),maxDiscountPercent:z.number().int().min(1).max(100),expiryMonths:z.number().int().min(1).max(60),tiers:z.array(tierSchema).min(1).max(8)}).strict().superRefine((v,ctx)=>{
  if(v.tiers[0].threshold!==0||v.tiers.some((t,i)=>i>0&&t.threshold<=v.tiers[i-1].threshold)||new Set(v.tiers.map(t=>t.name)).size!==v.tiers.length)ctx.addIssue({code:'custom',message:'Tier names must be unique; thresholds start at zero and increase',path:['tiers']});
});
export const programSchema=z.object({version:z.number().int().positive(),enabled:z.boolean(),terms:clean(12000),rules:rulesSchema}).strict().superRefine((v,ctx)=>{if(v.enabled&&v.terms.length<10)ctx.addIssue({code:'custom',message:'Publish loyalty terms before enabling the programme',path:['terms']});});
export const rewardSchema=z.object({title:clean(120).min(3),description:clean(3000).default(''),type:z.enum(['VOUCHER','COURT_TIME','EQUIPMENT','MERCHANDISE','TOURNAMENT','PARTNER']),pointsCost:z.number().int().min(1).max(10000000),courtBookingEnabled:z.boolean().default(false),courtMinutes:z.number().int().min(0).max(240).default(0),courtIds:z.array(z.string().min(1)).max(100).default([]),valueFils:z.number().int().min(0).max(10000000),stock:z.number().int().min(0).max(1000000),perMemberLimit:z.number().int().min(1).max(100),validityDays:z.number().int().min(1).max(1095),startsAt:z.string().datetime({offset:true}).nullable().default(null),endsAt:z.string().datetime({offset:true}).nullable().default(null),terms:clean(4000).default(''),isActive:z.boolean(),version:z.number().int().positive().optional()}).strict().superRefine((v,ctx)=>{if(v.courtBookingEnabled&&(v.type!=='COURT_TIME'||![60,90,120,150,180].includes(v.courtMinutes)))ctx.addIssue({code:'custom',path:['courtMinutes'],message:'Choose a supported direct court duration: 60, 90, 120, 150 or 180 minutes'});if(v.startsAt&&v.endsAt&&Date.parse(v.startsAt)>=Date.parse(v.endsAt))ctx.addIssue({code:'custom',message:'End date must follow start date'});});
export const campaignSchema=z.object({name:clean(100).min(3),type:z.enum(['MULTIPLIER','SIGNUP','BIRTHDAY','REFERRAL','TOURNAMENT_WIN','TOURNAMENT_PARTICIPATION']),bonusPoints:z.number().int().min(0).max(100000),multiplierBps:z.number().int().min(10000).max(100000),startsAt:z.string().datetime({offset:true}),endsAt:z.string().datetime({offset:true}),isActive:z.boolean(),version:z.number().int().positive().optional()}).strict().superRefine((v,ctx)=>{if(Date.parse(v.startsAt)>=Date.parse(v.endsAt))ctx.addIssue({code:'custom',message:'End date must follow start date'});});

export async function programFor(tx,clubId) {
  return tx.loyaltyProgram.upsert({where:{clubId},create:{clubId,rules:DEFAULT_LOYALTY_RULES},update:{}});
}
export async function getProgram(clubId) {
  return await prisma.loyaltyProgram.findUnique({where:{clubId},select:{enabled:true,version:true,terms:true,rules:true}})??{enabled:false,version:1,terms:'',rules:DEFAULT_LOYALTY_RULES};
}
export async function saveProgram(clubId,actor,input) {
  const data=programSchema.parse(input);
  return growthTx(clubId,async tx=>{
    const old=await programFor(tx,clubId);expectVersion(old,data.version);
    const saved=await tx.loyaltyProgram.update({where:{clubId},data:{enabled:data.enabled,terms:data.terms,rules:data.rules,enabledAt:data.enabled&&!old.enabled?new Date():old.enabledAt,version:{increment:1}}});
    await tx.loyaltyRuleVersion.create({data:{clubId,version:saved.version,enabled:saved.enabled,rules:saved.rules}});
    await audit(tx,actor,clubId,'UPDATE_RULES','LoyaltyProgram',saved.id,{before:{enabled:old.enabled,rules:old.rules,version:old.version},after:data});return saved;
  });
}
export async function accountFor(tx,clubId,userId) {
  const row=await tx.loyaltyAccount.findUnique({where:{clubId_userId:{clubId,userId}}});check(row,'LOYALTY_NOT_ENROLLED','Enroll in the loyalty programme first',404);return row;
}
const expiryDate=(months,base=new Date())=>{const now=new Date(base);now.setUTCMonth(now.getUTCMonth()+months);return now;};

async function expireLots(tx,account) {
  const lots=await tx.loyaltyLot.findMany({where:{accountId:account.id,remainingPoints:{gt:0},expiresAt:{lte:new Date()}}});
  for(const lot of lots){await tx.loyaltyLedger.create({data:{accountId:account.id,kind:'EXPIRED',points:-lot.remainingPoints,sourceKey:`expiry:${lot.id}`,reference:lot.ledgerId,reason:'Earned points expired'}});await tx.loyaltyLot.update({where:{id:lot.id},data:{remainingPoints:0}});}
  const soon=await tx.loyaltyLot.findMany({where:{accountId:account.id,remainingPoints:{gt:0},expiresAt:{gt:new Date(),lte:new Date(Date.now()+30*86400000)}}});
  for(const lot of soon){const old=await tx.notification.findFirst({where:{userId:account.userId,clubId:account.clubId,metadata:{path:['growthExpiryLot'],equals:lot.id}}});if(!old)await notifyUsers(tx,account.clubId,[account.userId],'Loyalty points expiring',`${lot.remainingPoints} points expire on ${lot.expiresAt.toISOString().slice(0,10)}.`,{growthExpiryLot:lot.id});}
}
async function qualification(tx,account,at=new Date()) {
  const since=new Date(at.getTime()-365*86400000);
  const rows=await tx.loyaltyLedger.aggregate({where:{accountId:account.id,activityAt:{gte:since,lte:at}},_sum:{qualifyingPoints:true}});return Math.max(0,rows._sum.qualifyingPoints??0);
}
async function tierFor(tx,account,rules,at=new Date()) {
  const points=await qualification(tx,account,at);return{points,tier:[...rules.tiers].reverse().find(t=>points>=t.threshold)??rules.tiers[0]};
}
async function availableLots(tx,account) {
  return tx.loyaltyLot.findMany({where:{accountId:account.id,remainingPoints:{gt:0},expiresAt:{gt:new Date()}},orderBy:[{expiresAt:'asc'},{id:'asc'}]});
}
async function credit(tx,account,{points,sourceKey,reason,reference,actorId,kind='EARNED',qualifyingPoints=0,activityAt=new Date(),metadata={}},rules) {
  if(points<=0)return null;
  const prior=await tx.loyaltyLedger.findUnique({where:{accountId_sourceKey:{accountId:account.id,sourceKey}}});if(prior)return prior;
  const previousTier=qualifyingPoints>0?(await tierFor(tx,account,rules,activityAt)).tier:null;
  const current=await tx.loyaltyAccount.findUnique({where:{id:account.id}});
  const debtOffset=Math.min(points,current.debtPoints);
  if(debtOffset)await tx.loyaltyAccount.update({where:{id:account.id},data:{debtPoints:{decrement:debtOffset}}});
  const row=await tx.loyaltyLedger.create({data:{accountId:account.id,points,kind,sourceKey,reason,reference,actorId,qualifyingPoints,activityAt,metadata:{...metadata,debtOffset}}});
  if(points>debtOffset)await tx.loyaltyLot.create({data:{accountId:account.id,ledgerId:row.id,remainingPoints:points-debtOffset,expiresAt:expiryDate(rules.expiryMonths,activityAt)}});
  await notifyUsers(tx,account.clubId,[account.userId],'Loyalty points added',`${points} points: ${reason}`,{ledgerId:row.id});
  if(previousTier){const next=(await tierFor(tx,account,rules,activityAt)).tier;if(next.name!==previousTier.name)await notifyUsers(tx,account.clubId,[account.userId],'Loyalty tier upgraded',`You have reached ${next.name}. ${next.benefits}`,{ledgerId:row.id,tier:next.name});}
  return row;
}
async function debit(tx,account,points,{allowDebt=false}={}) {
  const lots=await availableLots(tx,account),current=await tx.loyaltyAccount.findUnique({where:{id:account.id}});
  const available=lots.reduce((n,l)=>n+l.remainingPoints,0)-current.debtPoints;
  check(allowDebt||available>=points,'POINTS_INSUFFICIENT','Not enough available points');
  let left=points;const allocations=[];
  for(const lot of lots){const take=Math.min(left,lot.remainingPoints);if(!take)continue;await tx.loyaltyLot.update({where:{id:lot.id},data:{remainingPoints:{decrement:take}}});allocations.push({lotId:lot.id,points:take});left-=take;}
  if(left)await tx.loyaltyAccount.update({where:{id:account.id},data:{debtPoints:{increment:left}}});return{allocations,debtAdded:left};
}
async function activeCampaigns(tx,clubId,type,at=new Date()) {
  return tx.loyaltyCampaign.findMany({where:{clubId,type,isActive:true,startsAt:{lte:at},endsAt:{gt:at}}});
}
const bestBonus=rows=>[...rows].sort((a,b)=>b.bonusPoints-a.bonusPoints)[0];

export async function enroll(clubId,actor,{acceptedTerms,birthday,referralCode},userId=actor.id) {
  check(acceptedTerms===true,'TERMS_REQUIRED','Accept the published loyalty terms',400);
  if(birthday)check(/^\d{2}-\d{2}$/.test(birthday)&&validBirthday(birthday),'INVALID_BIRTHDAY','Birthday must be a valid MM-DD value',400);
  return growthTx(clubId,async tx=>{
    const p=await programFor(tx,clubId);check(p.enabled,'LOYALTY_DISABLED','The loyalty programme is not enabled');
    const user=await tx.user.findFirst({where:{id:userId,clubId,role:{in:['MEMBER','GUEST']}},select:{id:true}});check(user,'MEMBER_NOT_FOUND','Customer not found',404);
    const old=await tx.loyaltyAccount.findUnique({where:{clubId_userId:{clubId,userId}}});if(old)return old;
    let referrer=null;
    if(referralCode){referrer=await tx.loyaltyAccount.findFirst({where:{clubId,referralCode,status:'ACTIVE'}});check(referrer&&referrer.userId!==userId,'REFERRAL_INVALID','Referral code is not eligible',400);}
    const account=await tx.loyaltyAccount.create({data:{clubId,userId,cardNumber:opaqueCode('PTC'),referralCode:opaqueCode('REF'),birthday:birthday||null,referredById:referrer?.id??null,termsVersion:p.version}});
    const campaign=bestBonus(await activeCampaigns(tx,clubId,'SIGNUP'));
    if(campaign)await credit(tx,account,{points:campaign.bonusPoints,kind:'BONUS',sourceKey:'signup',reason:`Welcome bonus — ${campaign.name}`,metadata:{campaignId:campaign.id}},p.rules);
    await audit(tx,actor,clubId,'ENROLL','LoyaltyAccount',account.id,{termsVersion:p.version,staff:actor.id!==userId});return account;
  });
}
function validBirthday(value){const[m,d]=value.split('-').map(Number);const dt=new Date(Date.UTC(2000,m-1,d));return dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;}

export async function summary(clubId,userId) {
  const p=await getProgram(clubId),account=await accountFor(prisma,clubId,userId),lots=await availableLots(prisma,account),q=await tierFor(prisma,account,p.rules);
  const lifetime=await prisma.loyaltyLedger.aggregate({where:{accountId:account.id,points:{gt:0}},_sum:{points:true}});
  const nextTier=p.rules.tiers.find(t=>t.threshold>q.points)??null;
  const expiring=lots.filter(l=>l.expiresAt.getTime()<Date.now()+30*86400000).reduce((n,l)=>n+l.remainingPoints,0);
  return{account:{id:account.id,userId:account.userId,cardNumber:account.cardNumber,cardStatus:account.cardStatus,status:account.status,enrolledAt:account.enrolledAt,referralCode:account.referralCode},enabled:p.enabled,availablePoints:lots.reduce((n,l)=>n+l.remainingPoints,0)-account.debtPoints,debtPoints:account.debtPoints,pendingPoints:0,reservedPoints:0,expiringPoints:expiring,expiryWindowDays:30,lifetimeEarned:lifetime._sum.points??0,qualifyingPoints:q.points,tier:q.tier,nextTier,terms:p.terms,rulesVersion:p.version};
}
export async function ledger(clubId,userId,query) {
  const account=await accountFor(prisma,clubId,userId);
  const rows=await prisma.loyaltyLedger.findMany({where:{accountId:account.id,...(query.kind?{kind:String(query.kind)}:{})},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(query)});return pageResult(rows,query);
}

export async function adjust(clubId,actor,userId,{points,reason,key}) {
  check(Number.isInteger(points)&&points!==0&&Math.abs(points)<=100000,'INVALID_POINTS','Adjustment must be a non-zero integer of at most 100,000 points',400);
  check(typeof reason==='string'&&reason.trim().length>=5&&reason.length<=2000,'REASON_REQUIRED','Record an adjustment reason of at least five characters',400);
  return growthTx(clubId,async tx=>{
    const account=await accountFor(tx,clubId,userId),p=await programFor(tx,clubId);
    const sourceKey=`adjust:${key}`;
    const old=await tx.loyaltyLedger.findUnique({where:{accountId_sourceKey:{accountId:account.id,sourceKey}}});
    if(old){check(old.points===points&&old.reason===reason,'IDEMPOTENCY_CONFLICT','This adjustment key was used for a different request');return old;}
    await expireLots(tx,account);
    let row;if(points>0)row=await credit(tx,account,{points,sourceKey,reason,kind:'ADJUSTED',actorId:actor.id},p.rules);
    else{const metadata=await debit(tx,account,-points,{allowDebt:true});row=await tx.loyaltyLedger.create({data:{accountId:account.id,kind:'ADJUSTED',points,sourceKey,reason,actorId:actor.id,metadata}});}
    await audit(tx,actor,clubId,'ADJUST_POINTS','LoyaltyAccount',account.id,{points,reason,ledgerId:row.id});return row;
  });
}

export async function cardAction(clubId,actor,userId,{action,reason}) {
  check(['SUSPEND_CARD','REPLACE_CARD','ACTIVATE_CARD','SUSPEND_ACCOUNT','ACTIVATE_ACCOUNT'].includes(action),'INVALID_ACTION','Unknown card/account action',400);
  check(reason?.trim().length>=3,'REASON_REQUIRED','A reason is required',400);
  return growthTx(clubId,async tx=>{
    const account=await accountFor(tx,clubId,userId);
    const data=action==='REPLACE_CARD'?{cardNumber:opaqueCode('PTC'),cardStatus:'ACTIVE'}:action.endsWith('ACCOUNT')?{status:action.startsWith('SUSPEND')?'SUSPENDED':'ACTIVE'}:{cardStatus:action==='SUSPEND_CARD'?'SUSPENDED':'ACTIVE'};
    const row=await tx.loyaltyAccount.update({where:{id:account.id},data});await audit(tx,actor,clubId,action,'LoyaltyAccount',account.id,{reason,previousCard:account.cardNumber});return row;
  });
}

export async function saveReward(clubId,actor,input,id) {
  const{version,...parsed}=rewardSchema.parse(input),data={...parsed,startsAt:parsed.startsAt?new Date(parsed.startsAt):null,endsAt:parsed.endsAt?new Date(parsed.endsAt):null};
  return growthTx(clubId,async tx=>{
    if(data.courtIds.length)check(await tx.court.count({where:{id:{in:data.courtIds},clubId,isActive:true}})===data.courtIds.length,'REWARD_COURTS_INVALID','Choose distinct active courts in this club',400);
    if(id){const old=await tx.loyaltyReward.findFirst({where:{id,clubId}});check(old,'REWARD_NOT_FOUND','Reward not found',404);expectVersion(old,version);}
    const row=id?await tx.loyaltyReward.update({where:{id},data:{...data,version:{increment:1}}}):await tx.loyaltyReward.create({data:{...data,clubId}});
    await audit(tx,actor,clubId,id?'UPDATE_REWARD':'CREATE_REWARD','LoyaltyReward',row.id,{...parsed});return row;
  });
}
export async function saveCampaign(clubId,actor,input,id) {
  const{version,...parsed}=campaignSchema.parse(input),data={...parsed,startsAt:new Date(parsed.startsAt),endsAt:new Date(parsed.endsAt)};
  return growthTx(clubId,async tx=>{
    if(id){const old=await tx.loyaltyCampaign.findFirst({where:{id,clubId}});check(old,'CAMPAIGN_NOT_FOUND','Campaign not found',404);expectVersion(old,version);}
    const row=id?await tx.loyaltyCampaign.update({where:{id},data:{...data,version:{increment:1}}}):await tx.loyaltyCampaign.create({data:{...data,clubId}});
    await audit(tx,actor,clubId,id?'UPDATE_CAMPAIGN':'CREATE_CAMPAIGN','LoyaltyCampaign',row.id,parsed);return row;
  });
}
export const courtVoucherPurchaseInput=z.object({rewardVersion:z.number().int().positive(),acceptedPointsCost:z.number().int().positive(),acceptedTerms:z.literal(true)}).strict();
const voucherPurchaseHash=(rewardId,input)=>requestHash({operation:'COURT_VOUCHER_PURCHASE',rewardId,...courtVoucherPurchaseInput.parse(input)});
export async function redeem(clubId,actor,rewardId,key,input={}) {
  return growthTx(clubId,async tx=>{
    const p=await programFor(tx,clubId),account=await accountFor(tx,clubId,actor.id);
    const prior=await tx.loyaltyRedemption.findUnique({where:{accountId_requestKey:{accountId:account.id,requestKey:key}}});
    if(prior){check(prior.rewardId===rewardId&&(!prior.requestHash||prior.requestHash===voucherPurchaseHash(rewardId,input)),'IDEMPOTENCY_CONFLICT','This key was used for different redemption details');return prior;}
    check(p.enabled,'LOYALTY_DISABLED','The loyalty programme is not enabled');check(account.status==='ACTIVE'&&account.cardStatus==='ACTIVE','ACCOUNT_SUSPENDED','This loyalty account or card is suspended',403);
    await expireLots(tx,account);
    const reward=await tx.loyaltyReward.findFirst({where:{id:rewardId,clubId,isActive:true}}),now=new Date();
    check(reward&&(!reward.startsAt||reward.startsAt<=now)&&(!reward.endsAt||reward.endsAt>now),'REWARD_UNAVAILABLE','This reward is not currently available',404);
    let purchaseHash=null;
    if(reward.courtBookingEnabled){const accepted=courtVoucherPurchaseInput.parse(input);expectVersion(reward,accepted.rewardVersion);check(accepted.acceptedPointsCost===reward.pointsCost,'REWARD_PRICE_CHANGED','The reward cost changed. Review it before confirming.');purchaseHash=voucherPurchaseHash(rewardId,accepted);}
    check(reward.stock>0,'REWARD_OUT_OF_STOCK','This reward is out of stock');
    const count=await tx.loyaltyRedemption.count({where:{accountId:account.id,rewardId,status:{not:'CANCELLED'}}});check(count<reward.perMemberLimit,'REWARD_LIMIT','You have reached this reward’s redemption limit');
    const metadata=await debit(tx,account,reward.pointsCost);
    const redemption=await tx.loyaltyRedemption.create({data:{accountId:account.id,rewardId,code:opaqueCode('RW'),pointsCost:reward.pointsCost,rewardSnapshot:{title:reward.title,type:reward.type,valueFils:reward.valueFils,terms:reward.terms,...(reward.courtBookingEnabled?{courtBookingEnabled:true,courtMinutes:reward.courtMinutes,courtIds:reward.courtIds,validityDays:reward.validityDays}:{})},expiresAt:new Date(now.getTime()+reward.validityDays*86400000),requestKey:key,requestHash:purchaseHash}});
    await tx.loyaltyReward.update({where:{id:rewardId},data:{stock:{decrement:1},version:{increment:1}}});
    await tx.loyaltyLedger.create({data:{accountId:account.id,kind:'REDEEMED',points:-reward.pointsCost,sourceKey:`redeem:${redemption.id}`,reference:redemption.id,reason:reward.title,metadata}});
    await audit(tx,actor,clubId,'REDEEM','LoyaltyRedemption',redemption.id,{rewardId,points:reward.pointsCost});
    await notifyUsers(tx,clubId,[actor.id],'Reward redeemed',`${reward.title} — ${reward.courtBookingEnabled?'saved in My Rewards. Choose an available court and time to use it.':'show the voucher at the club.'}`,{redemptionId:redemption.id});return redemption;
  });
}

export async function redemptionAction(clubId,actor,id,{action,reason,reference}) {
  check(['FULFILL','CANCEL'].includes(action),'INVALID_ACTION','Unknown redemption action',400);check(reason?.trim().length>=3,'REASON_REQUIRED','Record the reason or fulfillment details',400);
  return growthTx(clubId,async tx=>{
    const row=await tx.loyaltyRedemption.findFirst({where:{id,account:{clubId}},include:{account:true}});check(row,'VOUCHER_NOT_FOUND','Voucher not found',404);if(row.bookingId){check(action==='CANCEL','COURT_ALREADY_BOOKED','Court time is already booked; cancel the booking to return points');return cancelCourtRewardInTx(tx,clubId,actor,row,reason);}check(row.status==='ISSUED','VOUCHER_USED','This voucher is already closed');
    const p=await programFor(tx,clubId);
    if(action==='FULFILL'){
      check(row.expiresAt>new Date(),'VOUCHER_EXPIRED','This voucher expired');
      check(!row.rewardSnapshot.courtBookingEnabled,'VOUCHER_BOOKING_REQUIRED','The customer must choose an available court and time to use this prepaid court voucher');
      if(['COURT_TIME','VOUCHER'].includes(row.rewardSnapshot.type)&&row.rewardSnapshot.valueFils>0){
        check(reference?.trim(),'BOOKING_REFERENCE_REQUIRED','Record the actual booking reference; availability and any discount must be handled by the club',400);
        const booking=await tx.booking.findFirst({where:{id:reference,clubId,userId:row.account.userId,status:{not:'CANCELLED'}}});check(booking,'BOOKING_NOT_FOUND','An active booking owned by this customer is required',400);
      }
    }else{
      await credit(tx,row.account,{points:row.pointsCost,sourceKey:`reward-cancel:${id}`,reason:`Cancelled reward: ${reason}`,reference:id,kind:'RETURNED',actorId:actor.id},p.rules);
      await tx.loyaltyReward.update({where:{id:row.rewardId},data:{stock:{increment:1},version:{increment:1}}});
    }
    const saved=await tx.loyaltyRedemption.update({where:{id},data:{status:action==='FULFILL'?'FULFILLED':'CANCELLED',usedAt:action==='FULFILL'?new Date():null}});
    await audit(tx,actor,clubId,action,'LoyaltyRedemption',id,{reason,reference:reference??null});return saved;
  });
}

export const courtRewardInput=z.object({courtId:z.string().min(1),startTime:z.string().datetime({offset:true}),rewardVersion:z.number().int().positive(),acceptedPointsCost:z.number().int().positive(),acceptedTerms:z.literal(true)}).strict();
export const courtVoucherBookingInput=courtRewardInput.omit({rewardVersion:true,acceptedPointsCost:true});
export async function bookCourtVoucher(clubId,actor,redemptionId,input,key){
  const data=courtVoucherBookingInput.parse(input),hash=requestHash({redemptionId,...data});
  return growthTx(clubId,async tx=>{
    const account=await accountFor(tx,clubId,actor.id);
    const row=await tx.loyaltyRedemption.findFirst({where:{id:redemptionId,accountId:account.id}});
    check(row,'VOUCHER_NOT_FOUND','Voucher not found',404);
    const prior=await tx.loyaltyRedemption.findUnique({where:{accountId_bookingRequestKey:{accountId:account.id,bookingRequestKey:key}}});
    if(prior){check(prior.id===row.id&&prior.bookingRequestHash===hash,'IDEMPOTENCY_CONFLICT','This key was used for different voucher booking details');return prior;}
    check(account.status==='ACTIVE'&&account.cardStatus==='ACTIVE','ACCOUNT_SUSPENDED','An active loyalty account and card are required',403);
    check(row.status==='ISSUED'&&!row.bookingId,'VOUCHER_USED','This voucher is already used or closed');
    check(row.expiresAt>new Date(),'VOUCHER_EXPIRED','This voucher expired');
    const snapshot=row.rewardSnapshot;
    check(snapshot.type==='COURT_TIME'&&snapshot.courtBookingEnabled===true&&[60,90,120,150,180].includes(snapshot.courtMinutes)&&Array.isArray(snapshot.courtIds),'VOUCHER_NOT_BOOKABLE','This voucher requires club fulfilment; it has no online court-time entitlement',400);
    const endTime=new Date(Date.parse(data.startTime)+snapshot.courtMinutes*60000);
    check(endTime<=row.expiresAt,'VOUCHER_BOOKING_DATE','Choose a session that finishes before this voucher expires',400);
    // Honour the entitlement bought with points even if the catalogue price, stock,
    // availability or programme enablement subsequently changes. Booking policies still apply.
    const booking=await createCourtRewardBooking(tx,clubId,actor,{...snapshot,pointsCost:row.pointsCost},data);
    const saved=await tx.loyaltyRedemption.update({where:{id:row.id},data:{status:'BOOKED',bookingId:booking.id,usedAt:new Date(),bookingRequestKey:key,bookingRequestHash:hash,rewardSnapshot:{...snapshot,courtId:booking.courtId,courtName:booking.courtName,startTime:booking.startTime.toISOString(),endTime:booking.endTime.toISOString(),bookingId:booking.id}}});
    await audit(tx,actor,clubId,'BOOK_COURT_WITH_VOUCHER','LoyaltyRedemption',row.id,{bookingId:booking.id,courtId:booking.courtId,pointsAlreadyPaid:row.pointsCost});
    await notifyUsers(tx,clubId,[actor.id],'Court booked with reward voucher',`${snapshot.courtMinutes} minutes on ${booking.courtName}. Booking ${booking.id}. No additional points or BHD charged.`,{bookingId:booking.id,redemptionId:row.id});
    const admins=await tx.user.findMany({where:{clubId,role:'CLUB_ADMIN'},select:{id:true}});
    await notifyUsers(tx,clubId,admins.map(a=>a.id),'Court reward voucher used',`${actor.fullName} booked ${booking.courtName} using a prepaid points voucher.`,{bookingId:booking.id,redemptionId:row.id});
    return saved;
  });
}
export async function bookCourtReward(clubId,actor,rewardId,input,key){
  const data=courtRewardInput.parse(input),hash=requestHash({rewardId,...data});
  return growthTx(clubId,async tx=>{
    const p=await programFor(tx,clubId),account=await accountFor(tx,clubId,actor.id);
    const prior=await tx.loyaltyRedemption.findUnique({where:{accountId_requestKey:{accountId:account.id,requestKey:key}}});
    if(prior){check(prior.rewardId===rewardId&&prior.requestHash===hash,'IDEMPOTENCY_CONFLICT','This key was used for different reward booking details');return prior;}
    check(p.enabled,'LOYALTY_DISABLED','The loyalty programme is disabled');
    check(account.status==='ACTIVE'&&account.cardStatus==='ACTIVE','ACCOUNT_SUSPENDED','An active loyalty account and card are required',403);
    const reward=await tx.loyaltyReward.findFirst({where:{id:rewardId,clubId,isActive:true}}),now=new Date();
    check(reward?.courtBookingEnabled&&reward.type==='COURT_TIME'&&(!reward.startsAt||reward.startsAt<=now)&&(!reward.endsAt||reward.endsAt>now),'REWARD_UNAVAILABLE','This direct court-time reward is not available',404);
    expectVersion(reward,data.rewardVersion);check(data.acceptedPointsCost===reward.pointsCost,'REWARD_PRICE_CHANGED','The reward cost changed. Review it before confirming.');
    check(reward.stock>0,'REWARD_OUT_OF_STOCK','This reward is out of stock');
    check(await tx.loyaltyRedemption.count({where:{accountId:account.id,rewardId,status:{not:'CANCELLED'}}})<reward.perMemberLimit,'REWARD_LIMIT','Your redemption limit has been reached');
    await expireLots(tx,account);const allocations=await debit(tx,account,reward.pointsCost);
    const booking=await createCourtRewardBooking(tx,clubId,actor,reward,data);
    const row=await tx.loyaltyRedemption.create({data:{accountId:account.id,rewardId,code:opaqueCode('RW'),pointsCost:reward.pointsCost,bookingId:booking.id,status:'BOOKED',requestKey:key,requestHash:hash,expiresAt:booking.endTime,rewardSnapshot:{title:reward.title,type:reward.type,valueFils:reward.valueFils,terms:reward.terms,courtMinutes:reward.courtMinutes,courtId:booking.courtId,courtName:booking.courtName,startTime:booking.startTime.toISOString(),endTime:booking.endTime.toISOString(),bookingId:booking.id}}});
    await tx.loyaltyReward.update({where:{id:rewardId},data:{stock:{decrement:1}}});
    await tx.loyaltyLedger.create({data:{accountId:account.id,kind:'REDEEMED',points:-reward.pointsCost,sourceKey:`redeem:${row.id}`,reference:row.id,reason:`Court booking: ${reward.title}`,metadata:{...allocations,bookingId:booking.id}}});
    await audit(tx,actor,clubId,'BOOK_COURT_WITH_POINTS','LoyaltyRedemption',row.id,{bookingId:booking.id,points:reward.pointsCost,courtId:booking.courtId});
    await notifyUsers(tx,clubId,[actor.id],'Court booked with points',`${reward.courtMinutes} minutes on ${booking.courtName}. Booking ${booking.id}.`,{bookingId:booking.id,redemptionId:row.id});
    const admins=await tx.user.findMany({where:{clubId,role:'CLUB_ADMIN'},select:{id:true}});
    await notifyUsers(tx,clubId,admins.map(a=>a.id),'Loyalty court booking',`${actor.fullName} booked ${booking.courtName} using ${reward.pointsCost} points.`,{bookingId:booking.id,redemptionId:row.id});
    return row;
  });
}

export async function findCourtRewardBooking(bookingId){
  if(!String(bookingId).startsWith('RWD-'))return null;
  if(process.env.APP_PROFILE!=='render-staging'&&process.env.LOCAL_ISOLATED!=='true'&&process.env.NODE_ENV!=='test')return null;
  return prisma.loyaltyRedemption.findUnique({where:{bookingId}});
}
async function cancelCourtRewardInTx(tx,clubId,actor,row,reason){
  check(actor.role==='CLUB_ADMIN','CLUB_CANCELLATION_REQUIRED','Contact the club to cancel your court reward booking',403);
  if(row.status==='CANCELLED')return row;
  const booking=await tx.booking.findFirst({where:{id:row.bookingId,clubId}});
  check(booking&&booking.status!=='COMPLETED','COURT_REWARD_COMPLETED','A completed court booking cannot be refunded as an unused reward');
  check(row.status==='BOOKED','REWARD_ALREADY_CLOSED','This reward booking is already closed');
  const account=row.account??await tx.loyaltyAccount.findUnique({where:{id:row.accountId}}),p=await programFor(tx,clubId);
  await tx.booking.update({where:{id:booking.id},data:{status:'CANCELLED',paymentStatus:'CANCELLED',cancelledAt:new Date(),cancelReason:reason}});
  await tx.bookingStatusEvent.create({data:{bookingId:booking.id,status:'CANCELLED',actorUserId:actor.id,reason}});
  await credit(tx,account,{points:row.pointsCost,sourceKey:`reward-cancel:${row.id}`,kind:'RETURNED',reference:row.id,reason:`Court reward cancelled: ${reason}`,actorId:actor.id},p.rules);
  await tx.loyaltyReward.update({where:{id:row.rewardId},data:{stock:{increment:1}}});
  const saved=await tx.loyaltyRedemption.update({where:{id:row.id},data:{status:'CANCELLED'}});
  await audit(tx,actor,clubId,'CANCEL_POINTS_BOOKING','LoyaltyRedemption',row.id,{reason,bookingId:booking.id});
  await notifyUsers(tx,clubId,[account.userId],'Court reward booking cancelled',`${row.pointsCost} points returned. ${reason}`,{bookingId:booking.id,redemptionId:row.id});return saved;
}
export async function cancelCourtRewardBooking(clubId,actor,bookingId,reason){
  check(typeof reason==='string'&&reason.trim().length>=3,'REASON_REQUIRED','Record the cancellation reason',400);
  return growthTx(clubId,async tx=>{const row=await tx.loyaltyRedemption.findFirst({where:{bookingId,account:{clubId}},include:{account:true}});check(row,'REWARD_NOT_FOUND','Reward booking not found',404);await cancelCourtRewardInTx(tx,clubId,actor,row,reason);return tx.booking.findUnique({where:{id:bookingId},include:{court:true,user:true}});});
}

async function reverseLedger(tx,account,earned,reason) {
  const sourceKey=`reverse:${earned.id}`;
  if(await tx.loyaltyLedger.findUnique({where:{accountId_sourceKey:{accountId:account.id,sourceKey}}}))return;
  // Remove remaining units from this specific earning first. Already-expired
  // units do not become debt; already-spent units must be recovered.
  const lots=await tx.loyaltyLot.findMany({where:{ledgerId:earned.id}});
  const expired=await tx.loyaltyLedger.aggregate({where:{accountId:account.id,kind:'EXPIRED',reference:earned.id},_sum:{points:true}});
  const toReverse=Math.max(0,earned.points+(expired._sum.points??0));
  let remaining=toReverse;const allocations=[];
  for(const lot of lots){const n=Math.min(remaining,lot.remainingPoints);if(n){await tx.loyaltyLot.update({where:{id:lot.id},data:{remainingPoints:{decrement:n}}});remaining-=n;allocations.push({lotId:lot.id,points:n});}}
  if(remaining){const extra=await debit(tx,account,remaining,{allowDebt:true});allocations.push(...extra.allocations);}
  await tx.loyaltyLedger.create({data:{accountId:account.id,kind:'REVERSED',points:-toReverse,qualifyingPoints:-earned.qualifyingPoints,activityAt:earned.activityAt,sourceKey,reference:earned.reference,reason,metadata:{originalLedgerId:earned.id,allocations}}});
}

export async function syncBookingLoyalty(bookingId) {
  const booking=await prisma.booking.findUnique({where:{id:bookingId},include:{payment:true}});if(!booking?.clubId)return;
  return growthTx(booking.clubId,async tx=>{
    const b=await tx.booking.findUnique({where:{id:bookingId},include:{payment:true}}),p=await programFor(tx,booking.clubId);
    const account=await tx.loyaltyAccount.findUnique({where:{clubId_userId:{clubId:b.clubId,userId:b.userId}}});if(!account)return;
    await expireLots(tx,account);
    const sourceKey=`booking:${bookingId}`;
    const old=await tx.loyaltyLedger.findUnique({where:{accountId_sourceKey:{accountId:account.id,sourceKey}}});
    const paid=b.paymentStatus==='CONFIRMED'&&(!b.payment||b.payment.status==='CONFIRMED');
    if(old&&(!paid||['CANCELLED','NO_SHOW'].includes(b.status))) {await reverseLedger(tx,account,old,'Booking cancelled, unpaid or refunded');
      const bonuses=await tx.loyaltyLedger.findMany({where:{reference:bookingId,kind:'BONUS'}});for(const bonus of bonuses){const a=await tx.loyaltyAccount.findUnique({where:{id:bonus.accountId}});await reverseLedger(tx,a,bonus,'Qualifying booking reversed');}return;}
    if(old||account.status!=='ACTIVE'||b.status!=='COMPLETED'||!paid||b.currencyCode!=='BHD'||!b.completedAt||b.completedAt<account.enrolledAt)return;
    const ruleVersion=await tx.loyaltyRuleVersion.findFirst({where:{clubId:b.clubId,effectiveAt:{lte:b.completedAt}},orderBy:{effectiveAt:'desc'}});
    if(!ruleVersion?.enabled)return;
    if(b.totalMinor<=0n)return; // Points-funded/free court time never earns booking or referral points.
    const rules=ruleVersion.rules;
    const tier=await tierFor(tx,account,rules,b.completedAt),campaigns=await activeCampaigns(tx,b.clubId,'MULTIPLIER',b.completedAt);
    const campaignBps=Math.max(10000,...campaigns.map(c=>c.multiplierBps));
    // Existing booking integers have exponent 2. Explicit boundary conversion
    // to fils; do not change/reinterpret stored booking fields.
    check(b.pricingVersion===1,'CURRENCY_VERSION_UNSUPPORTED','Booking pricing version needs an explicit loyalty amount adapter');
    const eligibleFils=BigInt(b.totalMinor)*10n;
    const points=Number(eligibleFils*BigInt(rules.pointsPerBhd)*BigInt(tier.tier.multiplierBps)*BigInt(campaignBps)/1000n/10000n/10000n);
    check(Number.isSafeInteger(points)&&points<=100000000,'POINTS_OVERFLOW','Calculated earning exceeds the supported limit');
    await credit(tx,account,{points,sourceKey,reason:'Paid and completed court booking',reference:bookingId,qualifyingPoints:points,activityAt:b.completedAt,metadata:{eligibleFils:eligibleFils.toString(),bookingCurrencyExponent:2,rulesVersion:ruleVersion.version,tier:tier.tier.name,campaignBps}},rules);
    if(account.referredById){
      const first=await tx.loyaltyLedger.count({where:{accountId:account.id,kind:'EARNED'}});
      const campaign=bestBonus(await activeCampaigns(tx,b.clubId,'REFERRAL',b.completedAt));
      if(first===1&&campaign){const referrer=await tx.loyaltyAccount.findUnique({where:{id:account.referredById}});if(referrer?.status==='ACTIVE')for(const a of [account,referrer])await credit(tx,a,{points:campaign.bonusPoints,kind:'BONUS',sourceKey:`referral:${account.id}`,reason:`Qualified referral — ${campaign.name}`,reference:bookingId,metadata:{campaignId:campaign.id}},p.rules);}
    }
  });
}

export async function tournamentAwards(tx,clubId,category) {
  const p=await programFor(tx,clubId);if(!p.enabled)return;
  const campaigns=await tx.loyaltyCampaign.findMany({where:{clubId,isActive:true,type:{in:['TOURNAMENT_WIN','TOURNAMENT_PARTICIPATION']},startsAt:{lte:new Date()},endsAt:{gt:new Date()}}});
  for(const entry of category.entries.filter(e=>e.status==='CONFIRMED'))for(const type of ['TOURNAMENT_PARTICIPATION',...(category.placements[0]?.entryId===entry.id?['TOURNAMENT_WIN']:[])]){
    const campaign=bestBonus(campaigns.filter(c=>c.type===type));if(!campaign)continue;
    for(const userId of [entry.captainId,entry.partnerId].filter(Boolean)){const account=await tx.loyaltyAccount.findUnique({where:{clubId_userId:{clubId,userId}}});if(account?.status==='ACTIVE')await credit(tx,account,{points:campaign.bonusPoints,kind:'BONUS',sourceKey:`tournament:${category.id}:${category.version}:${type}`,reference:`tournament:${category.id}`,reason:`${category.name} — ${type==='TOURNAMENT_WIN'?'winner':'participation'} bonus`,metadata:{campaignId:campaign.id,categoryVersion:category.version}},p.rules);}
  }
}
export async function reverseTournamentAwards(tx,clubId,categoryId) {
  const rows=await tx.loyaltyLedger.findMany({where:{reference:`tournament:${categoryId}`,kind:'BONUS',account:{clubId}}});
  for(const row of rows){const account=await tx.loyaltyAccount.findUnique({where:{id:row.accountId}});await expireLots(tx,account);await reverseLedger(tx,account,row,'Tournament result publication reopened');}
}

// These helpers run inside the caller's existing club transaction so fees,
// balances, entry state and prize publication commit or roll back together.
export async function spendEntryPoints(tx,clubId,entry,share,actor) {
  const program=await programFor(tx,clubId),account=await accountFor(tx,clubId,share.userId);
  check(program.enabled&&account.status==='ACTIVE'&&account.cardStatus==='ACTIVE','LOYALTY_UNAVAILABLE','An active loyalty account and card are required for entry points payment',400);
  const sourceKey=`entry:${entry.id}:payment:${share.userId}`;
  const prior=await tx.loyaltyLedger.findUnique({where:{accountId_sourceKey:{accountId:account.id,sourceKey}}});
  if(prior)return prior;
  await expireLots(tx,account);
  const metadata=await debit(tx,account,share.pointsCost);
  return tx.loyaltyLedger.create({data:{accountId:account.id,kind:'TOURNAMENT_ENTRY',points:-share.pointsCost,sourceKey,reference:entry.id,reason:'Tournament entry fee',actorId:actor.id,metadata}});
}

export async function refundEntryPoints(tx,entry,reason) {
  const shares=await tx.tournamentEntryPayment.findMany({where:{entryId:entry.id}});
  if(!shares.some(s=>s.pointsPaid>s.pointsRefunded))return;
  const category=await tx.tournamentCategory.findUnique({where:{id:entry.categoryId},include:{event:true}});
  const program=await programFor(tx,category.event.clubId);
  for(const share of shares){
    if(share.pointsPaid<=share.pointsRefunded)continue;
    const account=await accountFor(tx,category.event.clubId,share.userId);
    await credit(tx,account,{points:share.pointsPaid-share.pointsRefunded,sourceKey:`entry:${entry.id}:refund:${share.userId}`,reason:`Tournament entry refunded: ${reason}`,reference:entry.id,kind:'RETURNED'},program.rules);
    await tx.tournamentEntryPayment.update({where:{id:share.id},data:{pointsRefunded:share.pointsPaid}});
  }
  await tx.tournamentEntry.update({where:{id:entry.id},data:{pointsRefunded:shares.reduce((n,s)=>n+s.pointsPaid,0)}});
}

export async function creditPrizePoints(tx,clubId,userId,awardId,points,actor) {
  const program=await programFor(tx,clubId),account=await accountFor(tx,clubId,userId);
  check(program.enabled&&account.status==='ACTIVE','PRIZE_ACCOUNT_UNAVAILABLE','Winner must have an active loyalty account and the programme must be enabled',400);
  return credit(tx,account,{points,sourceKey:`prize:${awardId}:${userId}`,reference:`prize:${awardId}`,reason:'Tournament placement prize',kind:'PRIZE',actorId:actor?.id},program.rules);
}

export async function reversePrizePoints(tx,clubId,awardId) {
  const rows=await tx.loyaltyLedger.findMany({where:{reference:`prize:${awardId}`,kind:'PRIZE',account:{clubId}}});
  for(const row of rows){const account=await tx.loyaltyAccount.findUnique({where:{id:row.accountId}});await expireLots(tx,account);await reverseLedger(tx,account,row,'Tournament prize revoked after result correction');}
}

export async function reconcileGrowthJobs(limit=50) {
  const jobs=await prisma.growthJob.findMany({orderBy:{updatedAt:'asc'},take:limit});let processed=0;
  for(const job of jobs){try{await syncBookingLoyalty(job.bookingId);await prisma.growthJob.deleteMany({where:{id:job.id,revision:job.revision}});processed++;}catch(error){console.error('[growth-reconcile]',job.id,error.code??'FAILED');}}
  return{processed,remaining:await prisma.growthJob.count()};
}
export async function reconcileClub(clubId,actor) {
  const bookings=await prisma.booking.findMany({where:{clubId,OR:[{status:'COMPLETED'},{paymentStatus:'REFUNDED'},{status:'CANCELLED'}]},select:{id:true},orderBy:{updatedAt:'desc'},take:500});
  for(const b of bookings)await syncBookingLoyalty(b.id);
  await growthTx(clubId,async tx=>{
    const p=await programFor(tx,clubId),accounts=await tx.loyaltyAccount.findMany({where:{clubId}}),birthdayCampaign=bestBonus(await activeCampaigns(tx,clubId,'BIRTHDAY'));
    const bahrain=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Bahrain',month:'2-digit',day:'2-digit',year:'numeric'}).format(new Date()),[month,day,year]=bahrain.split('/');
    for(const account of accounts){await expireLots(tx,account);if(p.enabled&&account.status==='ACTIVE'&&birthdayCampaign&&account.birthday===`${month}-${day}`)await credit(tx,account,{points:birthdayCampaign.bonusPoints,sourceKey:`birthday:${year}`,kind:'BONUS',reason:`Birthday bonus — ${birthdayCampaign.name}`,metadata:{campaignId:birthdayCampaign.id}},p.rules);}
    await audit(tx,actor,clubId,'RECONCILE','LoyaltyProgram',p.id,{bookingsChecked:bookings.length});
  });
  return{bookingsChecked:bookings.length};
}
