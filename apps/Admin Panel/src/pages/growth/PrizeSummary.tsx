import { Gift } from 'lucide-react';
import type { PrizeDefinition } from './types';
import { label, money, panel } from './shared';

export function PrizeSummary({prizes}:{prizes:PrizeDefinition[]}) {
  if(!prizes?.length)return null;
  return <section className={`${panel} mt-5`}><h3 className="mb-4 flex items-center gap-2 font-semibold text-navy-900"><Gift size={18}/>Published prize structure</h3><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{prizes.map(prize=><div key={prize.key} className="rounded-xl border border-gold-100 bg-gold-50/60 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-gold-700">{prize.position===1?'Champion':prize.position===2?'Runner-up':`Position ${prize.position}`}</p><h4 className="mt-2 font-semibold text-navy-900">{prize.title}</h4><p className="mt-2 text-sm text-slate-600">{prize.quantity} × {prize.type==='POINTS'?`${prize.points} points`:prize.type==='CASH'?money(prize.valueFils):prize.type==='COURT_TIME'?`${prize.minutes} minutes`:'item'} · {label(prize.allocation)}</p>{prize.terms&&<p className="mt-2 whitespace-pre-wrap text-xs text-slate-500">{prize.terms}</p>}</div>)}</div></section>;
}
