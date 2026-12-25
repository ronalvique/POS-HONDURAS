import {useEffect,useState} from 'react';
import {Ruler,Save} from 'lucide-react';
import './units.css';

type Unit={id:number;name:string;abbreviation:string;active:boolean};
const empty:Unit={id:0,name:'',abbreviation:'',active:true};

async function api(path:string,method='GET',body?:unknown){
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data;
}

export default function Units(){
 const[units,setUnits]=useState<Unit[]>([]),[form,setForm]=useState<Unit>(empty),[error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(false);
 const refresh=async()=>{const result=await api('catalog/units');setUnits(result)};
 useEffect(()=>{refresh().catch(e=>setError(String(e)))},[]);
 const save=async(event:React.FormEvent)=>{
  event.preventDefault();setError('');setNotice('');setLoading(true);
  try{await api('catalog/units'+(form.id?'/'+form.id:''),form.id?'PUT':'POST',form);setNotice(form.id?'Unidad actualizada':'Unidad creada');setForm(empty);await refresh()}
  catch(e){setError(String(e))}finally{setLoading(false)}
 };
 const edit=(unit:Unit)=>setForm({...unit});
 const toggle=async(unit:Unit)=>{
  setError('');setNotice('');setLoading(true);
  try{await api('catalog/units/'+unit.id,'PUT',{...unit,active:!unit.active});setNotice(unit.active?'Unidad desactivada':'Unidad activada');await refresh()}
  catch(e){setError(String(e))}finally{setLoading(false)}
 };

 return <section className="units-page">
  {error&&<div className="units-message units-error" role="alert">{error}</div>}{notice&&<div className="units-message units-success" role="status">{notice}</div>}
  <section className="units-panel">
   <h2>{form.id?'Editar unidad':'Nueva unidad'}</h2>
   <form onSubmit={save}>
    <label>Nombre<input required maxLength={80} value={form.name} onChange={event=>setForm(current=>({...current,name:event.target.value}))} placeholder="Ej. Caja, Unidad, Fardo"/></label>
    <label>Abreviatura<input maxLength={16} value={form.abbreviation} onChange={event=>setForm(current=>({...current,abbreviation:event.target.value}))} placeholder="Ej. CJ, UND, FD"/></label>
    {form.id>0&&<label className="units-active"><input type="checkbox" checked={form.active} onChange={event=>setForm(current=>({...current,active:event.target.checked}))}/> Activa</label>}
    <div className="units-actions"><button className="units-primary" disabled={loading}><Save size={16}/> Guardar</button>{form.id>0&&<button type="button" disabled={loading} onClick={()=>setForm(empty)}>Cancelar</button>}</div>
   </form>
  </section>
  <section className="units-panel">
   <h2><Ruler size={18}/> Unidades registradas</h2>
   <div className="units-table-wrap"><table><thead><tr><th>Unidad</th><th>Abreviatura</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
    {units.map(unit=><tr key={unit.id}><td>{unit.name}</td><td>{unit.abbreviation||'—'}</td><td>{unit.active?'Activa':'Inactiva'}</td><td><div className="units-actions"><button type="button" disabled={loading} onClick={()=>edit(unit)}>Editar</button><button type="button" disabled={loading} onClick={()=>void toggle(unit)}>{unit.active?'Desactivar':'Activar'}</button></div></td></tr>)}
    {!units.length&&<tr><td colSpan={4}>No hay unidades registradas.</td></tr>}
   </tbody></table></div>
  </section>
 </section>;
}