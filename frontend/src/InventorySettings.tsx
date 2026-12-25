import {useEffect,useState} from 'react';
import {Printer,Save,Warehouse} from 'lucide-react';
import './inventory-settings.css';

async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

type BranchCAI={branchId:number;branchName:string;companyName:string;configured:boolean;caiEnabled:boolean;caiCode:string;caiExpirationDate:string;caiDocumentType:string;caiEstablishment:string;caiEmissionPoint:string;caiRangeStart:string;caiRangeEnd:string};
const emptyCAI={caiCode:'',caiExpirationDate:'',caiDocumentType:'FACTURA',caiEstablishment:'',caiEmissionPoint:'',caiRangeStart:'',caiRangeEnd:''};

export default function InventorySettings(){
 const[enabled,setEnabled]=useState(true),[paperSize,setPaperSize]=useState('LETTER'),[requireCustomer,setRequireCustomer]=useState(false),[caiBranches,setCaiBranches]=useState<BranchCAI[]>([]),[selectedBranchId,setSelectedBranchId]=useState(0),[caiEnabled,setCaiEnabled]=useState(false),[cai,setCai]=useState({...emptyCAI}),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[savingPaper,setSavingPaper]=useState(false),[savingCustomer,setSavingCustomer]=useState(false),[savingCAI,setSavingCAI]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{Promise.all([api<{inventoryTracking:boolean;invoicePaperSize:string}>('catalog/settings'),api<{requireCustomer:boolean}>('catalog/customer-settings'),api<BranchCAI[]>('catalog/cai-settings')]).then(([settings,salesSettings,branches])=>{setEnabled(settings.inventoryTracking);setPaperSize(settings.invoicePaperSize);setRequireCustomer(salesSettings.requireCustomer);setCaiBranches(branches);if(branches.length){setSelectedBranchId(branches[0].branchId);setCaiEnabled(branches[0].caiEnabled);setCai({caiCode:branches[0].caiCode,caiExpirationDate:branches[0].caiExpirationDate,caiDocumentType:branches[0].caiDocumentType,caiEstablishment:branches[0].caiEstablishment,caiEmissionPoint:branches[0].caiEmissionPoint,caiRangeStart:branches[0].caiRangeStart,caiRangeEnd:branches[0].caiRangeEnd})}}).catch(problem=>setError(String(problem))).finally(()=>setLoading(false))},[]);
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
 const saveCAI=async()=>{
  if(!selectedBranchId){setError('No hay una sucursal seleccionada.');return}
  if(caiEnabled&&Object.values(cai).some(value=>!value.trim())){setError('Completa todos los datos requeridos del CAI.');return}
  setSavingCAI(true);setError('');setNotice('');
  try{await api(`catalog/branches/${selectedBranchId}/cai-settings`,'PUT',{caiEnabled,...cai});const branches=await api<BranchCAI[]>('catalog/cai-settings');setCaiBranches(branches);setNotice(caiEnabled?'CAI guardado para esta sucursal.':'Se guardó que el CAI no aplica en esta sucursal.')}
  catch(problem){setError(String(problem))}finally{setSavingCAI(false)}
 };
 const selectBranch=(branch:BranchCAI)=>{setSelectedBranchId(branch.branchId);setCaiEnabled(branch.caiEnabled);setCai({caiCode:branch.caiCode,caiExpirationDate:branch.caiExpirationDate,caiDocumentType:branch.caiDocumentType,caiEstablishment:branch.caiEstablishment,caiEmissionPoint:branch.caiEmissionPoint,caiRangeStart:branch.caiRangeStart,caiRangeEnd:branch.caiRangeEnd});setError('');setNotice('')};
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
    <div className="inventory-settings-panel"><div className="inventory-settings-heading"><span><Printer size={20}/></span><div><h2>Impresión de factura</h2><p>Selecciona el formato que se utilizará al preparar el diseño de impresión.</p></div></div>
     <label className="inventory-paper-select">Tamaño de papel<select value={paperSize} disabled={loading||savingPaper} onChange={event=>setPaperSize(event.target.value)}><option value="LETTER">Hoja carta · 8.5 × 11 pulgadas</option><option value="THERMAL_58">Papel térmico · 58 mm</option><option value="THERMAL_80">Papel térmico · 80 mm</option></select></label>
     <p className="inventory-settings-detail">Este ajuste guarda el tamaño preferido. El POS todavía no genera ni imprime facturas; al implementar esa función se aplicará el formato elegido.</p>
     <button type="button" className="inventory-settings-save" disabled={loading||savingPaper} onClick={()=>void savePaperSize()}><Save size={16}/>{savingPaper?'Guardando...':'Guardar formato de impresión'}</button>
    </div>
    <div className="inventory-settings-panel"><div className="inventory-settings-heading"><span><Save size={20}/></span><div><h2>Configuración del CAI por sucursal</h2><p>Revisa cuáles sucursales tienen autorización registrada y configura cada una por separado.</p></div></div>
     <div className="inventory-branch-table-wrap"><table className="inventory-branch-table"><thead><tr><th>Empresa</th><th>Sucursal</th><th>Estado CAI</th><th></th></tr></thead><tbody>{caiBranches.map(branch=><tr key={branch.branchId} className={selectedBranchId===branch.branchId?'selected':''}><td>{branch.companyName}</td><td>{branch.branchName}</td><td><span className={branch.configured?(branch.caiEnabled?'cai-status configured':'cai-status not-applicable'):'cai-status pending'}>{branch.configured?(branch.caiEnabled?'Configurado':'No aplica'):'Sin configurar'}</span></td><td><button type="button" disabled={savingCAI} onClick={()=>selectBranch(branch)}>{selectedBranchId===branch.branchId?'Seleccionada':'Configurar'}</button></td></tr>)}{!caiBranches.length&&<tr><td colSpan={4}>{loading?'Cargando sucursales...':'No hay sucursales activas asignadas a tu usuario.'}</td></tr>}</tbody></table></div>
     {selectedBranchId>0&&<><h3 className="inventory-selected-branch">{caiBranches.find(branch=>branch.branchId===selectedBranchId)?.companyName} · {caiBranches.find(branch=>branch.branchId===selectedBranchId)?.branchName}</h3>
      <fieldset className="inventory-cai-choice" disabled={loading||savingCAI}><legend>¿Aplica CAI en esta sucursal?</legend><label><input type="radio" name="caiEnabled" checked={caiEnabled} onChange={()=>setCaiEnabled(true)}/> Sí, aplica</label><label><input type="radio" name="caiEnabled" checked={!caiEnabled} onChange={()=>setCaiEnabled(false)}/> No aplica</label></fieldset>
      {caiEnabled&&<div className="inventory-cai-grid"><label>CAI<input required maxLength={80} value={cai.caiCode} onChange={event=>setCai(current=>({...current,caiCode:event.target.value}))}/></label><label>Fecha límite de emisión<input required type="date" value={cai.caiExpirationDate} onChange={event=>setCai(current=>({...current,caiExpirationDate:event.target.value}))}/></label><label>Tipo de documento<select required value={cai.caiDocumentType} onChange={event=>setCai(current=>({...current,caiDocumentType:event.target.value}))}><option value="FACTURA">Factura</option></select></label><label>Establecimiento<input required maxLength={30} value={cai.caiEstablishment} onChange={event=>setCai(current=>({...current,caiEstablishment:event.target.value}))} placeholder="Código autorizado"/></label><label>Punto de emisión<input required maxLength={30} value={cai.caiEmissionPoint} onChange={event=>setCai(current=>({...current,caiEmissionPoint:event.target.value}))} placeholder="Código autorizado"/></label><label>Rango autorizado desde<input required maxLength={80} value={cai.caiRangeStart} onChange={event=>setCai(current=>({...current,caiRangeStart:event.target.value}))} placeholder="Correlativo inicial"/></label><label>Rango autorizado hasta<input required maxLength={80} value={cai.caiRangeEnd} onChange={event=>setCai(current=>({...current,caiRangeEnd:event.target.value}))} placeholder="Correlativo final"/></label></div>}
      <p className="inventory-settings-detail">Esta configuración es exclusiva de la sucursal. Guardarla no activa todavía facturación fiscal ni asigna correlativos.</p><button type="button" className="inventory-settings-save" disabled={loading||savingCAI} onClick={()=>void saveCAI()}><Save size={16}/>{savingCAI?'Guardando...':'Guardar CAI de esta sucursal'}</button></>}
    </div>
 </section>;
}
