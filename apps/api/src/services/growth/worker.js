import { prisma } from "../../db.js";
import { reconcileGrowthJobs, reconcileClub } from "./loyaltyService.js";
import { growthTx } from "./common.js";
import { expireEntryHolds } from "./tournamentService.js";

export function startGrowthWorker() {
  let running=false,lastSweep=0;
  const tick=async()=>{
    if(running)return;running=true;
    try {
      await reconcileGrowthJobs();
      if(Date.now()-lastSweep>3600000){
        const programs=await prisma.loyaltyProgram.findMany({select:{clubId:true}});
        for(const p of programs)await reconcileClub(p.clubId,null);
        const categories=await prisma.tournamentCategory.findMany({where:{status:'REGISTRATION'},select:{id:true,event:{select:{clubId:true}}}});
        for(const c of categories)await growthTx(c.event.clubId,tx=>expireEntryHolds(tx,c.id));
        lastSweep=Date.now();
      }
    }catch(error){console.error('[growth-worker]',error.code??'FAILED');}
    finally{running=false;}
  };
  void tick();const timer=setInterval(()=>void tick(),30000);timer.unref();
  return()=>clearInterval(timer);
}
