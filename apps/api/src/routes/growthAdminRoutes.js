import { z } from "zod";
import QRCode from "qrcode";
import { createRouter } from "../createRouter.js";
import { prisma } from "../db.js";
import { requireGrowth, requireGrowthPage, clubFor, check, idempotencyKey, pageArgs, pageResult } from "../services/growth/common.js";
import * as t from "../services/growth/tournamentService.js";
import * as l from "../services/growth/loyaltyService.js";
import * as prizes from "../services/growth/tournamentPrizes.js";
import * as levels from "../services/growth/playerLevels.js";
import * as f from "../services/growth/feedbackService.js";

const router=createRouter();router.use(requireGrowth);
const demo=createRouter();demo.use(requireGrowthPage('dashboard'));demo.use((req,_res,next)=>{check(req.growthOwner,'OWNER_REQUIRED','Only the owner or Super Admin can populate demo data',403);next();});
demo.get('/status',async(req,res)=>{const {demoSystemStatus}=await import('../../prisma/seed-demo-system.js');res.json({data:await demoSystemStatus(await clubFor(req))});});
demo.post('/populate',async(req,res)=>{z.object({confirm:z.literal('POPULATE DEMO')}).strict().parse(req.body);const {populateDemoSystem}=await import('../../prisma/seed-demo-system.js');res.json({data:await populateDemoSystem(await clubFor(req),req.user)});});
router.use('/demo',demo);
const tournaments=createRouter();tournaments.use(requireGrowthPage('tournaments'));
const loyalty=createRouter();loyalty.use(requireGrowthPage('loyalty'));
const feedback=createRouter();feedback.use(requireGrowthPage('feedback'));
const action=z.object({action:z.string().min(1).max(40),version:z.number().int().positive(),reason:z.string().max(2000).optional(),order:z.array(z.string()).max(128).optional()}).strict();

async function options(req,res) {
  const clubId=await clubFor(req);
  const [customers,courts]=await Promise.all([
    prisma.user.findMany({where:{clubId,role:{in:['MEMBER','GUEST']}},select:{id:true,fullName:true,email:true,tournamentLevels:{where:{clubId},select:{level:true,levelCode:true,version:true,assessedAt:true}}},orderBy:{fullName:'asc'},take:5000}),
    prisma.court.findMany({where:{clubId,isActive:true},select:{id:true,name:true},orderBy:{name:'asc'}})
  ]);res.json({data:{customers:customers.map(({tournamentLevels,...customer})=>({...customer,playerLevel:levels.safeLevel(tournamentLevels[0])})),courts}});
}
tournaments.get('/options',options);loyalty.get('/options',options);

tournaments.put('/players/:userId/level',async(req,res)=>res.json({data:await levels.savePlayerLevel(await clubFor(req),req.user,req.params.userId,req.body)}));

tournaments.post('/demo-examples',async(req,res)=>{const {seedDemoShowcase}=await import('../../prisma/seed-demo-showcase.js');res.json({data:await seedDemoShowcase(await clubFor(req),req.user)});});
tournaments.get('/',async(req,res)=>{
  const clubId=await clubFor(req);const rows=await prisma.tournamentEvent.findMany({where:{clubId},orderBy:[{startsAt:'desc'},{id:'desc'}],...pageArgs(req.query),include:{categories:{select:{id:true,name:true,format:true,status:true,capacity:true,winnersPublishedAt:true,_count:{select:{entries:true,matches:true}}}}}});
  res.json(pageResult(rows,req.query));
});
tournaments.post('/',async(req,res)=>res.status(201).json({data:await t.saveEvent(await clubFor(req),req.user,req.body)}));
tournaments.get('/:id',async(req,res)=>res.json({data:await t.getEvent(await clubFor(req),req.params.id,true)}));
tournaments.put('/:id',async(req,res)=>res.json({data:await t.saveEvent(await clubFor(req),req.user,req.body,req.params.id)}));
tournaments.post('/:id/actions',async(req,res)=>res.json({data:await t.eventAction(await clubFor(req),req.user,req.params.id,action.parse(req.body))}));
tournaments.post('/:id/categories',async(req,res)=>res.status(201).json({data:await t.saveCategory(await clubFor(req),req.user,req.params.id,req.body)}));
tournaments.put('/:eventId/categories/:id',async(req,res)=>res.json({data:await t.saveCategory(await clubFor(req),req.user,req.params.eventId,req.body,req.params.id)}));
tournaments.post('/categories/:id/draw',async(req,res)=>{
  const data=z.object({version:z.number().int().positive(),preview:z.boolean().default(false),random:z.boolean().default(true),mode:z.enum(['RANDOM','LEVEL','MANUAL']).default('RANDOM'),slots:z.array(z.string().min(1).nullable()).min(2).max(128).optional(),groups:z.record(z.array(z.string().min(1)).max(128)).optional()}).strict().parse(req.body);
  res.json({data:await t.makeDraw(await clubFor(req),req.user,req.params.id,data)});
});
tournaments.put('/categories/:id/draw',async(req,res)=>res.json({data:await t.editDraw(await clubFor(req),req.user,req.params.id,req.body)}));
tournaments.post('/categories/:id/actions',async(req,res)=>res.json({data:await t.categoryAction(await clubFor(req),req.user,req.params.id,action.parse(req.body))}));
tournaments.post('/prizes/:id/fulfill',async(req,res)=>res.json({data:await prizes.fulfillPrize(await clubFor(req),req.user,req.params.id,req.body)}));
tournaments.post('/entries',async(req,res)=>res.status(201).json({data:await t.createEntry(await clubFor(req),req.user,req.body,idempotencyKey(req),true)}));
tournaments.post('/entries/:id/actions',async(req,res)=>res.json({data:await t.entryAction(await clubFor(req),req.user,req.params.id,req.body)}));
tournaments.post('/matches/:id/schedule',async(req,res)=>res.json({data:await t.scheduleMatch(await clubFor(req),req.user,req.params.id,req.body)}));
tournaments.post('/matches/:id/result',async(req,res)=>res.json({data:await t.approveResult(await clubFor(req),req.user,req.params.id,req.body)}));
tournaments.post('/matches/:id/reopen',async(req,res)=>res.json({data:await t.reopenResult(await clubFor(req),req.user,req.params.id,action.pick({version:true,reason:true}).parse(req.body))}));
tournaments.get('/:id/export',async(req,res)=>{
  const event=await t.getEvent(await clubFor(req),req.params.id,true);
  const safe=v=>{const s=String(v??'');return '"'+(/^[=+\-@\t\r]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
  const rows=[['Category','Play type','Entry','Entry type','Status','Partner acceptance','Payment status','Amount BHD','Points cost','Points paid','Checked in']];
  for(const c of event.categories)for(const e of c.entries)rows.push([c.name,c.playType,e.teamName,e.entryType,e.status,e.partnerStatus,e.paymentStatus,(e.amountFils/1000).toFixed(3),e.pointsCost,e.pointsPaid,e.checkedInAt?.toISOString()??'']);
  res.set('Content-Type','text/csv; charset=utf-8').set('Content-Disposition','attachment; filename="tournament-entries.csv"').send('\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n'));
});
tournaments.get('/:id/audit',async(req,res)=>{
  const clubId=await clubFor(req),event=await t.getEvent(clubId,req.params.id,true);
  const ids=[event.id,...event.categories.flatMap(c=>[c.id,...c.entries.map(e=>e.id),...c.matches.map(m=>m.id)])];
  res.json(pageResult(await prisma.auditLog.findMany({where:{clubId,entityId:{in:ids}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)}),req.query));
});

loyalty.get('/program',async(req,res)=>res.json({data:await l.getProgram(await clubFor(req))}));
loyalty.put('/program',async(req,res)=>res.json({data:await l.saveProgram(await clubFor(req),req.user,req.body)}));
loyalty.get('/accounts',async(req,res)=>{
  const clubId=await clubFor(req);
  const search=String(req.query.q??'').trim().slice(0,120);
  const accounts=await prisma.loyaltyAccount.findMany({where:{clubId,...(search?{OR:[{cardNumber:{contains:search,mode:'insensitive'}},{user:{fullName:{contains:search,mode:'insensitive'}}},{user:{email:{contains:search,mode:'insensitive'}}}]}:{})},orderBy:[{enrolledAt:'desc'},{id:'desc'}],...pageArgs(req.query)});
  const users=await prisma.user.findMany({where:{id:{in:accounts.map(a=>a.userId)},clubId},select:{id:true,fullName:true,email:true}});
  const data=await Promise.all(accounts.map(async a=>({...a,user:users.find(u=>u.id===a.userId),summary:await l.summary(clubId,a.userId)})));
  res.json(pageResult(data,req.query));
});
loyalty.post('/accounts',async(req,res)=>{
  const data=z.object({userId:z.string().min(1),acceptedTerms:z.literal(true),birthday:z.string().optional(),referralCode:z.string().optional()}).strict().parse(req.body);
  res.status(201).json({data:await l.enroll(await clubFor(req),req.user,data,data.userId)});
});
loyalty.get('/accounts/:userId',async(req,res)=>res.json({data:await l.summary(await clubFor(req),req.params.userId)}));
loyalty.get('/accounts/:userId/card.svg',async(req,res)=>{
  const account=await l.accountFor(prisma,await clubFor(req),req.params.userId);
  const svg=await QRCode.toString(`padel-loyalty:${account.cardNumber}`,{type:'svg',margin:2,errorCorrectionLevel:'M'});
  res.set('Cache-Control','no-store').type('image/svg+xml').send(svg);
});
loyalty.get('/accounts/:userId/transactions',async(req,res)=>res.json(await l.ledger(await clubFor(req),req.params.userId,req.query)));
loyalty.post('/accounts/:userId/adjust',async(req,res)=>res.json({data:await l.adjust(await clubFor(req),req.user,req.params.userId,{...z.object({points:z.number().int(),reason:z.string()}).strict().parse(req.body),key:idempotencyKey(req)})}));
loyalty.post('/accounts/:userId/card',async(req,res)=>res.json({data:await l.cardAction(await clubFor(req),req.user,req.params.userId,z.object({action:z.string(),reason:z.string().max(2000)}).strict().parse(req.body))}));
loyalty.post('/cards/lookup',async(req,res)=>{
  const{code}=z.object({code:z.string().max(200)}).strict().parse(req.body),clubId=await clubFor(req);
  const cardNumber=code.replace(/^padel-loyalty:/,'');
  const account=await prisma.loyaltyAccount.findFirst({where:{clubId,cardNumber}});check(account,'CARD_NOT_FOUND','Card not found or it has been replaced',404);
  res.json({data:await l.summary(clubId,account.userId)});
});
loyalty.get('/rewards',async(req,res)=>res.json(pageResult(await prisma.loyaltyReward.findMany({where:{clubId:await clubFor(req)},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)}),req.query)));
loyalty.post('/rewards',async(req,res)=>res.status(201).json({data:await l.saveReward(await clubFor(req),req.user,req.body)}));
loyalty.put('/rewards/:id',async(req,res)=>res.json({data:await l.saveReward(await clubFor(req),req.user,req.body,req.params.id)}));
loyalty.get('/campaigns',async(req,res)=>res.json(pageResult(await prisma.loyaltyCampaign.findMany({where:{clubId:await clubFor(req)},orderBy:[{startsAt:'desc'},{id:'desc'}],...pageArgs(req.query)}),req.query)));
loyalty.post('/campaigns',async(req,res)=>res.status(201).json({data:await l.saveCampaign(await clubFor(req),req.user,req.body)}));
loyalty.put('/campaigns/:id',async(req,res)=>res.json({data:await l.saveCampaign(await clubFor(req),req.user,req.body,req.params.id)}));
loyalty.get('/redemptions',async(req,res)=>{
  const rows=await prisma.loyaltyRedemption.findMany({where:{account:{clubId:await clubFor(req)}},include:{account:{select:{userId:true,cardNumber:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)});res.json(pageResult(rows,req.query));
});
loyalty.post('/redemptions/:id/actions',async(req,res)=>res.json({data:await l.redemptionAction(await clubFor(req),req.user,req.params.id,z.object({action:z.string(),reason:z.string().max(2000),reference:z.string().max(120).optional()}).strict().parse(req.body))}));
loyalty.post('/reconcile',async(req,res)=>res.json({data:await l.reconcileClub(await clubFor(req),req.user)}));
loyalty.get('/reports',async(req,res)=>{
  const clubId=await clubFor(req);
  const [ledger,accounts,rewards,redemptions]=await Promise.all([
    prisma.loyaltyLedger.groupBy({by:['kind'],where:{account:{clubId}},_sum:{points:true},_count:true}),
    prisma.loyaltyAccount.count({where:{clubId}}),prisma.loyaltyReward.count({where:{clubId,isActive:true}}),prisma.loyaltyRedemption.groupBy({by:['status'],where:{account:{clubId}},_count:true})
  ]);
  const outstanding=await prisma.loyaltyLot.aggregate({where:{account:{clubId},expiresAt:{gt:new Date()}},_sum:{remainingPoints:true}});
  const debt=await prisma.loyaltyAccount.aggregate({where:{clubId},_sum:{debtPoints:true}});
  res.json({data:{accounts,activeRewards:rewards,outstandingPoints:outstanding._sum.remainingPoints??0,recoverablePoints:debt._sum.debtPoints??0,ledger,redemptions}});
});
loyalty.get('/audit',async(req,res)=>res.json(pageResult(await prisma.auditLog.findMany({where:{clubId:await clubFor(req),entityType:{in:['LoyaltyAccount','LoyaltyProgram','LoyaltyReward','LoyaltyCampaign','LoyaltyRedemption']}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageArgs(req.query)}),req.query)));
feedback.get('/',async(req,res)=>res.json(await f.listFeedback(await clubFor(req),req.query)));
feedback.get('/summary',async(req,res)=>res.json({data:await f.feedbackSummary(await clubFor(req))}));
feedback.patch('/:id',async(req,res)=>res.json({data:await f.reviewFeedback(await clubFor(req),req.user,req.params.id,req.body)}));
router.use('/tournaments',tournaments);router.use('/loyalty',loyalty);router.use('/feedback',feedback);
export default router;
