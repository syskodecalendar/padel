import { prisma } from "../../db.js";

export async function tournamentReservations({courtIds,startTime,endTime}) {
  if(process.env.APP_PROFILE!=="render-staging"&&process.env.LOCAL_ISOLATED!=="true"&&!(process.env.NODE_ENV==='test'&&process.env.GROWTH_TEST_DATABASE_URL))return [];
  const rows=await prisma.tournamentMatch.findMany({where:{courtId:{in:courtIds},startsAt:{lt:endTime},endsAt:{gt:startTime},status:{not:'CANCELLED'},category:{event:{status:{not:'CANCELLED'}}}},select:{id:true,courtId:true,startsAt:true,endsAt:true}});
  return rows.map(m=>({id:m.id,courtId:m.courtId,startTime:m.startsAt,endTime:m.endsAt,isTournament:true}));
}
