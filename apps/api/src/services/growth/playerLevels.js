import { z } from 'zod';
import { prisma } from '../../db.js';
import { audit, check, expectVersion, growthTx } from './common.js';

export const levelValue = z.number().min(0).max(7).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 1e-8, 'Use at most two decimal places');
export const LETTER_LEVELS = ['D','D+','C-','C','C+','B-','B','B+','A-','A','A+','S'];
export const letterValue = z.enum(LETTER_LEVELS);
export const levelSchema = z.object({ level: levelValue.nullable().optional(), levelCode: letterValue.nullable().optional(), version: z.number().int().min(0), reason: z.string().trim().min(3).max(1000) }).strict();
export const levelScale = { id: 'CLUB_0_7', min: 0, max: 7, source: 'CLUB_ASSESSED', description: 'Club-assessed padel skill; independent of external platform ratings.' };
export const safeLevel = row => ({ level: row?.level ?? null, levelCode: row?.levelCode ?? null, letterScale: {id:"CLUB_LETTER",codes:LETTER_LEVELS,description:"Club-defined grades, independent of numeric ratings."}, version: row?.version ?? 0, assessedAt: row?.assessedAt ?? null, scale: levelScale });

export async function ownLevel(clubId, userId) {
  return safeLevel(await prisma.tournamentPlayerLevel.findUnique({ where: { clubId_userId: { clubId, userId } } }));
}

export async function rosterLevels(tx, clubId, players) {
  const rows = await tx.tournamentPlayerLevel.findMany({ where: { clubId, userId: { in: players.map(p => p.id) } } });
  return players.map(p => ({ id: p.id, name: p.name ?? p.fullName, level: rows.find(r => r.userId === p.id)?.level ?? null, levelCode: rows.find(r=>r.userId===p.id)?.levelCode??null }));
}

export function checkCategoryLevels(category, roster) {
  if(category.allowedLevelCodes?.length)for(const player of roster)check(player.levelCode&&category.allowedLevelCodes.includes(player.levelCode),'PLAYER_GRADE_OUTSIDE_CATEGORY',`${player.name} needs an assessed letter grade allowed by this category`,400);
  if (category.minLevel == null && category.maxLevel == null) return;
  for (const player of roster) {
    check(player.level != null, 'PLAYER_LEVEL_REQUIRED', `${player.name} needs a club-assessed level before entering this category`, 400);
    check((category.minLevel == null || player.level >= category.minLevel) && (category.maxLevel == null || player.level <= category.maxLevel), 'PLAYER_LEVEL_OUTSIDE_CATEGORY', `${player.name}'s level is outside this category's permitted range`, 400);
  }
}

export async function savePlayerLevel(clubId, actor, userId, input) {
  const { level, levelCode, version, reason } = levelSchema.parse(input);
  return growthTx(clubId, async tx => {
    const user = await tx.user.findFirst({ where: { id: userId, clubId, role: { in: ['MEMBER', 'GUEST'] } } });
    check(user, 'PLAYER_NOT_FOUND', 'Customer not found in this club', 404);
    const where = { clubId_userId: { clubId, userId } };
    const old = await tx.tournamentPlayerLevel.findUnique({ where });
    expectVersion(old ?? { version: 0 }, version);
    const resolvedLevel=level===undefined?old?.level??null:level;
    const data = { level:resolvedLevel, ...(levelCode!==undefined?{levelCode}:{}), assessedAt: new Date(), assessedById: actor.id };
    const saved = old ? await tx.tournamentPlayerLevel.update({ where, data: { ...data, version: { increment: 1 } } })
      : await tx.tournamentPlayerLevel.create({ data: { ...data, clubId, userId } });
    // Only open registrations follow profile changes. Draws retain their assessed-level snapshot.
    const entries = await tx.tournamentEntry.findMany({ where: { category: { event: { clubId }, status: 'REGISTRATION' }, status: { in: ['HELD', 'OFFERED', 'WAITLIST', 'CONFIRMED'] }, OR: [{ captainId: userId }, { partnerId: userId }] } });
    for (const entry of entries) await tx.tournamentEntry.update({ where: { id: entry.id }, data: { roster: entry.roster.map(p => p.id === userId ? { ...p, level:resolvedLevel, levelCode:levelCode===undefined?old?.levelCode??null:levelCode } : p) } });
    await tx.tournamentCategory.updateMany({ where: { id: { in: [...new Set(entries.map(e => e.categoryId))] } }, data: { version: { increment: 1 } } });
    await audit(tx, actor, clubId, 'ASSESS_PLAYER_LEVEL', 'TournamentPlayerLevel', saved.id, { userId, previousLevel: old?.level ?? null, level:resolvedLevel, previousLevelCode:old?.levelCode??null,levelCode:saved.levelCode, reason });
    return safeLevel(saved);
  });
}
