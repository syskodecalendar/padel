import type { Match } from './types';

export const cardWidth = 272;
export const cardHeight = 146;
export const columnGap = 72;
export const rowGap = 32;
export function bracketLayout(matches: Match[]) {
  const knockout = matches.filter(m => m.stage === 'KNOCKOUT').sort((a,b) => a.round-b.round || a.position-b.position);
  const rounds = [...new Set(knockout.map(m => m.round))];
  const firstRound = rounds[0] ?? 1;
  const nodes = knockout.map(match => {
    const column = rounds.indexOf(match.round);
    const span = 2 ** (match.round-firstRound);
    return { match, x: 24+column*(cardWidth+columnGap), y: 76+(match.position*span+(span-1)/2)*(cardHeight+rowGap) };
  });
  const edges = nodes.flatMap(from => {
    const to = nodes.find(n => n.match.id === from.match.nextMatchId);
    if (!to) return [];
    const x1 = from.x+cardWidth, y1 = from.y+cardHeight/2, x2 = to.x;
    // Connect each feeder to its actual destination team row, using server nextSlot.
    const y2 = to.y+(from.match.nextSlot === 'B' ? 76 : 46);
    return [{ from:from.match, to:to.match, path:`M ${x1} ${y1} H ${x1+columnGap/2} V ${y2} H ${x2}` }];
  });
  return { nodes, edges, rounds, width: Math.max(360,rounds.length*(cardWidth+columnGap)-columnGap+48), height:Math.max(260,...nodes.map(n=>n.y+cardHeight+24)) };
}

export function roundTitle(round: number, last: number) {
  const remaining = last-round;
  return remaining === 0 ? 'Final' : remaining === 1 ? 'Semi-finals' : remaining === 2 ? 'Quarter-finals' : `Round of ${2 ** (remaining+1)}`;
}
