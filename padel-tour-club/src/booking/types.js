// JSDoc typedefs keep the booking domain shape explicit in JS builds.

/**
 * @typedef {'available'|'selected'|'unavailable'|'peak'} SlotState
 */

/**
 * @typedef {{id:string,label:string,dayName:string,dateLabel:string,capacity:number}} DateOption
 */

/**
 * @typedef {{id:string,label:string,price:number,state:'available'|'unavailable'|'peak',left?:number,popular?:boolean}} TimeSlot
 */

/**
 * @typedef {{minutes:60|90|120,multiplier:number}} DurationOption
 */

/**
 * @typedef {{id:string,name:string,image:string,tags:string[],surface:string,lighting:string,recommended?:boolean,adjustment:number}} Court
 */

/**
 * @typedef {'racket'} AddonId
 */

/**
 * @typedef {{id:AddonId,label:string,price:number}} Addon
 */

/**
 * @typedef {{date:DateOption|null,time:TimeSlot|null,duration:DurationOption,court:Court|null,addons:Record<AddonId, number>,totalPrice:number}} BookingState
 */

export {}
