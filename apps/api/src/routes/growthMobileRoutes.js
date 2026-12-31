import { z } from "zod";
import { createRouter } from "../createRouter.js";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../db.js";
import { clubFor, check, requireGrowth, idempotencyKey, pageArgs, pageResult } from "../services/growth/common.js";
import * as t from "../services/growth/tournamentService.js";
import * as l from "../services/growth/loyaltyService.js";
import * as levels from "../services/growth/playerLevels.js";
import * as f from "../services/growth/feedbackService.js";

const router=createRouter();router.use(requireGrowth);
const ownEntry=e=>{const keys=['id','categoryId','captainId','partnerId','teamName','roster','partnerStatus','approvalStatus','paymentStatus','status','amountFils','pointsCost','pointsPaid','pointsRefunded','cashPaidFils','paymentSplit','payments','entryType','paymentMethod','paymentReference','holdExpiresAt','seed','checkedInAt','termsAcceptedAt','partnerAcceptedAt','createdAt','updatedAt','category'];const safe=Object.fromEntries(keys.filter(k=>e[k]!==undefined).map(k=>[k,e[k]]));if(['HELD','OFFERED'].includes(safe.status)&&safe.holdExpiresAt&&new Date(safe.holdExpiresAt)<=new Date())safe.status='EXPIRED';return safe;};
router.get('/me/padel-level',requireAuth,async(req,res)=>res.json({data:await levels.ownLevel(await clubFor(req),req.user.id)}));
router.get('/capabilities',(_req,res)=>res.json({data:{contractVersion:1,tournaments:true,playerLevels:true,letterLevels:true,singles:true,splitEntryPayments:true,tournamentPointsPayment:true,structuredPrizes:true,courtTimeBooking:true,courtVoucherBooking:true,manualDraw:true,loyalty:true,tournamentPayments:['STAFF_CASH','STAFF_WAIVER','FREE','LOYALTY_POINTS','BHD_AND_POINTS'],tapSettlement:false,rewardFulfillment:'CLUB_DESK',loyaltyCheckoutDiscount:false,push:false,feedback:true}}));
router.post('/feedback',requireAuth,async(req,res)=>res.status(201).json({data:f.publicFeedback(await f.submitFeedback(await clubFor(req),req.user,req.body))}));
router.get('/me/feedback',requireAuth,async(req,res)=>res.json(await f.myFeedback(await clubFor(req),req.user,req.query)));
router.get('/tournaments',async(req,res)=>{
  const where={clubId:await clubFor(req),status:{in:['PUBLISHED','ARCHIVED']}};
  const rows=await prisma.tournamentEvent.findMany({where,orderBy:[{startsAt:'desc'},{id:'desc'}],...pageArgs(req.query),include:{categories:{select:{id:true,name:true,format:true,playType:true,entryMode:true,entryPoints:true,allowedLevelCodes:true,prizeDefinitions:true,status:true,capacity:true,entryFeeFils:true,minLevel:true,maxLevel:true,winnersPublishedAt:true}}}});res.json(pageResult(rows,req.query));
});
router.get('/tournaments/:id',async(req,res)=>res.json({data:await t.getEvent(await clubFor(req),req.params.id)}));
for(const route of ['draw','standings','matches','winners'])router.get(`/tournaments/:id/${route}`,async(req,res)=>{
  const e=await t.getEvent(await clubFor(req),req.params.id);
  res.json({data:e.categories.filter(c=>!req.query.categoryId||req.query.categoryId===c.id).map(c=>({categoryId:c.id,name:c.name,...(route==='draw'?{entries:c.entries,matches:c.matches}:route==='standings'?{standings:c.standings}:route==='matches'?{matches:c.matches}:{placements:c.placements,publishedAt:c.winnersPublishedAt})}))});
});
router.post('/tournaments/:id/entries',requireAuth,async(req,res)=>{
  const clubId=await clubFor(req);const category=await t.categoryFor(prisma,clubId,String(req.body.categoryId));check(category.eventId===req.params.id,'CATEGORY_NOT_FOUND','Category not found',404);
  res.status(201).json({data:ownEntry(await t.createEntry(clubId,req.user,req.body,idempotencyKey(req)))});
});
router.get('/me/tournament-entries',requireAuth,async(req,res)=>{
  const rows=await prisma.tournamentEntry.findMany({where:{category:{event:{clubId:await clubFor(req)}},OR:[{captainId:req.user.id},{partnerId:req.user.id}]},include:{payments:true,category:{select:{id:true,name:true,eventId:true,format:true,playType:true,entryMode:true,entryPoints:true,event:{select:{id:true,title:true,timezone:true,startsAt:true,registrationClosesAt:true}}}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)});res.json(pageResult(rows.map(ownEntry),req.query));
});
router.post('/tournament-entries/:id/pay-points',requireAuth,async(req,res)=>{z.object({acceptedPointsPayment:z.literal(true)}).strict().parse(req.body);res.json({data:ownEntry(await t.entryAction(await clubFor(req),req.user,req.params.id,{action:'PAY_POINTS',reason:'Customer authorized their entry points payment'},false))});});
router.get('/me/tournament-prizes',requireAuth,async(req,res)=>{const clubId=await clubFor(req);const rows=await prisma.tournamentPrizeAward.findMany({where:{category:{event:{clubId}},entry:{OR:[{captainId:req.user.id},{partnerId:req.user.id}]}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query),select:{id:true,categoryId:true,entryId:true,snapshot:true,status:true,fulfilledAt:true,createdAt:true}});res.json(pageResult(rows,req.query));});
router.post('/tournament-invitations/:id/respond',requireAuth,async(req,res)=>{const{accept}=z.object({accept:z.boolean()}).strict().parse(req.body);res.json({data:ownEntry(await t.respondInvitation(await clubFor(req),req.user,req.params.id,accept))});});
router.post('/waitlist-offers/:id/respond',requireAuth,async(req,res)=>{const{accept}=z.object({accept:z.boolean()}).strict().parse(req.body);res.json({data:ownEntry(await t.respondWaitlistOffer(await clubFor(req),req.user,req.params.id,accept))});});
router.post('/tournament-entries/:id/withdraw',requireAuth,async(req,res)=>{const{reason}=z.object({reason:z.string().min(3).max(2000)}).strict().parse(req.body);res.json({data:ownEntry(await t.entryAction(await clubFor(req),req.user,req.params.id,{action:'WITHDRAW',reason},false))});});
router.post('/loyalty/enroll',requireAuth,async(req,res)=>res.status(201).json({data:await l.enroll(await clubFor(req),req.user,z.object({acceptedTerms:z.literal(true),birthday:z.string().optional(),referralCode:z.string().optional()}).strict().parse(req.body))}));
router.get('/loyalty/tiers',async(req,res)=>{const p=await l.getProgram(await clubFor(req));res.json({data:{enabled:p.enabled,tiers:p.enabled?p.rules.tiers:[],terms:p.terms,version:p.version}});});
router.get('/loyalty/me',requireAuth,async(req,res)=>res.json({data:await l.summary(await clubFor(req),req.user.id)}));
router.get('/loyalty/me/card',requireAuth,async(req,res)=>{const data=await l.summary(await clubFor(req),req.user.id);res.json({data:{...data.account,memberName:req.user.fullName,tier:data.tier,availablePoints:data.availablePoints,qrPayload:`padel-loyalty:${data.account.cardNumber}`}});});
router.post('/loyalty/me/card/report-lost',requireAuth,async(req,res)=>res.json({data:await l.cardAction(await clubFor(req),req.user,req.user.id,{action:'SUSPEND_CARD',reason:'Reported lost by customer'})}));
router.get('/loyalty/me/transactions',requireAuth,async(req,res)=>res.json(await l.ledger(await clubFor(req),req.user.id,req.query)));
router.get('/loyalty/me/referrals',requireAuth,async(req,res)=>{
  const account=await l.accountFor(prisma,await clubFor(req),req.user.id);
  const invited=await prisma.loyaltyAccount.count({where:{clubId:account.clubId,referredById:account.id}});
  const earned=await prisma.loyaltyLedger.findMany({where:{accountId:account.id,sourceKey:{startsWith:'referral:'}},select:{points:true,createdAt:true}});
  res.json({data:{code:account.referralCode,invited,awardedReferrals:earned.length,awards:earned}});
});
router.get('/loyalty/rewards',async(req,res)=>{
  const clubId=await clubFor(req),p=await l.getProgram(clubId),now=new Date();
  const rows=p.enabled?await prisma.loyaltyReward.findMany({where:{clubId,isActive:true,AND:[{OR:[{startsAt:null},{startsAt:{lte:now}}]},{OR:[{endsAt:null},{endsAt:{gt:now}}]}]},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)}):[];
  res.json({...pageResult(rows,req.query),enabled:p.enabled});
});
router.get('/loyalty/rewards/:id',async(req,res)=>{
  const clubId=await clubFor(req),p=await l.getProgram(clubId),now=new Date(),row=await prisma.loyaltyReward.findFirst({where:{id:req.params.id,clubId,isActive:true}});
  check(p.enabled&&row&&(!row.startsAt||row.startsAt<=now)&&(!row.endsAt||row.endsAt>now),'REWARD_NOT_FOUND','Reward not found',404);res.json({data:row});
});
router.post('/loyalty/rewards/:id/book-court',requireAuth,async(req,res)=>res.status(201).json({data:await l.bookCourtReward(await clubFor(req),req.user,req.params.id,req.body,idempotencyKey(req))}));
router.post('/loyalty/rewards/:id/redeem',requireAuth,async(req,res)=>res.status(201).json({data:await l.redeem(await clubFor(req),req.user,req.params.id,idempotencyKey(req),req.body)}));
router.post('/loyalty/me/redemptions/:id/book-court',requireAuth,async(req,res)=>res.status(201).json({data:await l.bookCourtVoucher(await clubFor(req),req.user,req.params.id,req.body,idempotencyKey(req))}));
router.get('/loyalty/me/redemptions',requireAuth,async(req,res)=>{
  const account=await l.accountFor(prisma,await clubFor(req),req.user.id);
  const rows=await prisma.loyaltyRedemption.findMany({where:{accountId:account.id},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)});
  res.json(pageResult(rows.map(r=>({...r,status:r.status==='ISSUED'&&r.expiresAt<new Date()?'EXPIRED':r.status})),req.query));
});
export default router;
