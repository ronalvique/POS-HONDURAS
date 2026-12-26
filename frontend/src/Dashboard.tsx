import {useEffect,useState} from 'react';
import {ContactRound,Package,RefreshCw,ShoppingCart,Wallet} from 'lucide-react';
import './dashboard.css';

type Summary={salesTodayCount:number;salesTodayTotal:number;salesMonthCount:number;salesMonthTotal:number;averageTicketToday:number;activeCustomers?:number;wholesaleCustomers?:number;activeProducts?:number;openShifts?:number};
const money=(amount:number)=>`L ${Number(amount||0).toLocaleString('es-HN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;

export default function Dashboard(){
 const[data,setData]=useState<Summary|null>(null),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
 const refresh=async(manual=false)=>{
  if(manual)setRefreshing(true);else setLoading(true);
  setError('');
  try{const response=await fetch('/api/summary');const result=await response.json();if(!response.ok)throw Error(result.error||'No se pudo cargar el resumen');setData(result)}
  catch(problem){setError(String(problem))}finally{setLoading(false);setRefreshing(false)}
 };
 useEffect(()=>{void refresh()},[]);
 return <section className="dashboard">
  <div className="dashboard-toolbar"><div><h2>Resumen general</h2><p>Actividad de tus sucursales autorizadas.</p></div><button type="button" disabled={loading||refreshing} onClick={()=>void refresh(true)}><RefreshCw size={16}/>{refreshing?'Actualizando...':'Actualizar'}</button></div>
  {error&&<div className="dashboard-error" role="alert">{error}</div>}
  {loading&&!data?<div className="dashboard-loading" role="status">Cargando resumen...</div>:data&&<>
   <section className="dashboard-section"><h3>Ventas</h3><div className="dashboard-metrics">
    <article className="dashboard-metric dashboard-metric-primary"><span><ShoppingCart size={17}/>Ventas de hoy</span><strong>{money(data.salesTodayTotal)}</strong><small>{data.salesTodayCount} transacciones</small></article>
    <article className="dashboard-metric"><span>Transacciones del mes</span><strong>{data.salesMonthCount.toLocaleString('es-HN')}</strong><small>Total vendido: {money(data.salesMonthTotal)}</small></article>
    <article className="dashboard-metric"><span>Ticket promedio hoy</span><strong>{money(data.averageTicketToday)}</strong><small>Por venta registrada</small></article>
   </div></section>
   {(data.activeCustomers!==undefined||data.activeProducts!==undefined||data.openShifts!==undefined)&&<section className="dashboard-section"><h3>Operación</h3><div className="dashboard-metrics">
    {data.activeCustomers!==undefined&&<article className="dashboard-metric"><span><ContactRound size={17}/>Clientes activos</span><strong>{data.activeCustomers.toLocaleString('es-HN')}</strong><small>{(data.wholesaleCustomers||0).toLocaleString('es-HN')} mayoristas</small></article>}
    {data.activeProducts!==undefined&&<article className="dashboard-metric"><span><Package size={17}/>Productos activos</span><strong>{data.activeProducts.toLocaleString('es-HN')}</strong><small>Disponibles en sucursales autorizadas</small></article>}
    {data.openShifts!==undefined&&<article className="dashboard-metric"><span><Wallet size={17}/>Cajas abiertas</span><strong>{data.openShifts.toLocaleString('es-HN')}</strong><small>Turnos en curso</small></article>}
   </div></section>}
  </>}
 </section>;
}
