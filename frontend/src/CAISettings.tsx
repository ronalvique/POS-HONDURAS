import {useEffect,useState} from 'react';
import {Save,ShieldCheck} from 'lucide-react';
import './inventory-settings.css';

async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

type BranchCAI={branchId:number;branchName:string;companyName:string;configured:boolean;caiEnabled:boolean;caiCode:string;caiExpirationDate:string;caiDocumentType:string;caiEstablishment:string;caiEmissionPoint:string;caiRangeStart:string;caiRangeEnd:string};
type CAIForm={caiCode:string;caiExpirationDate:string;caiDocumentType:string;caiEstablishment:string;caiEmissionPoint:string;caiRangeStart:string;caiRangeEnd:string};
const emptyCAI:CAIForm={caiCode:'',caiExpirationDate:'',caiDocumentType:'FACTURA',caiEstablishment:'',caiEmissionPoint:'',caiRangeStart:'',caiRangeEnd:''};
const formFromBranch=(branch:BranchCAI):CAIForm=>({caiCode:branch.caiCode,caiExpirationDate:branch.caiExpirationDate,caiDocumentType:branch.caiDocumentType,caiEstablishment:branch.caiEstablishment,caiEmissionPoint:branch.caiEmissionPoint,caiRangeStart:branch.caiRangeStart,caiRangeEnd:branch.caiRangeEnd});

export default function CAISettings(){
 const[branches,setBranches]=useState<BranchCAI[]>([]),[selectedId,setSelectedId]=useState(0),[enabled,setEnabled]=useState(false),[form,setForm]=useState<CAIForm>(emptyCAI),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const refresh=async()=>{
  const list=await api<BranchCAI[]>('catalog/cai-settings');setBranches(list);
  if(list.length){const selected=list.find(branch=>branch.branchId===selectedId)||list[0];setSelectedId(selected.branchId);setEnabled(selected.caiEnabled);setForm(formFromBranch(selected))}
 };
 useEffect(()=>{void refresh().catch(problem=>setError(String(problem))).finally(()=>setLoading(false))},[]);
 const selectBranch=(branch:BranchCAI)=>{setSelectedId(branch.branchId);setEnabled(branch.caiEnabled);setForm(formFromBranch(branch));setError('');setNotice('')};
 const save=async()=>{
  if(!selectedId){setError('No hay una sucursal seleccionada.');return}
  if(enabled&&Object.values(form).some(value=>!value.trim())){setError('Completa todos los datos requeridos del CAI.');return}
  setSaving(true);setError('');setNotice('');
  try{await api(`catalog/branches/${selectedId}/cai-settings`,'PUT',{caiEnabled:enabled,...form});await refresh();setNotice(enabled?'CAI guardado para esta sucursal.':'Se guardó que el CAI no aplica en esta sucursal.')}
  catch(problem){setError(String(problem))}finally{setSaving(false)}
 };
 return <section className="inventory-settings">
  {error&&<div role="alert" className="inventory-settings-error">{error}</div>}{notice&&<div role="status" className="inventory-settings-notice">{notice}</div>}
  <div className="inventory-settings-panel"><div className="inventory-settings-heading"><span><ShieldCheck size={20}/></span><div><h2>CAI por sucursal</h2><p>Configura la autorización fiscal y el rango de documentos para cada sucursal.</p></div></div>
   <div className="inventory-branch-table-wrap"><table className="inventory-branch-table"><thead><tr><th>Empresa</th><th>Sucursal</th><th>Estado CAI</th><th></th></tr></thead><tbody>{branches.map(branch=><tr key={branch.branchId} className={selectedId===branch.branchId?'selected':''}><td>{branch.companyName}</td><td>{branch.branchName}</td><td><span className={branch.configured?(branch.caiEnabled?'cai-status configured':'cai-status not-applicable'):'cai-status pending'}>{branch.configured?(branch.caiEnabled?'Configurado':'No aplica'):'Sin configurar'}</span></td><td><button type="button" disabled={saving} onClick={()=>selectBranch(branch)}>{selectedId===branch.branchId?'Seleccionada':'Configurar'}</button></td></tr>)}{!branches.length&&<tr><td colSpan={4}>{loading?'Cargando sucursales...':'No hay sucursales activas asignadas a tu usuario.'}</td></tr>}</tbody></table></div>
   {selectedId>0&&<><h3 className="inventory-selected-branch">{branches.find(branch=>branch.branchId===selectedId)?.companyName} · {branches.find(branch=>branch.branchId===selectedId)?.branchName}</h3>
    <fieldset className="inventory-cai-choice" disabled={loading||saving}><legend>¿Aplica CAI en esta sucursal?</legend><label><input type="radio" name="caiEnabled" checked={enabled} onChange={()=>setEnabled(true)}/> Sí, aplica</label><label><input type="radio" name="caiEnabled" checked={!enabled} onChange={()=>setEnabled(false)}/> No aplica</label></fieldset>
    {enabled&&<div className="inventory-cai-grid"><label>CAI<input required maxLength={80} value={form.caiCode} onChange={event=>setForm(current=>({...current,caiCode:event.target.value}))}/></label><label>Fecha límite de emisión<input required type="date" value={form.caiExpirationDate} onChange={event=>setForm(current=>({...current,caiExpirationDate:event.target.value}))}/></label><label>Tipo de documento<select required value={form.caiDocumentType} onChange={event=>setForm(current=>({...current,caiDocumentType:event.target.value}))}><option value="FACTURA">Factura</option></select></label><label>Establecimiento<input required maxLength={30} value={form.caiEstablishment} onChange={event=>setForm(current=>({...current,caiEstablishment:event.target.value}))} placeholder="Código autorizado"/></label><label>Punto de emisión<input required maxLength={30} value={form.caiEmissionPoint} onChange={event=>setForm(current=>({...current,caiEmissionPoint:event.target.value}))} placeholder="Código autorizado"/></label><label>Rango autorizado desde<input required maxLength={80} value={form.caiRangeStart} onChange={event=>setForm(current=>({...current,caiRangeStart:event.target.value}))} placeholder="Correlativo inicial"/></label><label>Rango autorizado hasta<input required maxLength={80} value={form.caiRangeEnd} onChange={event=>setForm(current=>({...current,caiRangeEnd:event.target.value}))} placeholder="Correlativo final"/></label></div>}
        <p className="inventory-settings-detail">Esta configuración es exclusiva de la sucursal. Guardarla no activa todavía facturación fiscal ni asigna correlativos.</p><button type="button" className="inventory-settings-save" disabled={loading||saving} onClick={()=>void save()}><Save size={16}/>{saving?'Guardando...':'Guardar CAI de esta sucursal'}</button></>}
    </div>
 </section>;
}
