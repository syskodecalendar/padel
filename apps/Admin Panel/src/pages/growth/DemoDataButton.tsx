import { useState } from 'react';
import { Database } from 'lucide-react';
import { growthRequest } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Dialog, FormDialog, useOperation, useResource } from './shared';

type Result={counts:Record<string,number>;message:string;programmeEnabled:boolean};
type State={data:{available:boolean;complete:boolean;result?:Result}};
export function DemoDataButton(){
  const state=useResource<State>('/demo/status'),[dialog,setDialog]=useState<Dialog|null>(null),[result,setResult]=useState<Result|null>(null),{busy,run}=useOperation();
  // The backend exposes this only in the separate demo/local database to owners.
  if(!state.data?.data.available)return null;
  const open=()=>setDialog({title:state.data?.data.complete?'Demo data is already populated':'Populate the demo system',subtitle:'Adds fictional customers, past/upcoming bookings, mock payments, loyalty cards/points, rewards, tournaments, feedback, draft offers and enquiries. Existing accounts, passwords, court pricing and reviewed loyalty rules are preserved. No emails or payment requests are sent.',fields:[{key:'confirm',label:'Type POPULATE DEMO to add the presentation dataset',required:true}],initial:{confirm:''},submitLabel:'Populate demo system',save:async v=>{if(v.confirm!=='POPULATE DEMO')throw new Error('Type POPULATE DEMO exactly.');return run(async()=>{const r=await growthRequest<{data:Result}>('/demo/populate','POST',{confirm:v.confirm});setResult(r.data);state.reload();},'Demo dataset is ready');}});
  return <><Button size="sm" variant="outline" icon={<Database size={15}/>} onClick={open}>Demo data</Button>{dialog&&<FormDialog dialog={dialog} busy={busy} onClose={()=>setDialog(null)}/>}{result&&<div role="status" className="basis-full rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-semibold">{result.message}</p><p className="mt-1">{Object.entries(result.counts).map(([k,v])=>`${v} ${k.replace(/([A-Z])/g,' $1').toLowerCase()}`).join(' · ')}</p>{!result.programmeEnabled&&<p className="mt-2">The existing loyalty programme is disabled. Its setting was preserved; enable it under Loyalty &amp; Rewards → Rules when ready for customer redemption.</p>}<Button size="sm" className="mt-3" onClick={()=>window.location.reload()}>Refresh dashboard</Button></div>}</>;
}
