export interface Page<T> { data: T[]; meta: { nextCursor: string | null } }
export interface Data<T> { data: T }
export interface Customer { id: string; fullName: string; email: string; playerLevel?: {level:number|null;levelCode?:string|null;version:number;assessedAt:string|null} }
export interface Options { customers: Customer[]; courts: {id: string; name: string}[] }
export interface Entry {
  id: string; categoryId: string; captainId: string; partnerId: string|null; teamName: string;
  roster: {id: string; name: string; level?:number|null;levelCode?:string|null}[]; partnerStatus: string; approvalStatus: string;
  status: string; paymentStatus: string; amountFils: number; pointsCost:number;pointsPaid:number;pointsRefunded:number;cashPaidFils:number;entryType:string;paymentSplit:string;payments:EntryShare[];seed: number | null;
  holdExpiresAt: string | null; checkedInAt: string | null; createdAt: string;
}
export interface EntryShare {id:string;userId:string;amountFils:number;pointsCost:number;cashPaidFils:number;pointsPaid:number;pointsRefunded:number}
export interface PrizeDefinition {key:string;position:number;type:'RACKET'|'BALLS'|'COURT_TIME'|'CASH'|'POINTS';title:string;quantity:number;allocation:'PER_ENTRY'|'PER_PLAYER';valueFils:number;points:number;minutes:number;terms:string}
export interface PrizeAward {id:string;entryId:string;status:string;reference:string;snapshot:PrizeDefinition&{teamName:string};fulfilledAt:string|null}
export interface Match {
  id: string; stage: string; group: string | null; round: number; position: number;
  teamAId: string | null; teamBId: string | null; winnerId: string | null;
  status: string; outcome: string | null; score: [number, number][]; courtId: string | null;
  startsAt: string | null; endsAt: string | null; nextMatchId: string | null; nextSlot?:string|null; version: number;
}
export interface Standing {
  entryId: string; teamName: string; position: number; played: number; wins: number;
  losses: number; tablePoints: number; setsFor: number; setsAgainst: number;
  gamesFor: number; gamesAgainst: number; setDifference: number; gameDifference: number; unresolvedTie: boolean;
}
export interface Category {
  id: string; eventId: string; name: string; format: string; playType:string;entryMode:string;entryPoints:number;allowedLevelCodes:string[];prizeDefinitions:PrizeDefinition[];prizeAwards:PrizeAward[];capacity: number; entryFeeFils: number;
  eligibility: string; minLevel:number|null; maxLevel:number|null; approvalRequired: boolean; waitlistEnabled: boolean; holdMinutes: number;
  groupCount: number; qualifiersPerGroup: number; minRestMinutes: number; version: number; status: string;
  scoreRules: {bestOf: number; gamesPerSet: number; finalSetMatchTiebreak: boolean; goldenPoint: boolean};
  drawPublishedAt: string | null; winnersPublishedAt: string | null; entries: Entry[]; matches: Match[];
  placements: {position: number; entryId: string; teamName: string}[];
  standings: {group: string; rows: Standing[]}[];
}
export interface Event {
  id: string; title: string; description: string; venue: string; bannerUrl: string | null;
  startsAt: string; endsAt: string; registrationOpensAt: string; registrationClosesAt: string;
  rules: string; refundPolicy: string; prizes: string; announcement: string; status: string;
  timezone: string; version: number; categories: Category[];
}
export interface Tier {name: string; threshold: number; multiplierBps: number; benefits: string}
export interface Program {enabled: boolean;version: number;terms: string;rules:{pointsPerBhd: number;redemptionPoints: number;redemptionValueFils: number;maxDiscountPercent: number;expiryMonths: number;tiers: Tier[]}}
export interface LoyaltySummary {
  account: {id: string;cardNumber: string;cardStatus: string;status: string;referralCode: string;enrolledAt: string};
  availablePoints: number;debtPoints: number;pendingPoints: number;reservedPoints: number;expiringPoints: number;lifetimeEarned: number;
  qualifyingPoints: number;tier: Tier;nextTier: Tier | null;enabled: boolean;
}
export interface Account {id: string;userId: string;cardNumber: string;cardStatus: string;status: string;user: Customer;summary: LoyaltySummary}
export interface LedgerRow {id: string;kind: string;points: number;qualifyingPoints: number;reference: string | null;reason: string;createdAt: string}
export interface Reward {
  id: string;title: string;description: string;type: string;pointsCost: number;courtBookingEnabled:boolean;courtMinutes:number;courtIds:string[];valueFils: number;stock: number;
  perMemberLimit: number;validityDays: number;startsAt: string | null;endsAt: string | null;terms: string;isActive: boolean;version: number;
}
export interface Campaign {id: string;name: string;type: string;bonusPoints: number;multiplierBps: number;startsAt: string;endsAt: string;isActive: boolean;version: number}
export interface Redemption {id: string;code: string;pointsCost: number;status: string;expiresAt: string;createdAt: string;bookingId?:string|null;rewardSnapshot: {title: string;type: string;valueFils: number;terms: string;courtBookingEnabled?:boolean;courtMinutes?:number;courtIds?:string[];courtName?:string;startTime?:string;endTime?:string};account: {userId: string;cardNumber: string}}
export interface AuditRow {id: string;createdAt: string;action: string;entityType: string;entityId: string;userId: string | null;payload: unknown}
export interface LoyaltyReport {accounts: number;activeRewards: number;outstandingPoints: number;recoverablePoints: number;ledger: {kind: string;_sum: {points: number};_count: number}[];redemptions: {status: string;_count: number}[]}
export interface Feedback {
  id: string; type: 'BOOKING' | 'TOURNAMENT' | 'GENERAL'; rating: number | null; message: string;
  status: string; adminNote: string; version: number; createdAt: string;
  user: { id: string; fullName: string; email: string };
  booking: { id: string; startTime: string; court: { id: string; name: string } } | null;
  event: { id: string; title: string; startsAt: string } | null;
}
export interface FeedbackSummary { open: number; total: number; byType: { type: Feedback['type']; count: number; averageRating: number | null }[] }
