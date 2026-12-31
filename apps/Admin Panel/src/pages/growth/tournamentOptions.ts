export const letterLevels=['D','D+','C-','C','C+','B-','B','B+','A-','A','A+','S'];

import type {Category} from './types';
export function drawEditState(category:Category){
  const scope=category.format==='GROUP_KNOCKOUT'&&category.matches.some(m=>m.stage==='KNOCKOUT')?'KNOCKOUT':'ALL';
  const matches=scope==='KNOCKOUT'?category.matches.filter(m=>m.stage==='KNOCKOUT'):category.matches;
  const reason=category.winnersPublishedAt?'Winners are published. Reopen the official result before changing the draw.':matches.some(m=>m.status==='COMPLETED'&&m.outcome!=='BYE')?'This stage has approved results. Reopen affected results first.':matches.some(m=>m.startsAt&&Date.parse(m.startsAt)<=Date.now()&&m.status!=='COMPLETED')?'A scheduled match has started. Clear its schedule before editing.':'';
  const eligible=scope==='KNOCKOUT'?new Set(matches.filter(m=>m.round===1).flatMap(m=>[m.teamAId,m.teamBId]).filter(Boolean)):null;
  return{scope:scope as 'ALL'|'KNOCKOUT',reason,category:scope==='KNOCKOUT'?{...category,format:'KNOCKOUT',matches,entries:category.entries.filter(e=>eligible?.has(e.id))}:category};
}
