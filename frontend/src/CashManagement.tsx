import {useEffect,useState} from 'react';
import {RefreshCw,Wallet} from 'lucide-react';
import './cash.css';

type Location={companyId:number;companyName:string;branchId:number;branchName:string;registerId:number;registerName:string};
type Shift={open:boolean;id?:number;openingAmount?:number;openedAt?:string;cashSales?:number;cardSales?:number;expectedCash?:number};

async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

const money=(value:number)=>`L ${value.toFixed(2)}`;

export default function CashManagement(){
 const[locations,setLocations]=useState<Location[]>([]),[selected,setSelected]=useState('');
 const[shift,setShift]=useState<Shift>({open:false}),[amount,setAmount]=useState('0'),[cardAmount,setCardAmount]=useState('0');
 const[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const location=locations.find(item=>String(item.registerId)===selected);
 const refresh=async(current=location)=>{
  if(!current)return;
  try{setShift(await api<Shift>(`pos/shifts?branchId=${current.branchId}&registerId=${current.registerId}`));setError('')}
  catch(problem){setError(String(problem))}
 };
 useEffect(()=>{api<Location[]>('pos/locations').then(list=>{setLocations(list);if(list.length)setSelected(String(list[0].registerId))}).catch(problem=>setError(String(problem)))},[]);
 useEffect(()=>{if(location){setAmount('0');setNotice('');void refresh(location)}},[selected,locations]);
 useEffect(()=>{setCardAmount(shift.open?(shift.cardSales||0).toFixed(2):'0')},[shift.id,shift.open]);
 useEffect(()=>{
  if(!location)return;
  const events=new EventSource('/api/events?branchId='+location.branchId);
  events.addEventListener('update',()=>void refresh(location));
  return()=>events.close();
 },[selected,locations]);
 const submit=async()=>{
  if(!location)return;
    const value=Number(amount),cardValue=Number(cardAmount);
    if(!Number.isFinite(value)||value<0||!Number.isFinite(cardValue)||cardValue<0){setError('Ingresa importes válidos para efectivo y tarjeta');return}
  setBusy(true);setError('');setNotice('');
  try{
    const result=await api<{expectedCash:number;countedAmount:number;variance:number;expectedCard:number;countedCardAmount:number;cardVariance:number}>(`pos/shifts/${shift.open?'close':'open'}`,'POST',{branchId:location.branchId,registerId:location.registerId,amount:value,cardAmount:cardValue});
    if(shift.open)setNotice(`Cierre guardado. Efectivo: diferencia ${money(result.variance)}. Tarjeta: reportado ${money(result.countedCardAmount)}, registrado ${money(result.expectedCard)}, diferencia ${money(result.cardVariance)}.`);
   else setNotice('Caja aperturada. El turno ya puede recibir ventas.');
   setAmount('0');await refresh(location);
  }catch(problem){setError(String(problem))}finally{setBusy(false)}
 };
 const difference=shift.open?Number(amount||0)-Number(shift.expectedCash||0):0;
 const cardDifference=shift.open?Number(cardAmount||0)-Number(shift.cardSales||0):0;
 return <div className="cash-page">
  <div className="cash-toolbar"><label>Empresa / sucursal / caja<select value={selected} onChange={event=>setSelected(event.target.value)}><option value="">Seleccionar caja</option>{locations.map(item=><option key={item.registerId} value={item.registerId}>{item.companyName} · {item.branchName} · {item.registerName}</option>)}</select></label><button type="button" title="Actualizar caja" aria-label="Actualizar caja" onClick={()=>void refresh()}><RefreshCw size={17}/></button></div>
  {error&&<div className="cash-message cash-error" role="alert">{error}</div>}{notice&&<div className="cash-message cash-notice" role="status">{notice}</div>}
  {!location?<div className="cash-empty">No tienes cajas autorizadas para administrar.</div>:<>
   <section className="cash-status"><div className="cash-status-title"><span className={shift.open?'cash-light is-open':'cash-light'}/><div><small>ESTADO DEL TURNO</small><h2>{shift.open?'Caja abierta':'Caja cerrada'}</h2>{shift.open&&<p>Turno #{shift.id}{shift.openedAt?` · Apertura ${new Date(shift.openedAt).toLocaleString()}`:''}</p>}</div></div>
    <div className="cash-register-name"><Wallet size={18}/><span>{location.branchName}<b>{location.registerName}</b></span></div>
   </section>
   {shift.open?<>
    <section className="cash-totals" aria-label="Resumen del turno"><div><small>FONDO INICIAL</small><strong>{money(shift.openingAmount||0)}</strong></div><div><small>VENTAS EN EFECTIVO</small><strong>{money(shift.cashSales||0)}</strong></div><div><small>VENTAS CON TARJETA</small><strong>{money(shift.cardSales||0)}</strong></div><div className="cash-expected"><small>EFECTIVO ESPERADO</small><strong>{money(shift.expectedCash||0)}</strong></div></section>
    <section className="cash-count" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))'}}><div style={{gridColumn:'1 / -1'}}><h3>Cerrar turno</h3><p>Ingresa el efectivo contado y el total reportado por el terminal físico. Se comparan por separado con las ventas registradas.</p></div><label>Efectivo contado<input type="number" min="0" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)}/></label><div className={difference<0?'cash-difference is-short':difference>0?'cash-difference is-over':'cash-difference'}><small>{difference<0?'FALTANTE EFECTIVO':difference>0?'SOBRANTE EFECTIVO':'DIFERENCIA EFECTIVO'}</small><strong>{money(Math.abs(difference))}</strong></div><label>Total tarjeta según terminal<input type="number" min="0" step="0.01" value={cardAmount} onChange={event=>setCardAmount(event.target.value)}/></label><div className={cardDifference<0?'cash-difference is-short':cardDifference>0?'cash-difference is-over':'cash-difference'}><small>{cardDifference<0?'FALTANTE TARJETA':cardDifference>0?'SOBRANTE TARJETA':'DIFERENCIA TARJETA'}</small><strong>{money(Math.abs(cardDifference))}</strong></div><button type="button" disabled={busy} onClick={()=>void submit()}>{busy?'Guardando...':'Cerrar caja'}</button></section>
   </>:<section className="cash-count cash-open-form"><div><h3>Aperturar caja</h3><p>Registra el fondo inicial disponible para dar cambio. Al cerrar se comparará con efectivo de ventas y efectivo contado.</p></div><label>Fondo inicial<input type="number" min="0" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)}/></label><button type="button" disabled={busy} onClick={()=>void submit()}>{busy?'Guardando...':'Aperturar caja'}</button></section>}
  </>}
 </div>;
}
