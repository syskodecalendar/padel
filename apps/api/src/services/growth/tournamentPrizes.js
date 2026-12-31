import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { audit, check, expectVersion, growthTx } from './common.js';
import { programFor, creditPrizePoints, reversePrizePoints } from './loyaltyService.js';

export const prizeSchema=z.object({
  key:z.string().uuid().optional(),position:z.number().int().min(1).max(128),
  type:z.enum(['RACKET','BALLS','COURT_TIME','CASH','POINTS']),
  title:z.string().trim().min(2).max(140),quantity:z.number().int().min(1).max(100).default(1),
  allocation:z.enum(['PER_ENTRY','PER_PLAYER']).default('PER_ENTRY'),
  valueFils:z.number().int().min(0).max(10000000).default(0),
  points:z.number().int().min(0).max(1000000).default(0),
  minutes:z.number().int().min(0).max(1440).default(0),terms:z.string().trim().max(2000).default('')
}).strict().superRefine((p,ctx)=>{
  for(const [type,field] of [['CASH','valueFils'],['POINTS','points'],['COURT_TIME','minutes']])if(p.type===type&&p[field]<=0)ctx.addIssue({code:'custom',path:[field],message:`Enter a positive ${field} value`});
});
export const normalizedPrizes=items=>items.map(p=>({...p,key:p.key??randomUUID()}));
export function prizeRecipients(prize,entry) {
  const ids=[entry.captainId,entry.partnerId].filter(Boolean);
  const total=prize.points*prize.quantity;
  return ids.map((userId,i)=>({userId,points:prize.type!=='POINTS'?0:prize.allocation==='PER_PLAYER'?total:Math.floor(total/ids.length)+(i<total%ids.length?1:0)}));
}
async function pointsReady(tx,clubId,recipients) {
  const p=await programFor(tx,clubId);if(!p.enabled)return false;
  return (await tx.loyaltyAccount.count({where:{clubId,status:'ACTIVE',userId:{in:recipients.filter(r=>r.points>0).map(r=>r.userId)}}}))===recipients.filter(r=>r.points>0).length;
}
async function issuePoints(tx,clubId,award,actor) {
  check(await pointsReady(tx,clubId,award.snapshot.recipients),'PRIZE_ACCOUNT_UNAVAILABLE','Enable loyalty and enroll every winning recipient before issuing this points prize',400);
  for(const r of award.snapshot.recipients)if(r.points>0)await creditPrizePoints(tx,clubId,r.userId,award.id,r.points,actor);
  return tx.tournamentPrizeAward.update({where:{id:award.id},data:{status:'FULFILLED',fulfilledAt:new Date(),fulfilledById:actor.id}});
}
export async function publishPrizes(tx,clubId,category,actor) {
  for(const prize of category.prizeDefinitions??[]){
    const place=category.placements.find(p=>p.position===prize.position);if(!place)continue;
    const entry=category.entries.find(e=>e.id===place.entryId);if(!entry)continue;
    const recipients=prizeRecipients(prize,entry);
    const award=await tx.tournamentPrizeAward.create({data:{categoryId:category.id,entryId:entry.id,prizeKey:prize.key,publicationVersion:category.version,snapshot:{...prize,teamName:entry.teamName,recipients}}});
    if(prize.type==='POINTS'&&await pointsReady(tx,clubId,recipients))await issuePoints(tx,clubId,award,actor);
    await audit(tx,actor,clubId,'ISSUE_PRIZE','TournamentPrizeAward',award.id,{entryId:entry.id,type:prize.type,position:prize.position});
  }
}
export async function revokePrizes(tx,clubId,categoryId,actor) {
  const awards=await tx.tournamentPrizeAward.findMany({where:{categoryId,status:{in:['PENDING','FULFILLED']}}});
  for(const award of awards){
    if(award.snapshot.type==='POINTS')await reversePrizePoints(tx,clubId,award.id);
    const status=award.status==='FULFILLED'&&award.snapshot.type!=='POINTS'?'RECOVERY_REQUIRED':'REVOKED';
    await tx.tournamentPrizeAward.update({where:{id:award.id},data:{status,reason:'Results corrected or event cancelled'}});
    await audit(tx,actor,clubId,'REVOKE_PRIZE','TournamentPrizeAward',award.id,{status});
  }
}
export const fulfillmentSchema=z.object({action:z.enum(['FULFILL','RECOVER']).default('FULFILL'),categoryVersion:z.number().int().positive(),reason:z.string().trim().min(3).max(2000),reference:z.string().trim().max(1000).default('')}).strict();
export async function fulfillPrize(clubId,actor,id,input) {
  const data=fulfillmentSchema.parse(input);
  return growthTx(clubId,async tx=>{
    const award=await tx.tournamentPrizeAward.findFirst({where:{id,category:{event:{clubId}}},include:{category:{include:{event:true}}}});
    check(award,'PRIZE_NOT_FOUND','Prize not found',404);expectVersion(award.category,data.categoryVersion);
    if(data.action==='RECOVER'){
      check(['RECOVERY_REQUIRED','RECOVERED'].includes(award.status),'PRIZE_NOT_RECOVERABLE','Only handed-over prizes revoked by a correction need recovery');
      check(data.reference,'PRIZE_REFERENCE_REQUIRED','Record the recovery reference',400);
      if(award.status==='RECOVERED')return award;
      const row=await tx.tournamentPrizeAward.update({where:{id},data:{status:'RECOVERED',reference:data.reference,reason:data.reason}});
      await audit(tx,actor,clubId,'RECOVER_PRIZE','TournamentPrizeAward',id,data);return row;
    }
    check(award.category.winnersPublishedAt&&award.category.event.status!=='CANCELLED','RESULTS_NOT_PUBLISHED','Publish current winners before fulfilling prizes');
    if(award.status==='FULFILLED')return award;
    check(award.status==='PENDING','PRIZE_CLOSED','This prize is revoked or requires recovery');
    let saved;
    if(award.snapshot.type==='POINTS')saved=await issuePoints(tx,clubId,award,actor);
    else {
      check(data.reference,'PRIZE_REFERENCE_REQUIRED','Record the handover, booking or payout reference',400);
      if(award.snapshot.type==='COURT_TIME'){
        const ids=[...new Set(data.reference.split(/[\s,]+/).filter(Boolean))];
        const bookings=await tx.booking.findMany({where:{id:{in:ids},clubId,userId:{in:award.snapshot.recipients.map(r=>r.userId)},status:{in:['CONFIRMED','COMPLETED']}}});
        const required=award.snapshot.minutes*award.snapshot.quantity*(award.snapshot.allocation==='PER_PLAYER'?award.snapshot.recipients.length:1);
        check(bookings.length===ids.length&&bookings.reduce((n,b)=>n+b.durationMinutes,0)>=required,'PRIZE_BOOKING_REQUIRED','Provide eligible winner booking references covering the awarded court time',400);
      }
      saved=await tx.tournamentPrizeAward.update({where:{id},data:{status:'FULFILLED',fulfilledAt:new Date(),fulfilledById:actor.id}});
    }
    await tx.tournamentPrizeAward.update({where:{id},data:{reason:data.reason,reference:data.reference}});
    await audit(tx,actor,clubId,'FULFILL_PRIZE','TournamentPrizeAward',id,data);return saved;
  });
}
