import {useEffect,useState} from 'react';
import {Save,Warehouse} from 'lucide-react';
import './inventory-settings.css';

async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

export default function InventorySettings(){
 const[enabled,setEnabled]=useState(true),[paperSize,setPaperSize]=useState('LETTER'),[requireCustomer,setRequireCustomer]=useState(false),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[savingPaper,setSavingPaper]=useState(false),[savingCustomer,setSavingCustomer]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{Promise.all([api<{inventoryTracking:boolean;invoicePaperSize:string}>('catalog/settings'),api<{requireCustomer:boolean}>('catalog/customer-settings')]).then(([settings,salesSettings])=>{setEnabled(settings.inventoryTracking);setPaperSize(settings.invoicePaperSize);setRequireCustomer(salesSettings.requireCustomer)}).catch(problem=>setError(String(problem))).finally(()=>setLoading(false))},[]);
 const save=async()=>{
  setSaving(true);setError('');setNotice('');
  try{await api('catalog/settings','PUT',{inventoryTracking:enabled});setNotice(enabled?'Control de existencias activado en todo el sistema.':'Control de existencias desactivado en todo el sistema.')}
  catch(problem){setError(String(problem))}finally{setSaving(false)}
 };
 const savePaperSize=async()=>{
  setSavingPaper(true);setError('');setNotice('');
  try{await api('catalog/settings','PUT',{invoicePaperSize:paperSize});setNotice('Tamaño de papel guardado.')}
  catch(problem){setError(String(problem))}finally{setSavingPaper(false)}
 };
 const saveCustomerSetting=async()=>{
  setSavingCustomer(true);setError('');setNotice('');
  try{await api('catalog/customer-settings','PUT',{requireCustomer});setNotice(requireCustomer?'Se solicitará un cliente antes de registrar cada venta.':'El cliente será opcional en las ventas.')}
  catch(problem){setError(String(problem))}finally{setSavingCustomer(false)}
 };
 return <section className="inventory-settings">
  {error&&<div role="alert" className="inventory-settings-error">{error}</div>}{notice&&<div role="status" className="inventory-settings-notice">{notice}</div>}
  <div className="inventory-settings-panel"><div className="inventory-settings-heading"><span><Warehouse size={20}/></span><div><h2>Control global de existencias</h2><p>Define si el sistema llevará inventario para los productos en todas las sucursales.</p></div></div>
   <label className="inventory-toggle"><input type="checkbox" checked={enabled} disabled={loading||saving} onChange={event=>setEnabled(event.target.checked)}/><span>{enabled?'Control activo':'Control inactivo'}</span></label>
    <p className="inventory-settings-detail">{enabled?'Al crear un producto se solicitará su existencia inicial en la sucursal seleccionada. Las ventas descontarán unidades y se validará que haya stock disponible. Antes de activar, registra las existencias de productos que ya estaban creados.':'No se solicitarán cantidades iniciales ni se descontarán unidades en las ventas. El inventario existente se conservará, pero no se actualizará mientras esta opción esté desactivada.'}</p>
   <button type="button" className="inventory-settings-save" disabled={loading||saving} onClick={()=>void save()}><Save size={16}/>{saving?'Guardando...':'Guardar configuración'}</button>
  </div>
  <div className="inventory-settings-panel"><div className="inventory-settings-heading"><span><Save size={20}/></span><div><h2>Cliente en ventas</h2><p>Define si el POS debe solicitar un cliente antes de registrar cada venta.</p></div></div>
   <label className="inventory-toggle"><input type="checkbox" checked={requireCustomer} disabled={loading||savingCustomer} onChange={event=>setRequireCustomer(event.target.checked)}/><span>{requireCustomer?'Cliente obligatorio':'Cliente opcional'}</span></label>
   <p className="inventory-settings-detail">{requireCustomer?'La venta requiere un cliente guardado o un nombre temporal.':'Se podrá seleccionar un cliente, escribir un nombre temporal o continuar sin cliente.'}</p>
   <button type="button" className="inventory-settings-save" disabled={loading||savingCustomer} onClick={()=>void saveCustomerSetting()}><Save size={16}/>{savingCustomer?'Guardando...':'Guardar configuración de cliente'}</button>
  </div>
    <div className="inventory-settings-panel"><div className="inventory-settings-heading"><span><Save size={20}/></span><div><h2>Impresión de comprobante</h2><p>Selecciona el papel que utiliza la impresora de este POS.</p></div></div>
     <label className="inventory-paper-select">Tamaño de papel<select value={paperSize} disabled={loading||savingPaper} onChange={event=>setPaperSize(event.target.value)}><option value="LETTER">Hoja carta · 8.5 × 11 pulgadas</option><option value="THERMAL_58">Papel térmico · 58 mm</option><option value="THERMAL_80">Papel térmico · 80 mm</option></select></label>
    <p className="inventory-settings-detail">El comprobante de venta se ajustará automáticamente al papel seleccionado al imprimir.</p>
     <button type="button" className="inventory-settings-save" disabled={loading||savingPaper} onClick={()=>void savePaperSize()}><Save size={16}/>{savingPaper?'Guardando...':'Guardar formato de impresión'}</button>
    </div>
 </section>;
}
