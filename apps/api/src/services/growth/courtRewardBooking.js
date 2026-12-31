import { randomUUID } from 'node:crypto';
import { listAllowedDurationsFromCourt } from '../courtPricingService.js';
import { getBookingWindowOptions } from '../bookingWindowService.js';
import { computeQuoteMinor } from '../bookingPricingService.js';
import { assertBookingSlotAllowed } from '../slotAvailabilityService.js';
import { assertBookingsOpenForClub, assertBookingLeadTime } from '../bookingPolicyService.js';
import { check } from './common.js';

export async function createCourtRewardBooking(tx,clubId,actor,reward,input) {
  const court=await tx.court.findFirst({where:{id:input.courtId,clubId,isActive:true},include:{bookingRule:true}});
  check(court,'COURT_NOT_FOUND','Active court not found in this club',404);
  check(!reward.courtIds.length||reward.courtIds.includes(court.id),'REWARD_COURT_NOT_ALLOWED','This reward is not available on the selected court',400);
  const startTime=new Date(input.startTime),endTime=new Date(startTime.getTime()+reward.courtMinutes*60000);
  check(startTime>new Date()&&startTime<=new Date(Date.now()+reward.validityDays*86400000),'REWARD_BOOKING_DATE','Choose a future time within the reward validity window',400);
  check(listAllowedDurationsFromCourt(court).includes(reward.courtMinutes),'REWARD_DURATION_NOT_ALLOWED','Choose a court that supports this reward duration',400);
  await assertBookingsOpenForClub(clubId,{isAdmin:false});
  const settings=await tx.clubSettings.findUnique({where:{clubId}});
  if(settings?.maxActiveBookingsPerMember>0)check(await tx.booking.count({where:{clubId,userId:actor.id,status:'CONFIRMED',endTime:{gt:new Date()}}})<settings.maxActiveBookingsPerMember,'ACTIVE_BOOKING_LIMIT','You have reached the active booking limit',403);
  await assertBookingLeadTime({court,bookingRule:court.bookingRule,startTime,isAdmin:false});
  if(actor.role==='GUEST'){
    const profile=await tx.guestProfile.findUnique({where:{userId:actor.id}});
    check(profile?.emailVerified,'GUEST_NOT_VERIFIED','Verify your account before booking a court',403);
    if(court.bookingRule){const weekStart=new Date(startTime);weekStart.setUTCDate(weekStart.getUTCDate()-weekStart.getUTCDay());weekStart.setUTCHours(0,0,0,0);
      const count=await tx.booking.count({where:{userId:actor.id,status:'CONFIRMED',startTime:{gte:weekStart,lt:new Date(weekStart.getTime()+7*86400000)}}});
      check(count<court.bookingRule.maxGuestBookingsPerWeek,'GUEST_BOOKING_LIMIT','Guest weekly booking limit reached',403);
    }
  }
  check(!await tx.booking.count({where:{userId:actor.id,status:{in:['CONFIRMED','COMPLETED']},startTime:{lt:endTime},endTime:{gt:startTime}}}),'PLAYER_BOOKING_CONFLICT','You already have a booking at this time');
  check(startTime.getUTCSeconds()===0&&startTime.getUTCMilliseconds()===0,'REWARD_SLOT_ALIGNMENT','Choose an exact available start time',400);
  let window;try{window=await getBookingWindowOptions({date:startTime.toISOString().slice(0,10),startTime:startTime.toISOString().slice(11,16),durationMinutes:reward.courtMinutes,clubId});}catch(error){if(['NO_COURTS','NO_DURATIONS'].includes(error.code))check(false,'REWARD_SLOT_UNAVAILABLE','The selected court time is no longer available');throw error;}
  check(window.courts.some(c=>c.id===court.id),'REWARD_SLOT_UNAVAILABLE','This court is not available for the full reward duration');
  await computeQuoteMinor({courtId:court.id,startTime,durationMinutes:reward.courtMinutes,addonItems:[]});
  await assertBookingSlotAllowed({courtId:court.id,startTime,endTime});
  const booking=await tx.booking.create({data:{id:`RWD-${randomUUID()}`,clubId,courtId:court.id,userId:actor.id,startTime,endTime,bookingDate:new Date(Date.UTC(startTime.getUTCFullYear(),startTime.getUTCMonth(),startTime.getUTCDate())),durationMinutes:reward.courtMinutes,totalAmount:0,totalMinor:0n,subtotalMinor:0n,discountMinor:0n,currencyCode:court.currencyCode,status:'CONFIRMED',paymentStatus:'CONFIRMED',notes:`Loyalty court reward: ${reward.title} · ${reward.pointsCost} points. No BHD payment due.`}});
  await tx.bookingStatusEvent.create({data:{bookingId:booking.id,status:'CONFIRMED',actorUserId:actor.id,reason:`Booked with ${reward.pointsCost} loyalty points`}});
  return {...booking,courtName:court.name};
}
