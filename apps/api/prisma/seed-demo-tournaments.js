import { prisma } from "../src/db.js";
import * as t from "../src/services/growth/tournamentService.js";

// Demo content for the staging service. Every step resumes safely after a restart,
// and a finished run is recorded so admin edits are never overwritten.
const MARKER = "demoTournamentsSeededAt";
const SYSTEM = { id: null };
const DAY = 86400000;
const PLAYERS = [
  "Omar Haddad", "Yousif Karim", "Ali Mansoor", "Hassan Jaber", "Khalid Nasser", "Faisal Rahman", "Sami Aziz", "Tariq Saleh",
  "Layla Hamad", "Noor Ibrahim", "Mariam Yusuf", "Sara Khalil", "Huda Salman", "Reem Fahad", "Dana Majid", "Amal Rashid"
];
const TEAMS = ["Smash Bros", "Net Ninjas", "Golden Lobs", "Glass Masters", "Baseline Kings", "Vibora Crew", "Desert Aces", "Pearl Strikers"];
const EVENTS = [
  { title: "Demo: New Year Padel Open", startDay: 14, stage: "REGISTRATION", category: { name: "Open Doubles", format: "KNOCKOUT", capacity: 16 } },
  { title: "Demo: Winter Club Championship", startDay: 7, stage: "DRAW", category: { name: "Intermediate Doubles", format: "GROUP_KNOCKOUT", capacity: 8, groupCount: 2, qualifiersPerGroup: 2 } },
  { title: "Demo: December Doubles Cup", startDay: -5, stage: "FINISHED", category: { name: "Mixed Doubles", format: "KNOCKOUT", capacity: 8 } }
];

async function seedPlayers(clubId) {
  const players = [];
  for (const [i, name] of PLAYERS.entries()) {
    const email = `demo.player${String(i + 1).padStart(2, "0")}@example.com`;
    players.push(await prisma.user.upsert({
      where: { email }, update: {},
      create: { email, fullName: `${name} (Demo)`, role: "MEMBER", clubId, memberProfile: { create: { status: "ACTIVE", preferences: {} } } }
    }));
  }
  if (players.some(p => p.clubId !== clubId || p.role !== "MEMBER")) throw new Error("A demo player email is already used by another account.");
  return players;
}

async function seedEvent(clubId, players, spec, eventIndex) {
  let event = await prisma.tournamentEvent.findFirst({ where: { clubId, title: spec.title } });
  if (!event) {
    const at = days => new Date(Math.floor(Date.now() / 3600000) * 3600000 + days * DAY).toISOString();
    event = await t.saveEvent(clubId, SYSTEM, {
      title: spec.title, venue: "Padel Tour Club", description: "Sample tournament with fictional players, for demonstration only.",
      startsAt: at(spec.startDay), endsAt: at(spec.startDay + 2),
      registrationOpensAt: at(spec.startDay - 30), registrationClosesAt: at(spec.startDay - 1),
      rules: "Best of three sets. Please arrive 15 minutes before your match.",
      refundPolicy: "Demo event. No payments are taken.", prizes: "Demo trophies for the winners and runners-up."
    });
  }
  let category = await prisma.tournamentCategory.findFirst({ where: { eventId: event.id, name: spec.category.name } });
  if (!category) category = await t.saveCategory(clubId, SYSTEM, event.id, { ...spec.category, entryFeeFils: 0 });
  if (event.status === "DRAFT") await t.eventAction(clubId, SYSTEM, event.id, { action: "PUBLISH", version: event.version });

  const load = () => t.categoryFor(prisma, clubId, category.id);
  if ((await load()).status === "REGISTRATION") {
    for (const [i, teamName] of TEAMS.entries()) {
      // Shift partners so each tournament has different pairs.
      await t.createEntry(clubId, SYSTEM, {
        categoryId: category.id, teamName, captainId: players[i].id, partnerEmail: players[8 + (i + eventIndex) % 8].email,
        acceptedTerms: true, partnerConsentRecorded: true, notes: "Fictional demo team."
      }, `demo-seed-${category.id}`, true);
    }
  }
  if (spec.stage === "REGISTRATION") return;

  let current = await load();
  if (current.status === "REGISTRATION") current = await t.makeDraw(clubId, SYSTEM, category.id, { version: current.version });
  if (current.status === "DRAW_READY") current = await t.categoryAction(clubId, SYSTEM, category.id, { action: "PUBLISH_DRAW", version: current.version });
  if (spec.stage === "DRAW") return;

  for (const score of [[[6, 4], [6, 3]], [[3, 6], [6, 4], [6, 2]], [[4, 6], [5, 7]], [[7, 5], [6, 4]], [[6, 7], [4, 6]], [[6, 2], [6, 4]], [[6, 4], [3, 6], [7, 5]]]) {
    const match = (await load()).matches.find(m => m.status !== "COMPLETED" && m.teamAId && m.teamBId);
    if (!match) break;
    await t.approveResult(clubId, SYSTEM, match.id, { version: match.version, outcome: "PLAYED", score, reason: "Demo result" });
  }
  current = await load();
  if (current.status === "COMPLETED" && !current.winnersPublishedAt) {
    await t.categoryAction(clubId, SYSTEM, category.id, { action: "PUBLISH_WINNERS", version: current.version });
  }
}

export async function seedDemoTournaments(clubId) {
  const settings = await prisma.clubSettings.findUnique({ where: { clubId } });
  if (!settings || settings.metadata?.[MARKER]) return false;
  const players = await seedPlayers(clubId);
  for (const [i, spec] of EVENTS.entries()) await seedEvent(clubId, players, spec, i);
  const latest = await prisma.clubSettings.findUnique({ where: { clubId } });
  await prisma.clubSettings.update({ where: { clubId }, data: { metadata: { ...latest.metadata, [MARKER]: new Date().toISOString() } } });
  return true;
}
