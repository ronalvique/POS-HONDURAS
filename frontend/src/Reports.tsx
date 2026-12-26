import {useEffect,useState} from 'react';
import {BarChart3,Package,RefreshCw,ShoppingCart} from 'lucide-react';
import './reports.css';

type ReportTab='sales'|'zero-stock'|'in-stock';
type Sale={id:number;createdAt:string;total:number;branchName:string;registerName:string;cashier:string;customer:string;payment:string};
type SalesReport={date:string;transactions:number;total:number;sales:Sale[]};
type StockItem={branchName:string;productId:number;sku:string;name:string;unit:string;quantity:number};
type InventoryReport={stock:string;count:number;items:StockItem[]};
const today=()=>{const date=new Date();return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`};
const money=(amount:number)=>`L ${Number(amount||0).toLocaleString('es-HN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;

export default function Reports({permissions}:{permissions:string[]}){
 const canSeeSales=permissions.includes('sales.create'),canSeeInventory=permissions.includes('products.read');
 const initialTab:ReportTab=canSeeSales?'sales':'zero-stock';
 const[tab,setTab]=useState<ReportTab>(initialTab),[date,setDate]=useState(today),[sales,setSales]=useState<SalesReport|null>(null),[inventory,setInventory]=useState<InventoryReport|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const load=async()=>{
  setLoading(true);setError('');
  try{
   const path=tab==='sales'?`/api/reports/daily-sales?date=${encodeURIComponent(date)}`:`/api/reports/inventory?stock=${tab==='zero-stock'?'zero':'available'}`;
   const response=await fetch(path),result=await response.json();
   if(!response.ok)throw Error(result.error||'No se pudo cargar el reporte');
   if(tab==='sales')setSales(result as SalesReport);else setInventory(result as InventoryReport);
  }catch(problem){setError(String(problem))}finally{setLoading(false)}
 };
 useEffect(()=>{void load()},[tab,date]);
 const tabButton=(key:ReportTab,label:string)=> <button type="button" key={key} className={tab===key?'selected':''} aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}</button>;
 return <section className="reports-page">
  <div className="reports-header"><div><h2>Reportes</h2><p>Consulta ventas e inventario de las sucursales a las que tienes acceso.</p></div><button type="button" aria-label="Actualizar reporte" title="Actualizar reporte" disabled={loading} onClick={()=>void load()}><RefreshCw size={17}/></button></div>
  <div className="reports-tabs" role="group" aria-label="Tipo de reporte">{canSeeSales&&tabButton('sales','Ventas diarias')}{canSeeInventory&&<>{tabButton('zero-stock','Productos sin stock')}{tabButton('in-stock','Productos con stock')}</>}</div>
  {error&&<div className="reports-error" role="alert">{error}</div>}
  {tab==='sales'&&canSeeSales&&<>
   <div className="reports-filter"><label>Fecha del reporte<input type="date" value={date} max={today()} onChange={event=>setDate(event.target.value)}/></label></div>
   {sales&&<div className="reports-summary"><div><span><ShoppingCart size={16}/>Ventas del día</span><strong>{money(sales.total)}</strong></div><div><span>Transacciones</span><strong>{sales.transactions.toLocaleString('es-HN')}</strong></div><div><span>Ticket promedio</span><strong>{money(sales.transactions?sales.total/sales.transactions:0)}</strong></div></div>}
   <div className="reports-table-wrap"><table><thead><tr><th>Hora</th><th>Sucursal / caja</th><th>Cliente</th><th>Atendió</th><th>Pago</th><th>Total</th></tr></thead><tbody>{sales?.sales.map(sale=><tr key={sale.id}><td>#{sale.id} · {new Date(sale.createdAt).toLocaleTimeString('es-HN',{hour:'2-digit',minute:'2-digit'})}</td><td>{sale.branchName}<small>{sale.registerName}</small></td><td>{sale.customer}</td><td>{sale.cashier}</td><td>{sale.payment||'—'}</td><td>{money(sale.total)}</td></tr>)}{!loading&&sales?.sales.length===0&&<tr><td colSpan={6} className="reports-empty">No hay ventas para esta fecha.</td></tr>}{loading&&!sales&&<tr><td colSpan={6} className="reports-empty">Cargando ventas...</td></tr>}</tbody></table></div>
  </>}
  {(tab==='zero-stock'||tab==='in-stock')&&canSeeInventory&&<>
   {inventory&&<div className="reports-stock-heading"><div><Package size={17}/><b>{tab==='zero-stock'?'Productos sin existencias':'Productos con existencias'}</b></div><span>{inventory.count} registros</span></div>}
   <div className="reports-table-wrap"><table><thead><tr><th>Sucursal</th><th>SKU</th><th>Producto</th><th>Unidad</th><th className="reports-quantity">Existencia</th></tr></thead><tbody>{inventory?.items.map(item=><tr key={`${item.branchName}-${item.productId}`}><td>{item.branchName}</td><td>{item.sku}</td><td>{item.name}</td><td>{item.unit||'—'}</td><td className="reports-quantity">{item.quantity.toLocaleString('es-HN',{maximumFractionDigits:3})}</td></tr>)}{!loading&&inventory?.items.length===0&&<tr><td colSpan={5} className="reports-empty">{tab==='zero-stock'?'No hay productos sin stock.':'No hay productos con existencias.'}</td></tr>}{loading&&!inventory&&<tr><td colSpan={5} className="reports-empty">Cargando inventario...</td></tr>}</tbody></table></div>
  </>}
  {!canSeeSales&&!canSeeInventory&&<div className="reports-empty">Tu usuario no tiene permisos para consultar reportes.</div>}
 </section>;
}
