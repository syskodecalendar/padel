import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { growthRequest } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';

export function useResource<T>(path: string | null) {
  const [data,setData]=useState<T|null>(null),[loading,setLoading]=useState(Boolean(path)),[error,setError]=useState(''),[tick,setTick]=useState(0);
  const reload=useCallback(()=>setTick(n=>n+1),[]);
  useEffect(()=>{let active=true;if(!path){setData(null);setLoading(false);return;}setLoading(true);setError('');
    growthRequest<T>(path).then(v=>{if(active)setData(v);}).catch(e=>{if(active){setError(e instanceof Error?e.message:'Request failed');setData(null);}}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[path,tick]);return{data,loading,error,reload};
}
export function useOperation() {
  const [busy,setBusy]=useState(false);const{showToast}=useToast();
  const run=async(work:()=>Promise<unknown>,success:string,done?:()=>void)=>{if(busy)return false;setBusy(true);try{await work();showToast({type:'success',title:success});done?.();return true;}catch(e){showToast({type:'error',title:'Unable to save',message:e instanceof Error?e.message:'Request failed'});return false;}finally{setBusy(false);}};
  return{busy,run};
}
export const money=(fils: number)=>`BHD ${(fils/1000).toFixed(3)}`;
export const dateTime=(s: string | null)=>s?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bahrain',dateStyle:'medium',timeStyle:'short'}).format(new Date(s)):'Not scheduled';
export const localInput=(s: string)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bahrain',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(s)).replace(' ','T');
export const toIso=(s: string)=>new Date(`${s}:00+03:00`).toISOString();
export const label=(s: string)=>s.toLowerCase().split('_').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
export const panel='rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
export const table='w-full text-sm text-start [&_th]:text-start [&_th]:p-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:text-slate-500 [&_td]:p-3 [&_tr]:border-b [&_tr]:border-slate-100';
export function Status({value}:{value:string}) {const color=['CONFIRMED','COMPLETED','ACTIVE','APPROVED','ACCEPTED','FULFILLED','PUBLISHED','NOT_REQUIRED'].includes(value)?'bg-emerald-50 text-emerald-800':['CANCELLED','WITHDRAWN','SUSPENDED','EXPIRED','REJECTED','REFUND_DUE'].includes(value)?'bg-red-50 text-red-700':'bg-amber-50 text-amber-800';return <span className={`inline-flex rounded-lg px-2 py-1 text-xs font-semibold ${color}`}>{label(value)}</span>;}
export function ResourceState({loading,error,retry,children}:{loading:boolean;error:string;retry:()=>void;children:ReactNode}) {
  if(loading)return <div className={`${panel} py-12 text-center text-slate-500`} role="status"><RefreshCw className="mx-auto mb-3 h-5 w-5 animate-spin"/>Loading current records…</div>;
  if(error)return <div className={`${panel} border-red-200`} role="alert"><div className="mb-3 flex items-center gap-2 text-red-700"><AlertCircle className="h-5 w-5"/>{error}</div><Button variant="outline" onClick={retry}>Try again</Button></div>;
  return <>{children}</>;
}
export function Empty({title,children}:{title:string;children?:ReactNode}){return <div className={`${panel} py-12 text-center`}><h2 className="mb-2 text-lg font-semibold text-navy-900">{title}</h2><div className="mx-auto max-w-lg text-sm text-slate-500">{children}</div></div>;}
export function Notice({children}:{children:ReactNode}){return <div className="my-4 rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">{children}</div>;}
export function Metric({title,value,caption}:{title:string;value:ReactNode;caption?:string}){return <div className={panel}><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p><p className="my-2 text-2xl font-bold text-navy-900">{value}</p>{caption&&<p className="text-xs text-slate-500">{caption}</p>}</div>;}
export interface Field {visibleWhen?:{key:string;values:(string|boolean)[]};key:string;label:string;type?:'text'|'number'|'datetime-local'|'textarea'|'checkbox'|'select';required?:boolean;hint?:string;min?:number;max?:number;step?:number;options?:{value:string;label:string}[]}
export type Values=Record<string,string|number|boolean>;
export interface Dialog {title:string;subtitle?:string;fields:Field[];initial:Values;submitLabel?:string;save:(v:Values)=>Promise<boolean>}
export function FormDialog({dialog,onClose,busy}:{dialog:Dialog;onClose:()=>void;busy:boolean}) {
  const [values,setValues]=useState(dialog.initial);const [localError,setLocalError]=useState('');
  const fieldClass='mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-100';
  return <Modal isOpen onClose={()=>{if(!busy)onClose();}} title={dialog.title} subtitle={dialog.subtitle??'All times are displayed in Asia/Bahrain.'} size="lg"><form onSubmit={async e=>{e.preventDefault();setLocalError('');try{if(await dialog.save(values))onClose();}catch(err){setLocalError(err instanceof Error?err.message:'Invalid form');}}}>
    <div className="grid gap-4 sm:grid-cols-2">{dialog.fields.filter(f=>!f.visibleWhen||f.visibleWhen.values.includes(values[f.visibleWhen.key] as string|boolean)).map(f=><label key={f.key} className={`block text-sm font-medium text-slate-700 ${f.type==='textarea'||f.type==='checkbox'?'sm:col-span-2':''}`}>
      {f.type==='checkbox'?<span className="flex items-start gap-3 rounded-xl border border-slate-200 p-3"><input type="checkbox" checked={Boolean(values[f.key])} required={f.required} disabled={busy} onChange={e=>setValues(v=>({...v,[f.key]:e.target.checked}))} className="mt-1 accent-amber-500"/>{f.label}</span>:<>{f.label}{f.required&&<span className="text-red-600"> *</span>}{f.type==='textarea'?<textarea maxLength={12000} rows={4} className={fieldClass} value={String(values[f.key]??'')} required={f.required} disabled={busy} onChange={e=>setValues(v=>({...v,[f.key]:e.target.value}))}/>:f.type==='select'?<select className={fieldClass} value={String(values[f.key]??'')} required={f.required} disabled={busy} onChange={e=>setValues(v=>({...v,[f.key]:e.target.value}))}><option value="">Select…</option>{f.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:<input className={fieldClass} type={f.type??'text'} value={String(values[f.key]??'')} required={f.required} disabled={busy} min={f.min} max={f.max} step={f.step} maxLength={f.type==='text'||!f.type?12000:undefined} onChange={e=>setValues(v=>({...v,[f.key]:f.type==='number'?(e.target.value===''?'':Number(e.target.value)):e.target.value}))}/>}</>}
      {f.hint&&<span className="mt-1 block text-xs font-normal leading-relaxed text-slate-500">{f.hint}</span>}
    </label>)}</div>{localError&&<p className="mt-4 text-sm text-red-700" role="alert">{localError}</p>}
    <div className="mt-6 flex justify-end gap-3"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>{dialog.submitLabel??'Save changes'}</Button></div>
  </form></Modal>;
}
