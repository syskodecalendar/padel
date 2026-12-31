import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../db.js";
import { audit, check, expectVersion, growthTx, notifyUsers, requestHash } from "./common.js";
import { DEFAULT_SCORE_RULES, drawPlan, qualifierKnockoutPlan, standings, validateScore, teamLevel } from "./tournamentEngine.js";
import { tournamentAwards, reverseTournamentAwards, spendEntryPoints, refundEntryPoints } from "./loyaltyService.js";

import { levelValue, letterValue, rosterLevels, checkCategoryLevels } from "./playerLevels.js";

import { prizeSchema, normalizedPrizes, publishPrizes, revokePrizes } from "./tournamentPrizes.js";

const text = max => z.string().trim().max(max);
const instant = z.string().datetime({ offset: true });
const scoreRules = z.object({ bestOf: z.union([z.literal(1), z.literal(3)]), gamesPerSet: z.union([z.literal(4),z.literal(6)]), finalSetMatchTiebreak: z.boolean(), goldenPoint: z.boolean() }).strict();
export const eventSchema = z.object({
  title: text(140).min(3), description: text(8000).default(""), venue: text(200).default(""), bannerUrl: z.union([z.string().url().refine(s=>s.startsWith('https://')),z.literal("")]).nullable().optional(),
  startsAt: instant, endsAt: instant, registrationOpensAt: instant, registrationClosesAt: instant,
  rules: text(12000).default(""), refundPolicy: text(4000).default(""), prizes: text(4000).default(""), announcement: text(4000).default(""),
  initialCategory:z.lazy(()=>categorySchema).optional(), categoryUpdate:z.lazy(()=>z.object({id:z.string().min(1),data:categorySchema}).strict()).optional(), version: z.number().int().positive().optional()
}).strict().superRefine((v,ctx)=> {
  if (Date.parse(v.endsAt)<=Date.parse(v.startsAt)) ctx.addIssue({code:'custom',message:'Event end must follow its start',path:['endsAt']});
  if (Date.parse(v.registrationClosesAt)<=Date.parse(v.registrationOpensAt) || Date.parse(v.registrationClosesAt)>Date.parse(v.startsAt)) ctx.addIssue({code:'custom',message:'Registration must close after opening and no later than the event start',path:['registrationClosesAt']});
});
export const categorySchema = z.object({
  name: text(100).min(2), playType:z.enum(["SINGLES","DOUBLES"]).default("DOUBLES"), entryMode:z.enum(["FREE","BHD","POINTS","MIXED"]).optional(), entryPoints:z.number().int().min(0).max(1000000).default(0), allowedLevelCodes:z.array(letterValue).max(12).default([]), prizeDefinitions:z.array(prizeSchema).max(20).default([]), format: z.enum(["KNOCKOUT","ROUND_ROBIN","GROUP_KNOCKOUT"]), capacity: z.number().int().min(2).max(128),
  entryFeeFils: z.number().int().min(0).max(10000000), eligibility: text(4000).default(""), minLevel: levelValue.nullable().default(null), maxLevel: levelValue.nullable().default(null), approvalRequired: z.boolean().default(false), waitlistEnabled: z.boolean().default(true),
  holdMinutes: z.number().int().min(15).max(10080).default(60), groupCount: z.number().int().min(2).max(16).default(2), qualifiersPerGroup: z.number().int().min(1).max(8).default(2),
  minRestMinutes: z.number().int().min(0).max(240).default(30), scoreRules: scoreRules.default(DEFAULT_SCORE_RULES), version: z.number().int().positive().optional()
}).strict().superRefine((v,ctx)=>{
  const mode=v.entryMode??(v.entryFeeFils>0?'BHD':'FREE');
  const good=mode==='FREE'?v.entryFeeFils===0&&v.entryPoints===0:mode==='BHD'?v.entryFeeFils>0&&v.entryPoints===0:mode==='POINTS'?v.entryFeeFils===0&&v.entryPoints>0:v.entryFeeFils>0&&v.entryPoints>0;
  if(!good)ctx.addIssue({code:'custom',path:['entryMode'],message:'Free has no fees; BHD requires money only; points requires points only; combined requires both.'});
  if(new Set(v.prizeDefinitions.map(p=>p.key).filter(Boolean)).size!==v.prizeDefinitions.filter(p=>p.key).length)ctx.addIssue({code:'custom',path:['prizeDefinitions'],message:'Prize identifiers must be unique'});
  if(new Set(v.allowedLevelCodes).size!==v.allowedLevelCodes.length)ctx.addIssue({code:'custom',path:['allowedLevelCodes'],message:'Choose each grade once'});
  if(v.allowedLevelCodes.length&&(v.minLevel!=null||v.maxLevel!=null))ctx.addIssue({code:'custom',path:['allowedLevelCodes'],message:'Choose either letter grades or a numeric range for category eligibility'});
  if(v.prizeDefinitions.some(p=>p.position>(v.format==='ROUND_ROBIN'?v.capacity:2)))ctx.addIssue({code:'custom',path:['prizeDefinitions'],message:'Choose a valid placing: champion/runner-up for knockout formats, or a league position'});
  if(v.minLevel!=null&&v.maxLevel!=null&&v.minLevel>v.maxLevel)ctx.addIssue({code:'custom',message:'Minimum level cannot exceed maximum level',path:['maxLevel']});if(v.format==='ROUND_ROBIN'&&v.capacity>32)ctx.addIssue({code:'custom',message:'Round robin supports up to 32 teams',path:['capacity']});});
export const entrySchema = z.object({ categoryId: z.string().min(1), teamName: text(100).min(2), partnerEmail: z.string().email().transform(s=>s.toLowerCase()).optional(), entryType:z.enum(["REGULAR","HONORARY","FREE_PASS"]).default("REGULAR"), waiverReason:text(2000).default(""),
  captainId: z.string().optional(), acceptedTerms: z.literal(true), partnerConsentRecorded: z.boolean().optional(), notes: text(2000).default("") }).strict();
export const entryActionSchema = z.object({ action: z.enum(['APPROVE','REJECT','PROMOTE','CASH_RECEIVED','WAIVE','WITHDRAW','REFUND_RECORDED','CHECK_IN','SEED','PAY_POINTS']), payerUserId:z.string().optional(), pointsConsentRecorded:z.boolean().optional(), reason: text(2000).min(3), reference: text(120).optional(), seed: z.number().int().min(1).max(128).optional() }).strict();

const fullCategory = { event: true, prizeAwards:{orderBy:{createdAt:"asc"}}, entries: { include:{payments:true}, orderBy: { createdAt: "asc" } }, matches: { orderBy: [{stage:'asc'},{round:'asc'},{position:'asc'}] } };
export async function eventFor(tx, clubId, id) {
  const row = await tx.tournamentEvent.findFirst({ where: { id, clubId } });
  check(row, "EVENT_NOT_FOUND", "Tournament not found", 404); return row;
}
export async function categoryFor(tx, clubId, id) {
  const row = await tx.tournamentCategory.findFirst({ where: { id, event: { clubId } }, include: fullCategory });
  check(row, "CATEGORY_NOT_FOUND", "Category not found", 404); return row;
}
const visibleEvent = event => ['PUBLISHED','ARCHIVED'].includes(event.status);
const publicEntry = row => ({ id: row.id, categoryId: row.categoryId, teamName: row.teamName, seed: row.seed, teamLevel: teamLevel(row), levelCodes:[...new Set((row.roster??[]).map(p=>p.levelCode).filter(Boolean))] });
const publicMatch = row => { const {approvedById,resultReason,...safe}=row;return safe; };

export async function saveEvent(clubId, actor, input, id) {
  const parsed = eventSchema.parse(input);
  const {version,initialCategory,categoryUpdate,...values} = parsed;
  check(!initialCategory||!categoryUpdate,"CATEGORY_INPUT_CONFLICT","Choose an initial category or category update",400);
  check(!categoryUpdate||id,"EVENT_REQUIRED","Category updates require an existing tournament",400);
  const data = {...values, bannerUrl: values.bannerUrl || null, startsAt:new Date(values.startsAt),endsAt:new Date(values.endsAt),registrationOpensAt:new Date(values.registrationOpensAt),registrationClosesAt:new Date(values.registrationClosesAt)};
  return growthTx(clubId, async tx=>{
    const old = id ? await eventFor(tx,clubId,id) : null;
    if(old) {
      expectVersion(old,version);
      check(!['CANCELLED','ARCHIVED'].includes(old.status),'EVENT_LOCKED','Cancelled or archived events are read-only');
      const drawn = await tx.tournamentCategory.count({where:{eventId:id,drawPublishedAt:{not:null}}});
      if(drawn) check(['startsAt','endsAt','registrationOpensAt','registrationClosesAt','rules','refundPolicy'].every(key=>String(old[key] instanceof Date?old[key].toISOString():old[key])===String(data[key] instanceof Date?data[key].toISOString():data[key])),'RULES_LOCKED','Published draws freeze event dates, registration and rules');
    }
    const saved = old ? await tx.tournamentEvent.update({where:{id},data:{...data,version:{increment:1}}}) : await tx.tournamentEvent.create({data:{...data,clubId}});
    if(initialCategory){const{version:unused,...category}=categoryData(initialCategory);await tx.tournamentCategory.create({data:{...category,eventId:saved.id}});}
    if(categoryUpdate)await saveCategoryInTx(tx,clubId,actor,saved.id,categoryUpdate.data,categoryUpdate.id);
    await audit(tx,actor,clubId,old?'UPDATE':'CREATE','TournamentEvent',saved.id,{title:saved.title});return saved;
  });
}

export async function eventAction(clubId,actor,id,{action,version,reason}) {
  return growthTx(clubId,async tx=>{
    const event=await eventFor(tx,clubId,id);expectVersion(event,version);
    check(['PUBLISH','CANCEL','ARCHIVE'].includes(action),'INVALID_ACTION','Unknown event action',400);
    if(action==='PUBLISH') {
      check(event.status==='DRAFT','EVENT_LOCKED','Only draft events can be published');
      check(event.rules.trim()&&event.refundPolicy.trim(),'RULES_REQUIRED','Add event rules and the cancellation/refund policy before publishing',400);
      check(await tx.tournamentCategory.count({where:{eventId:id}}),'CATEGORY_REQUIRED','Add at least one category');
    }
    if(action==='CANCEL') {
      check(!['CANCELLED','ARCHIVED'].includes(event.status),'EVENT_LOCKED','Event is already closed');
      check(reason?.trim().length>=3,'REASON_REQUIRED','Record a cancellation reason',400);
      const entries=await tx.tournamentEntry.findMany({where:{category:{eventId:id},status:{in:['HELD','OFFERED','CONFIRMED','WAITLIST']}}});
      const categories=await tx.tournamentCategory.findMany({where:{eventId:id},select:{id:true}});
      for(const category of categories){await reverseTournamentAwards(tx,clubId,category.id);await revokePrizes(tx,clubId,category.id,actor);}
      for(const entry of entries) await withdraw(tx,entry,reason);
      await tx.tournamentMatch.updateMany({where:{category:{eventId:id},status:{not:'COMPLETED'}},data:{status:'CANCELLED',courtId:null,startsAt:null,endsAt:null}});
      await tx.tournamentCategory.updateMany({where:{eventId:id},data:{status:'CANCELLED',winnersPublishedAt:null}});
      await notifyUsers(tx,clubId,entries.flatMap(e=>[e.captainId,e.partnerId]),'Tournament cancelled',`${event.title}: ${reason}`,{eventId:id});
    }
    if(action==='ARCHIVE')check(!(await tx.tournamentCategory.count({where:{eventId:id,status:{notIn:['COMPLETED','CANCELLED']}}})),'EVENT_INCOMPLETE','Complete or cancel every category before archiving');
    const row=await tx.tournamentEvent.update({where:{id},data:{status:{PUBLISH:'PUBLISHED',CANCEL:'CANCELLED',ARCHIVE:'ARCHIVED'}[action],version:{increment:1}}});
    await audit(tx,actor,clubId,action,'TournamentEvent',id,{reason:reason??null});return row;
  });
}

function categoryData(input){const data=categorySchema.parse(input);return{...data,entryMode:data.entryMode??(data.entryFeeFils>0?'BHD':'FREE'),prizeDefinitions:normalizedPrizes(data.prizeDefinitions)};}
async function saveCategoryInTx(tx,clubId,actor,eventId,input,id){
  const {version,...data}=categoryData(input),event=await eventFor(tx,clubId,eventId);
  check(!['CANCELLED','ARCHIVED'].includes(event.status),'EVENT_LOCKED','This event is read-only');
  const old=id?await categoryFor(tx,clubId,id):null;
  if(old){
    check(old.eventId===eventId,'CATEGORY_NOT_FOUND','Category not found',404);expectVersion(old,version);
    if(old.entries.length||old.matches.length){
      const structural=['playType','format','capacity','eligibility','minLevel','maxLevel','approvalRequired','waitlistEnabled','holdMinutes','groupCount','qualifiersPerGroup','minRestMinutes','scoreRules','allowedLevelCodes'];
      check(structural.every(k=>isDeepStrictEqual(old[k],data[k])),'CATEGORY_STRUCTURE_LOCKED','Playing format, capacity, eligibility and scoring lock after entries. Fees apply only to future entries; existing charges remain unchanged.');
    }
    if(old.winnersPublishedAt)check(old.prizeDefinitions.every(prize=>data.prizeDefinitions.some(p=>p.key===prize.key&&isDeepStrictEqual(p,prize))),'PUBLISHED_PRIZE_LOCKED','Published prizes cannot be removed or changed. Add a new prize, or reopen the official result for correction.');
  }
  const row=old?await tx.tournamentCategory.update({where:{id},data:{...data,version:{increment:1}}}):await tx.tournamentCategory.create({data:{...data,eventId}});
  if(old?.winnersPublishedAt){const added=data.prizeDefinitions.filter(p=>!old.prizeDefinitions.some(o=>o.key===p.key));await publishPrizes(tx,clubId,{...old,version:row.version,prizeDefinitions:added},actor);}
  await audit(tx,actor,clubId,old?'UPDATE':'CREATE','TournamentCategory',row.id,{name:row.name,feesApplyTo:'FUTURE_ENTRIES',previousFee:old?{fils:old.entryFeeFils,points:old.entryPoints}:null,newFee:{fils:row.entryFeeFils,points:row.entryPoints}});
  return row;
}
export async function saveCategory(clubId,actor,eventId,input,id) {
  return growthTx(clubId,tx=>saveCategoryInTx(tx,clubId,actor,eventId,input,id));
}

export async function expireEntryHolds(tx, categoryId) {
  const expired=await tx.tournamentEntry.findMany({where:{categoryId,status:{in:['HELD','OFFERED']},holdExpiresAt:{lte:new Date()}}});
  for(const e of expired){await refundEntryPoints(tx,e,'Entry hold expired');await tx.tournamentEntryPlayer.deleteMany({where:{entryId:e.id}});await tx.tournamentEntry.update({where:{id:e.id},data:{status:'EXPIRED',paymentStatus:e.cashPaidFils>0?'REFUND_DUE':e.pointsPaid>0?'REFUNDED':e.paymentStatus}});}
}
function confirmedState(entry) {
  return ['ACCEPTED','NOT_REQUIRED'].includes(entry.partnerStatus)&&entry.approvalStatus==='APPROVED'&&['CONFIRMED','WAIVED','NOT_REQUIRED'].includes(entry.paymentStatus)?'CONFIRMED':'HELD';
}
async function refreshEntry(tx, entry) {
  const status=confirmedState(entry);
  const row=await tx.tournamentEntry.update({where:{id:entry.id},data:{status,holdExpiresAt:status==='CONFIRMED'?null:entry.holdExpiresAt},include:{payments:true}});
  if(status==='CONFIRMED'&&entry.status!=='CONFIRMED') {
    const category=await tx.tournamentCategory.findUnique({where:{id:entry.categoryId},include:{event:true}});
    await notifyUsers(tx,category.event.clubId,[entry.captainId,entry.partnerId],'Tournament entry confirmed',`${entry.teamName} is confirmed for ${category.event.title} — ${category.name}.`,{eventId:category.eventId,entryId:entry.id});
  }
  return row;
}

export async function createEntry(clubId, actor, input, key, staff=false) {
  const data=entrySchema.parse(input);const captainId=staff?data.captainId:actor.id;
  check(captainId,'CAPTAIN_REQUIRED','Select the team captain',400);
  check(!staff||!data.partnerConsentRecorded||data.notes.trim().length>=3,'CONSENT_REASON_REQUIRED','Record how both players accepted the entry',400);
  const hashData={...data};
  // Keep pre-upgrade regular-entry retry keys valid (including demo bootstrap).
  if(data.entryType==='REGULAR'&&!data.waiverReason){delete hashData.entryType;delete hashData.waiverReason;}
  const hash=requestHash({...hashData,captainId,staff});
  return growthTx(clubId,async tx=>{
    const prior=await tx.tournamentEntry.findUnique({where:{captainId_requestKey:{captainId,requestKey:key}}});
    if(prior){check(prior.requestHash===hash,'IDEMPOTENCY_CONFLICT','This key was already used with different entry details');return prior;}
    const category=await categoryFor(tx,clubId,data.categoryId), event=category.event;
    check(event.status==='PUBLISHED'&&category.status==='REGISTRATION','REGISTRATION_CLOSED','Registration is not open');
    const now=new Date();
    check(staff||now>=event.registrationOpensAt&&now<event.registrationClosesAt,'REGISTRATION_CLOSED','Registration is outside its published window');
    await expireEntryHolds(tx,category.id);
    check(staff||data.entryType==='REGULAR','STAFF_PASS_REQUIRED','Only staff can issue honorary/free passes',403);
    check(data.entryType==='REGULAR'||data.waiverReason.trim().length>=3,'WAIVER_REASON_REQUIRED','Record a reason for honorary/free-pass entry',400);
    const doubles=category.playType==='DOUBLES';
    check(!doubles||data.partnerEmail,'PARTNER_REQUIRED','Choose a partner for doubles',400);
    check(doubles||!data.partnerEmail,'SINGLES_PARTNER_NOT_ALLOWED','Singles entries have one player',400);
    const users=await tx.user.findMany({where:{clubId,role:{in:['MEMBER','GUEST']},OR:[{id:captainId},...(doubles?[{email:{equals:data.partnerEmail,mode:'insensitive'}}]:[])]},select:{id:true,email:true,fullName:true}});
    const captain=users.find(u=>u.id===captainId),partner=doubles?users.find(u=>u.email.toLowerCase()===data.partnerEmail):null;
    check(captain&&(!doubles||partner&&captain.id!==partner.id),'PARTNER_UNAVAILABLE','Select registered customers in this club, with different players for doubles',400);
    const roster=await rosterLevels(tx,clubId,[captain,...(partner?[partner]:[])]);
    checkCategoryLevels(category,roster);
    const playerIds=roster.map(p=>p.id);
    check(!(await tx.tournamentEntryPlayer.count({where:{categoryId:category.id,userId:{in:playerIds}}})),'PLAYER_ALREADY_ENTERED','A player already has an active entry or waitlist place in this category');
    const active=await tx.tournamentEntry.count({where:{categoryId:category.id,status:{in:['HELD','OFFERED','CONFIRMED']}}});
    const waiting=active>=category.capacity;
    check(!waiting||category.waitlistEnabled,'ENTRY_FULL','This category is full');
    const accepted=staff&&data.partnerConsentRecorded===true;
    const waived=data.entryType!=='REGULAR',fee=category.entryFeeFils,points=category.entryPoints;
    const shares=playerIds.map((userId,i)=>({userId,amountFils:Math.floor(fee/playerIds.length)+(i<fee%playerIds.length?1:0),pointsCost:Math.floor(points/playerIds.length)+(i<points%playerIds.length?1:0)}));
    const entry=await tx.tournamentEntry.create({data:{categoryId:category.id,captainId,partnerId:partner?.id??null,teamName:data.teamName,roster,entryType:data.entryType,waiverReason:data.waiverReason,
      partnerStatus:!doubles?'NOT_REQUIRED':accepted?'ACCEPTED':'INVITED',partnerAcceptedAt:accepted?now:null,approvalStatus:category.approvalRequired?'PENDING':'APPROVED',paymentStatus:waived?'WAIVED':fee===0&&points===0?'NOT_REQUIRED':'PENDING',
      status:waiting?'WAITLIST':'HELD',amountFils:fee,pointsCost:points,holdExpiresAt:waiting?null:new Date(now.getTime()+category.holdMinutes*60000),termsAcceptedAt:now,
      requestKey:key,requestHash:hash,notes:data.notes,payments:{create:shares},players:{create:playerIds.map(userId=>({userId,categoryId:category.id}))}},include:{payments:true}});
    await audit(tx,actor,clubId,'REGISTER','TournamentEntry',entry.id,{staff,partnerConsentRecorded:accepted,waitlisted:waiting,entryType:data.entryType,waiverReason:data.waiverReason,paymentSplit:'EACH_PLAYER',shares});
    if(partner)await notifyUsers(tx,clubId,[partner.id],'Tournament partner invitation',`${captain.fullName} invited you to ${data.teamName} in ${event.title}. Sign in to accept or decline.`,{eventId:event.id,entryId:entry.id});
    return waiting?entry:refreshEntry(tx,entry);
  });
}

async function withdraw(tx,entry,reason) {
  await refundEntryPoints(tx,entry,reason);
  await tx.tournamentEntryPlayer.deleteMany({where:{entryId:entry.id}});
  return tx.tournamentEntry.update({where:{id:entry.id},data:{status:'WITHDRAWN',holdExpiresAt:null,paymentStatus:entry.cashPaidFils>0?'REFUND_DUE':entry.pointsPaid>0?'REFUNDED':entry.paymentStatus,notes:`${entry.notes}\n${reason}`.trim()}});
}
export async function respondInvitation(clubId,actor,id,accept) {
  return growthTx(clubId,async tx=>{
    const entry=await tx.tournamentEntry.findFirst({where:{id,partnerId:actor.id,category:{event:{clubId}}}});
    check(entry,'ENTRY_NOT_FOUND','Invitation not found',404);
    await expireEntryHolds(tx,entry.categoryId);
    const current=await tx.tournamentEntry.findUnique({where:{id}});
    check(['HELD','OFFERED','WAITLIST'].includes(current.status),'ENTRY_CLOSED','This invitation is no longer active');
    if(current.partnerStatus==='ACCEPTED'&&accept)return current;
    if(!accept){await audit(tx,actor,clubId,'DECLINE','TournamentEntry',id);return withdraw(tx,current,'Partner declined invitation');}
    const updated=await tx.tournamentEntry.update({where:{id},data:{partnerStatus:'ACCEPTED',partnerAcceptedAt:new Date()}});
    await audit(tx,actor,clubId,'ACCEPT','TournamentEntry',id);
    return ['WAITLIST','OFFERED'].includes(current.status)?updated:refreshEntry(tx,updated);
  });
}

export async function entryAction(clubId,actor,id,input,staff=true) {
  const data=entryActionSchema.parse(input);
  return growthTx(clubId,async tx=>{
    const entry=await tx.tournamentEntry.findFirst({where:{id,category:{event:{clubId}}},include:{category:{include:{event:true}}}});
    check(entry&&(staff||[entry.captainId,entry.partnerId].includes(actor.id)),'ENTRY_NOT_FOUND','Entry not found',404);
    const c=entry.category;
    if(!staff) check(['WITHDRAW','PAY_POINTS'].includes(data.action)&&new Date()<c.event.registrationClosesAt&&!c.drawPublishedAt,'WITHDRAWAL_REQUIRES_CLUB','Contact the club to withdraw after the registration cutoff',403);
    if(data.action==='REFUND_RECORDED'){
      check(entry.paymentStatus==='REFUND_DUE','REFUND_NOT_DUE','This entry has no outstanding refund');check(data.reference,'REFERENCE_REQUIRED','Record an actual external refund reference',400);
      const row=await tx.tournamentEntry.update({where:{id},data:{paymentStatus:'REFUNDED',paymentReference:data.reference}});await audit(tx,actor,clubId,data.action,'TournamentEntry',id,data);return row;
    }
    if(data.action==='CHECK_IN'){check(entry.status==='CONFIRMED','ENTRY_NOT_CONFIRMED','Only confirmed players can check in');const row=await tx.tournamentEntry.update({where:{id},data:{checkedInAt:new Date()}});await audit(tx,actor,clubId,data.action,'TournamentEntry',id,data);return row;}
    check(c.status==='REGISTRATION','DRAW_LOCKED','The draw has locked the roster. Resolve withdrawals as a match walkover or contact the organizer.');
    await expireEntryHolds(tx,c.id);
    const current=await tx.tournamentEntry.findUnique({where:{id}});
    check(['CONFIRMED','HELD','OFFERED','WAITLIST'].includes(current.status),'ENTRY_CLOSED','This entry is no longer active');
    if(['REJECT','WITHDRAW'].includes(data.action)){await audit(tx,actor,clubId,data.action,'TournamentEntry',id,data);return withdraw(tx,current,data.reason);}
    if(data.action==='PROMOTE'){
      check(current.status==='WAITLIST','NOT_WAITLISTED','Only waitlisted teams can be promoted');
      const count=await tx.tournamentEntry.count({where:{categoryId:c.id,status:{in:['CONFIRMED','HELD','OFFERED']}}});check(count<c.capacity,'ENTRY_FULL','No place is available');
      const row=await tx.tournamentEntry.update({where:{id},data:{status:'OFFERED',holdExpiresAt:new Date(Date.now()+c.holdMinutes*60000)}});
      await notifyUsers(tx,clubId,[entry.captainId,entry.partnerId],'Tournament place available',`A place is available for ${entry.teamName}. Accept your partner invitation and settle any fee before the displayed deadline.`,{entryId:id});
      await audit(tx,actor,clubId,data.action,'TournamentEntry',id,data);return row;
    }
    check(!['WAITLIST','OFFERED'].includes(current.status),'WAITLIST_ACCEPTANCE_REQUIRED','The captain must accept a promoted place before approvals or payments');
    const update={};
    if(data.action==='APPROVE'){update.approvalStatus='APPROVED';update.holdExpiresAt=new Date(Date.now()+c.holdMinutes*60000);}
    if(['CASH_RECEIVED','WAIVE','PAY_POINTS'].includes(data.action)){
      check(['ACCEPTED','NOT_REQUIRED'].includes(current.partnerStatus)&&current.approvalStatus==='APPROVED','ENTRY_NOT_READY','Player acceptance and eligibility approval are required before recording payment');
      if(data.action==='WAIVE'){
        check(current.paymentStatus==='PENDING'&&current.cashPaidFils===0&&current.pointsPaid===0,'PAYMENT_ALREADY_RECORDED','Waive fees before collecting payments; withdraw/refund a paid entry instead');
        update.paymentStatus='WAIVED';update.paymentMethod='WAIVED';update.entryType='FREE_PASS';update.waiverReason=data.reason;
      }else{
        check(!['WAIVED','NOT_REQUIRED'].includes(current.paymentStatus),'PAYMENT_NOT_DUE','This entry has no payment due');
        const shares=await tx.tournamentEntryPayment.findMany({where:{entryId:id}});
        const payerUserId=staff?(data.payerUserId??(shares.length===1?shares[0].userId:null)):actor.id;
        const share=shares.find(p=>p.userId===payerUserId);
        check(share,'PAYER_REQUIRED','Select the player whose share is being paid',400);
        if(data.action==='PAY_POINTS'){
          check(!staff||data.pointsConsentRecorded===true,'POINTS_CONSENT_REQUIRED','Record this player’s authorization before deducting their points',400);
          check(share.pointsCost>0,'POINTS_NOT_DUE','This player has no points fee',400);
          if(share.pointsPaid===share.pointsCost)return refreshEntry(tx,current);
          await spendEntryPoints(tx,clubId,current,share,actor);
          await tx.tournamentEntryPayment.update({where:{id:share.id},data:{pointsPaid:share.pointsCost}});
        }else{
          check(share.amountFils>0&&share.cashPaidFils===0,'PAYMENT_ALREADY_RECORDED','This player’s cash share is zero or already recorded');
          await tx.tournamentEntryPayment.update({where:{id:share.id},data:{cashPaidFils:share.amountFils,paymentReference:data.reference??''}});
        }
        const paid=await tx.tournamentEntryPayment.findMany({where:{entryId:id}});
        update.cashPaidFils=paid.reduce((n,p)=>n+p.cashPaidFils,0);update.pointsPaid=paid.reduce((n,p)=>n+p.pointsPaid,0);
        update.paymentStatus=update.cashPaidFils===current.amountFils&&update.pointsPaid===current.pointsCost?'CONFIRMED':'PENDING';
        update.paymentMethod=current.pointsCost>0?(current.amountFils>0?'BHD_POINTS':'POINTS'):'CASH';update.paymentReference=data.reference??current.paymentReference;
      }
    }
    if(data.action==='SEED'){check(data.seed,'SEED_REQUIRED','Provide a seed number',400);check(!(await tx.tournamentEntry.count({where:{categoryId:c.id,seed:data.seed,id:{not:id},status:{in:['CONFIRMED','HELD']}}})),'DUPLICATE_SEED','Seed number is already assigned');update.seed=data.seed;}
    const row=await tx.tournamentEntry.update({where:{id},data:update});await audit(tx,actor,clubId,data.action,'TournamentEntry',id,data);return refreshEntry(tx,row);
  });
}

async function persistMatches(tx,categoryId,plan) {
  const ids=new Map(plan.map(m=>[m.key,randomUUID()]));
  for(const m of plan){const{key,nextKey,...data}=m;await tx.tournamentMatch.create({data:{...data,id:ids.get(key),categoryId,nextMatchId:ids.get(nextKey)??null}});}
  // Explicit first-round byes only; later empty slots are unresolved feeders.
  for(const m of plan.filter(m=>m.stage==='KNOCKOUT'&&m.round===1&&Boolean(m.teamAId)!==Boolean(m.teamBId))){
    const winnerId=m.teamAId||m.teamBId;
    await tx.tournamentMatch.update({where:{id:ids.get(m.key)},data:{status:'COMPLETED',outcome:'BYE',winnerId}});
    if(m.nextKey)await tx.tournamentMatch.update({where:{id:ids.get(m.nextKey)},data:{[m.nextSlot==='A'?'teamAId':'teamBId']:winnerId}});
  }
}

export async function makeDraw(clubId,actor,id,{version,preview=false,random=true,mode="RANDOM",slots,groups}) {
  return growthTx(clubId,async tx=>{
    const c=await categoryFor(tx,clubId,id);expectVersion(c,version);
    check(c.event.status==='PUBLISHED','EVENT_NOT_PUBLISHED','Publish this event first');
    check(c.status==='REGISTRATION'&&!c.matches.length,'DRAW_EXISTS','A draw already exists or this category is closed');
    await expireEntryHolds(tx,id);
    check(!(await tx.tournamentEntry.count({where:{categoryId:id,status:{in:['HELD','OFFERED']}}})),'PENDING_ENTRIES','Approve, settle, withdraw or expire provisional entries before making the draw');
    const entries=c.entries.filter(e=>e.status==='CONFIRMED');check(entries.length>=2,'TEAMS_REQUIRED','At least two confirmed teams are required');
    for(const entry of entries){entry.roster=await rosterLevels(tx,clubId,entry.roster);checkCategoryLevels(c,entry.roster);}
    const plan=drawPlan(c,entries,random,{mode,slots,groups});if(preview)return plan;
    for(const entry of entries)await tx.tournamentEntry.update({where:{id:entry.id},data:{roster:entry.roster}});
    await persistMatches(tx,id,plan.matches);
    await tx.tournamentCategory.update({where:{id},data:{status:'DRAW_READY',version:{increment:1}}});
    await audit(tx,actor,clubId,'GENERATE_DRAW','TournamentCategory',id,{random,mode,teams:entries.length,groups:plan.groups,slots:mode==='MANUAL'?slots??null:null,levels:entries.map(e=>({entryId:e.id,teamLevel:teamLevel(e)}))});
    return categoryFor(tx,clubId,id);
  });
}

export const editDrawSchema=z.object({version:z.number().int().positive(),reason:z.string().trim().min(3).max(2000),scope:z.enum(['ALL','KNOCKOUT']).default('ALL'),slots:z.array(z.string().min(1).nullable()).min(2).max(128).optional(),groups:z.record(z.array(z.string().min(1)).max(128)).optional()}).strict();
export async function editDraw(clubId,actor,id,input){
  const data=editDrawSchema.parse(input);
  return growthTx(clubId,async tx=>{
    const c=await categoryFor(tx,clubId,id);expectVersion(c,data.version);
    check(c.event.status==='PUBLISHED'&&c.matches.length&&!c.winnersPublishedAt,'DRAW_NOT_EDITABLE','Only an existing active draw can be edited');
    check(data.scope!=='KNOCKOUT'||c.format==='GROUP_KNOCKOUT'&&c.matches.some(m=>m.stage==='KNOCKOUT'),'INVALID_DRAW_SCOPE','This category has no qualifier knockout stage',400);
    const affected=data.scope==='KNOCKOUT'?c.matches.filter(m=>m.stage==='KNOCKOUT'):c.matches;
    check(!affected.some(m=>m.status==='COMPLETED'&&m.outcome!=='BYE'),'DRAW_RESULTS_EXIST','Approved results in this stage must be officially reopened before changing its pairings');
    check(!affected.some(m=>m.startsAt&&m.startsAt<=new Date()&&m.status!=='COMPLETED'),'DRAW_MATCH_STARTED','A scheduled match has started; clear its schedule before editing the draw');
    const eligible=data.scope==='KNOCKOUT'?new Set(affected.filter(m=>m.round===1).flatMap(m=>[m.teamAId,m.teamBId]).filter(Boolean)):null;
    const entries=c.entries.filter(e=>e.status==='CONFIRMED'&&(!eligible||eligible.has(e.id)));
    const plan=drawPlan(data.scope==='KNOCKOUT'?{...c,format:'KNOCKOUT'}:c,entries,false,{mode:'MANUAL',slots:data.slots,groups:data.groups});
    await tx.tournamentMatch.deleteMany({where:{categoryId:id,...(data.scope==='KNOCKOUT'?{stage:'KNOCKOUT'}:{})}});
    await persistMatches(tx,id,plan.matches);
    await tx.tournamentCategory.update({where:{id},data:{status:c.drawPublishedAt?'DRAW_PUBLISHED':'DRAW_READY',version:{increment:1},placements:[]}});
    await audit(tx,actor,clubId,'EDIT_DRAW','TournamentCategory',id,{reason:data.reason,scope:data.scope,oldMatches:affected.map(m=>({id:m.id,teamAId:m.teamAId,teamBId:m.teamBId,startsAt:m.startsAt?.toISOString()??null,courtId:m.courtId})),slots:data.slots??null,groups:plan.groups,schedulesCleared:true});
    if(c.drawPublishedAt)await notifyUsers(tx,clubId,entries.flatMap(e=>[e.captainId,e.partnerId]),'Tournament draw updated',`The draw for ${c.event.title} — ${c.name} changed. Review your opponents and schedule.`,{eventId:c.eventId,categoryId:id});
    return categoryFor(tx,clubId,id);
  });
}

export async function categoryAction(clubId,actor,id,{action,version,reason,order}) {
  return growthTx(clubId,async tx=>{
    const c=await categoryFor(tx,clubId,id);expectVersion(c,version);
    if(action==='PUBLISH_DRAW'){
      check(c.status==='DRAW_READY'&&c.matches.length,'DRAW_NOT_READY','Generate the draw first');
      await tx.tournamentCategory.update({where:{id},data:{status:'DRAW_PUBLISHED',drawPublishedAt:new Date(),version:{increment:1}}});
      await notifyUsers(tx,clubId,c.entries.filter(e=>e.status==='CONFIRMED').flatMap(e=>[e.captainId,e.partnerId]),'Tournament draw published',`The draw for ${c.event.title} — ${c.name} is ready.`,{eventId:c.eventId,categoryId:id});
    }else if(action==='RESOLVE_TIE'){
      check(reason?.trim().length>=3&&Array.isArray(order),'REASON_REQUIRED','Supply an ordered list of entry IDs and an official reason',400);
      const ids=c.entries.filter(e=>e.status==='CONFIRMED').map(e=>e.id);
      check(order.length===ids.length&&new Set(order).size===ids.length&&order.every(x=>ids.includes(x)),'INVALID_ORDER','Include every confirmed entry exactly once',400);
      check(!c.matches.some(m=>m.stage==='KNOCKOUT')||c.format==='ROUND_ROBIN','KNOCKOUT_LOCKED','Qualifiers are already locked into the knockout draw');
      await tx.tournamentCategory.update({where:{id},data:{tieBreakOrder:order,version:{increment:1}}});
      await progressCategory(tx,id);
    }else if(action==='PUBLISH_WINNERS'){
      check(c.status==='COMPLETED'&&Array.isArray(c.placements)&&c.placements.length,'RESULTS_INCOMPLETE','Complete all matches and resolve standings first');
      check(!c.winnersPublishedAt,'ALREADY_PUBLISHED','Winners have already been published');
      await tournamentAwards(tx,clubId,c);
      await publishPrizes(tx,clubId,c,actor);
      await tx.tournamentCategory.update({where:{id},data:{winnersPublishedAt:new Date(),version:{increment:1}}});
      const winner=c.placements[0];
      await notifyUsers(tx,clubId,c.entries.filter(e=>e.status==='CONFIRMED').flatMap(e=>[e.captainId,e.partnerId]),'Tournament winners announced',`${winner.teamName} won ${c.event.title} — ${c.name}.`,{eventId:c.eventId,categoryId:id});
    }else if(action==='RESET_DRAFT_DRAW'){
      check(c.status==='DRAW_READY'&&!c.drawPublishedAt,'DRAW_LOCKED','Only an unpublished draw may be reset');
      await tx.tournamentMatch.deleteMany({where:{categoryId:id}});
      await tx.tournamentCategory.update({where:{id},data:{status:'REGISTRATION',version:{increment:1}}});
    }else check(false,'INVALID_ACTION','Unknown category action',400);
    await audit(tx,actor,clubId,action,'TournamentCategory',id,{reason:reason??null,order:order??null});return categoryFor(tx,clubId,id);
  });
}

export function categoryStandings(c) {
  const groups=[...new Set(c.matches.filter(m=>m.stage==='GROUP').map(m=>m.group))].sort();
  return groups.map(group=>{const matches=c.matches.filter(m=>m.stage==='GROUP'&&m.group===group);const ids=new Set(matches.flatMap(m=>[m.teamAId,m.teamBId]));return{group,rows:standings(c.entries.filter(e=>ids.has(e.id)),matches,c.tieBreakOrder)};});
}
async function progressCategory(tx,id) {
  const c=await tx.tournamentCategory.findUnique({where:{id},include:fullCategory});
  const groupMatches=c.matches.filter(m=>m.stage==='GROUP'),ko=c.matches.filter(m=>m.stage==='KNOCKOUT');
  const groupDone=groupMatches.length>0&&groupMatches.every(m=>m.status==='COMPLETED');
  if(c.format==='GROUP_KNOCKOUT'&&groupDone&&!ko.length){
    const tables=categoryStandings(c);
    if(tables.some(t=>t.rows.slice(0,c.qualifiersPerGroup+1).some(r=>r.unresolvedTie)))return;
    // Cross-group first versus second, then subsequent qualifying positions.
    const qualifiers=[];
    for(let rank=0;rank<c.qualifiersPerGroup;rank++)for(const table of tables){const row=table.rows[rank];if(row)qualifiers.push({id:row.entryId,group:table.group});}
    check(qualifiers.length>=2,'QUALIFIERS_REQUIRED','At least two qualifiers are required');
    await persistMatches(tx,id,qualifierKnockoutPlan(qualifiers));
    return;
  }
  let placements=[];
  if(c.format==='ROUND_ROBIN'&&groupDone){const rows=categoryStandings(c)[0].rows;if(rows.some(r=>r.unresolvedTie))return;placements=rows.map((r,i)=>({position:i+1,entryId:r.entryId,teamName:r.teamName}));}
  else if(ko.length){const final=ko.find(m=>!m.nextMatchId);if(final?.status==='COMPLETED'){
    const loser=final.winnerId===final.teamAId?final.teamBId:final.teamAId;
    placements=[final.winnerId,loser].filter(Boolean).map((entryId,i)=>({position:i+1,entryId,teamName:c.entries.find(e=>e.id===entryId)?.teamName??''}));
  }}
  if(placements.length)await tx.tournamentCategory.update({where:{id},data:{status:'COMPLETED',placements,version:{increment:1}}});
}

export const scheduleSchema=z.object({courtId:z.string().min(1).nullable(),startsAt:instant.nullable(),durationMinutes:z.number().int().min(15).max(240).default(90),version:z.number().int().positive()}).strict();
export async function scheduleMatch(clubId,actor,id,input) {
  const data=scheduleSchema.parse(input);
  return growthTx(clubId,async tx=>{
    const m=await tx.tournamentMatch.findFirst({where:{id,category:{event:{clubId}}},include:{category:{include:{event:true}}}});
    check(m,'MATCH_NOT_FOUND','Match not found',404);expectVersion(m,data.version);
    check(!['COMPLETED','CANCELLED'].includes(m.status),'MATCH_LOCKED','Completed or cancelled matches cannot be rescheduled');
    check(m.category.drawPublishedAt,'DRAW_NOT_PUBLISHED','Publish the draw before scheduling');
    const start=data.startsAt?new Date(data.startsAt):null,end=start?new Date(start.getTime()+data.durationMinutes*60000):null;
    check(Boolean(start)===Boolean(data.courtId),'SCHEDULE_REQUIRED','Supply both court and start, or clear both',400);
    if(start){const court=await tx.court.findFirst({where:{id:data.courtId,clubId,isActive:true}});check(court,'COURT_NOT_FOUND','Active court not found in this club',404);check(start>=m.category.event.startsAt&&end<=m.category.event.endsAt,'OUTSIDE_EVENT','Match must fit within the event dates',400);}
    const row=await tx.tournamentMatch.update({where:{id},data:{courtId:data.courtId,startsAt:start,endsAt:end,status:start?'SCHEDULED':'PENDING',version:{increment:1}}});
    await audit(tx,actor,clubId,'SCHEDULE','TournamentMatch',id,{courtId:data.courtId,startsAt:data.startsAt});
    const entries=await tx.tournamentEntry.findMany({where:{id:{in:[m.teamAId,m.teamBId].filter(Boolean)}}});
    await notifyUsers(tx,clubId,entries.flatMap(e=>[e.captainId,e.partnerId]),'Tournament match schedule updated',start?`Your match is scheduled for ${start.toISOString()} (${m.category.event.timezone}).`:'Your match schedule has been cleared. Watch for an update.',{eventId:m.category.eventId,matchId:id});return row;
  });
}

export const resultSchema=z.object({version:z.number().int().positive(),outcome:z.enum(['PLAYED','WALKOVER','RETIRED']),score:z.array(z.tuple([z.number().int(),z.number().int()])).max(3).default([]),winnerId:z.string().optional(),reason:text(2000).min(3)}).strict();
export async function approveResult(clubId,actor,id,input) {
  const data=resultSchema.parse(input);
  return growthTx(clubId,async tx=>{
    const m=await tx.tournamentMatch.findFirst({where:{id,category:{event:{clubId}}},include:{category:true}});
    check(m,'MATCH_NOT_FOUND','Match not found',404);expectVersion(m,data.version);
    const c=m.category;
    check(c.drawPublishedAt&&!['CANCELLED'].includes(c.status),'DRAW_NOT_PUBLISHED','Publish the draw first');
    check(m.teamAId&&m.teamBId,'OPPONENT_PENDING','Both opponents must be known');
    check(m.outcome!=='BYE','BYE_LOCKED','A bye cannot be scored');
    check(m.status!=='COMPLETED','RESULT_LOCKED','Approved results are locked; use the controlled reopen action before correcting');
    let winnerId=data.winnerId;
    if(data.outcome==='PLAYED'){const result=validateScore(data.score,c.scoreRules);winnerId=result.winnerSlot==='A'?m.teamAId:m.teamBId;}
    else check([m.teamAId,m.teamBId].includes(winnerId),'WINNER_REQUIRED','Select the winning team',400);
    const row=await tx.tournamentMatch.update({where:{id},data:{status:'COMPLETED',outcome:data.outcome,score:data.outcome==='PLAYED'?data.score:[],winnerId,resultReason:data.reason,approvedById:actor.id,approvedAt:new Date(),version:{increment:1}}});
    if(m.nextMatchId){const next=await tx.tournamentMatch.findUnique({where:{id:m.nextMatchId}});check(next.status!=='COMPLETED','DEPENDENT_MATCH_STARTED','A dependent match is already completed');await tx.tournamentMatch.update({where:{id:m.nextMatchId},data:{[m.nextSlot==='A'?'teamAId':'teamBId']:winnerId,version:{increment:1}}});}
    if(c.status==='DRAW_PUBLISHED')await tx.tournamentCategory.update({where:{id:c.id},data:{status:'IN_PROGRESS',version:{increment:1}}});
    await progressCategory(tx,c.id);await audit(tx,actor,clubId,'APPROVE_RESULT','TournamentMatch',id,{...data,winnerId});return row;
  });
}

export async function reopenResult(clubId,actor,id,{version,reason}) {
  check(reason?.trim().length>=3,'REASON_REQUIRED','A correction reason is required',400);
  return growthTx(clubId,async tx=>{
    const m=await tx.tournamentMatch.findFirst({where:{id,category:{event:{clubId}}},include:{category:true}});
    check(m,'MATCH_NOT_FOUND','Match not found',404);expectVersion(m,version);check(m.status==='COMPLETED'&&m.outcome!=='BYE','RESULT_NOT_REOPENABLE','Only an approved played result can be reopened');
    const c=await categoryFor(tx,clubId,m.categoryId);
    check(!(m.stage==='GROUP'&&c.matches.some(x=>x.stage==='KNOCKOUT')),'QUALIFIERS_LOCKED','Group results cannot be reopened after knockout qualification');
    if(m.nextMatchId){const next=await tx.tournamentMatch.findUnique({where:{id:m.nextMatchId}});check(next.status!=='COMPLETED'&&(!next.startsAt||next.startsAt>new Date()),'DEPENDENT_MATCH_STARTED','A dependent match has started or completed; organizer review is required');await tx.tournamentMatch.update({where:{id:next.id},data:{[m.nextSlot==='A'?'teamAId':'teamBId']:null,version:{increment:1}}});}
    await reverseTournamentAwards(tx,clubId,c.id);
    await revokePrizes(tx,clubId,c.id,actor);
    await tx.tournamentCategory.update({where:{id:c.id},data:{status:'IN_PROGRESS',placements:[],winnersPublishedAt:null,version:{increment:1}}});
    const row=await tx.tournamentMatch.update({where:{id},data:{status:m.startsAt?'SCHEDULED':'PENDING',score:[],winnerId:null,outcome:null,approvedById:null,approvedAt:null,version:{increment:1}}});
    await audit(tx,actor,clubId,'REOPEN_RESULT','TournamentMatch',id,{reason,previousScore:m.score,previousWinnerId:m.winnerId});return row;
  });
}

export async function getEvent(clubId,id,staff=false) {
  const event=await prisma.tournamentEvent.findFirst({where:{id,clubId},include:{categories:{include:fullCategory,orderBy:{createdAt:'asc'}}}});
  check(event&&(staff||visibleEvent(event)),'EVENT_NOT_FOUND','Tournament not found',404);
  if(staff)return{...event,categories:event.categories.map(c=>({...c,standings:categoryStandings(c)}))};
  return {...event,categories:event.categories.map(c=>{
    const {entries,matches,prizeAwards,event:unused,...category}=c;
    const confirmed=entries.filter(e=>e.status==='CONFIRMED').length,held=entries.filter(e=>['HELD','OFFERED'].includes(e.status)&&e.holdExpiresAt>new Date()).length;
    return{...category,tieBreakOrder:undefined,confirmedTeams:confirmed,remainingPlaces:Math.max(0,c.capacity-confirmed-held),entries:c.drawPublishedAt?entries.filter(e=>e.status==='CONFIRMED').map(publicEntry):[],matches:c.drawPublishedAt?matches.map(publicMatch):[],standings:c.drawPublishedAt?categoryStandings(c):[],placements:c.winnersPublishedAt?c.placements:[]};
  })};
}

export async function respondWaitlistOffer(clubId,actor,id,accept) {
  return growthTx(clubId,async tx=>{
    const entry=await tx.tournamentEntry.findFirst({where:{id,captainId:actor.id,category:{event:{clubId}}},include:{category:true}});
    check(entry,'ENTRY_NOT_FOUND','Offer not found',404);
    check(entry.status==='OFFERED'&&entry.holdExpiresAt>new Date()&&entry.category.status==='REGISTRATION','OFFER_EXPIRED','This offer is no longer available');
    await audit(tx,actor,clubId,accept?'ACCEPT_OFFER':'DECLINE_OFFER','TournamentEntry',id);
    if(!accept)return withdraw(tx,entry,'Captain declined waitlist promotion');
    const row=await tx.tournamentEntry.update({where:{id},data:{status:'HELD'}});return refreshEntry(tx,row);
  });
}
