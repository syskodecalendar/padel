import { randomUUID } from 'node:crypto';
import { prisma } from '../src/db.js';
import { growthTx, check } from '../src/services/growth/common.js';
import * as t from '../src/services/growth/tournamentService.js';
import { listAllowedDurationsFromCourt } from '../src/services/courtPricingService.js';
import { saveReward } from '../src/services/growth/loyaltyService.js';

const MARKER='demoShowcase20261231',DAY=86400000;
export async function seedDemoShowcase(clubId,actor={id:null}) {
  check(process.env.APP_PROFILE==='render-staging'||process.env.LOCAL_ISOLATED==='true'||process.env.NODE_ENV==='test','DEMO_PROFILE_REQUIRED','Demo examples are only available in the isolated demo/local environment',403);
  const runId=randomUUID();
  const claimed=await growthTx(clubId,async tx=>{
    if(await tx.auditLog.findFirst({where:{clubId,action:'CREATE_DEMO_EXAMPLES',entityType:MARKER}}))return false;
    const settings=await tx.clubSettings.upsert({where:{clubId},create:{clubId},update:{}}),state=settings.metadata?.[MARKER];
    if(state?.status==='DONE')return false;
    check(!(state?.status==='RUNNING'&&Date.now()-Date.parse(state.at)<300000),'DEMO_SEED_RUNNING','Demo examples are already being prepared. Refresh in a moment.');
    await tx.clubSettings.update({where:{clubId},data:{metadata:{...settings.metadata,[MARKER]:{status:'RUNNING',runId,at:new Date().toISOString()}}}});return true;
  });
  if(!claimed)return{created:false,message:'The demo examples already exist; your edits were preserved.'};
  try{
    const players=[];
    for(let i=1;i<=8;i++){
      const email=`showcase.player${i}@example.com`;
      const player=await prisma.user.upsert({where:{email},update:{},create:{clubId,email,fullName:`Showcase Player ${i} (Demo)`,role:'MEMBER',memberProfile:{create:{status:'ACTIVE'}}}});
      check(player.clubId===clubId&&player.role==='MEMBER','DEMO_ACCOUNT_CONFLICT','A demo email already belongs to a different account');players.push(player);
    }
    const events=[];
    for(const finished of [false,true]){
      const title=finished?'Demo: Finished Championship':'Demo: Start Now Doubles';
      let event=await prisma.tournamentEvent.findFirst({where:{clubId,title}});
      if(!event){const now=Date.now(),start=new Date(now+(finished?-4*DAY:-15*60000)),end=new Date(now+(finished?-2*DAY:14*DAY));
        event=await t.saveEvent(clubId,actor,{title,venue:'Padel Tour Club · Demo',description:'Clearly labelled demonstration with fictional players. No BHD payments are taken.',startsAt:start.toISOString(),endsAt:end.toISOString(),registrationOpensAt:new Date(start.getTime()-7*DAY).toISOString(),registrationClosesAt:new Date(start.getTime()-3600000).toISOString(),rules:'Demo doubles. Best of three sets. Staff approve each result.',refundPolicy:'Demonstration only; entry is free.'});
      }
      let category=await prisma.tournamentCategory.findFirst({where:{eventId:event.id,name:'Demo Open Doubles'}});
      if(!category)category=await t.saveCategory(clubId,actor,event.id,{name:'Demo Open Doubles',playType:'DOUBLES',format:'KNOCKOUT',capacity:4,entryMode:'FREE',entryFeeFils:0,prizeDefinitions:[{position:1,type:'RACKET',title:'Demo champion rackets',allocation:'PER_PLAYER',quantity:1,terms:'Fictional demonstration prize.'},{position:2,type:'BALLS',title:'Demo runner-up balls',allocation:'PER_ENTRY',quantity:2,terms:'Fictional demonstration prize.'}]});
      if(event.status==='DRAFT')await t.eventAction(clubId,actor,event.id,{action:'PUBLISH',version:event.version});
      const load=()=>t.categoryFor(prisma,clubId,category.id);
      if((await load()).status==='REGISTRATION')for(let i=0;i<4;i++)await t.createEntry(clubId,actor,{categoryId:category.id,captainId:players[i*2].id,partnerEmail:players[i*2+1].email,teamName:`Demo Pair ${i+1}`,acceptedTerms:true,partnerConsentRecorded:true,notes:'Fictional demo entry; rules accepted for the example.'},`showcase-${category.id}`,true);
      let c=await load();if(c.status==='REGISTRATION')c=await t.makeDraw(clubId,actor,c.id,{version:c.version,random:false});
      if(c.status==='DRAW_READY')c=await t.categoryAction(clubId,actor,c.id,{action:'PUBLISH_DRAW',version:c.version});
      if(finished){for(let n=0;n<8;n++){c=await load();const match=c.matches.find(m=>m.status!=='COMPLETED'&&m.teamAId&&m.teamBId);if(!match)break;await t.approveResult(clubId,actor,match.id,{version:match.version,outcome:'PLAYED',score:[[6,4],[6,3]],reason:'Fictional completed demo result'});}c=await load();if(c.status==='COMPLETED'&&!c.winnersPublishedAt)await t.categoryAction(clubId,actor,c.id,{action:'PUBLISH_WINNERS',version:c.version});}
      events.push(event.id);
    }
    const court=await prisma.court.findFirst({where:{clubId,isActive:true},orderBy:{name:'asc'}}),duration=listAllowedDurationsFromCourt(court).find(n=>[60,90,120,150,180].includes(n))??60;
    for(const spec of [{title:`Demo: ${duration}-minute court time`,type:'COURT_TIME',pointsCost:300,courtBookingEnabled:true,courtMinutes:duration},{title:'Demo: Padel balls reward',type:'EQUIPMENT',pointsCost:100},{title:'Demo: Club merchandise reward',type:'MERCHANDISE',pointsCost:500}]){
      if(!await prisma.loyaltyReward.findFirst({where:{clubId,title:spec.title}}))await saveReward(clubId,actor,{valueFils:0,...spec,description:'Demonstration loyalty reward. Review the points cost and terms before customer rollout.',stock:100,perMemberLimit:5,validityDays:90,terms:'Demo catalogue item. Court bookings follow actual availability and club policies; other items require staff fulfilment.',isActive:true});
    }
    await growthTx(clubId,async tx=>{const settings=await tx.clubSettings.findUnique({where:{clubId}});if(!await tx.auditLog.findFirst({where:{clubId,action:'CREATE_DEMO_EXAMPLES',entityType:MARKER}}))await tx.auditLog.create({data:{clubId,userId:actor.id??null,action:'CREATE_DEMO_EXAMPLES',entityType:MARKER,entityId:clubId,payload:{eventIds:events}}});if(!settings.metadata?.[MARKER]||settings.metadata[MARKER].runId===runId)await tx.clubSettings.update({where:{clubId},data:{metadata:{...settings.metadata,[MARKER]:{status:'DONE',runId,at:new Date().toISOString(),eventIds:events}}}});});
    return{created:true,eventIds:events,message:'Start-now and finished demo tournaments, plus three demo loyalty rewards, are ready.'};
  }catch(error){await growthTx(clubId,async tx=>{const settings=await tx.clubSettings.findUnique({where:{clubId}});if(settings?.metadata?.[MARKER]?.runId===runId)await tx.clubSettings.update({where:{clubId},data:{metadata:{...settings.metadata,[MARKER]:{status:'FAILED',runId,at:new Date().toISOString()}}}});});throw error;}
}
