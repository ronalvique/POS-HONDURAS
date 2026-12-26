import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {ContactRound,Plus,Save,Search,X} from 'lucide-react';
import './customers.css';
import './customer-wholesale.css';
import './customer-wholesale.css';

type Customer={id:number;type:'NATURAL'|'LEGAL';name:string;identityNumber:string;taxId:string;commercialName:string;contactName:string;phone:string;email:string;address:string;wholesale:boolean;active:boolean};
const empty:Customer={id:0,type:'NATURAL',name:'',identityNumber:'',taxId:'',commercialName:'',contactName:'',phone:'',email:'',address:'',wholesale:false,active:true};

async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

export default function Customers(){
 const[customers,setCustomers]=useState<Customer[]>([]),[form,setForm]=useState<Customer>(empty),[search,setSearch]=useState(''),[editing,setEditing]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const refresh=async()=>setCustomers(await api<Customer[]>('customers'));
 useEffect(()=>{refresh().catch(problem=>setError(String(problem)))},[]);
 const filtered=customers.filter(customer=>[customer.name,customer.identityNumber,customer.taxId,customer.commercialName,customer.contactName].some(value=>value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())));
 const close=()=>{setEditing(false);setForm(empty);setError('')};
 const save=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();setSaving(true);setError('');setNotice('');
  try{await api(`customers${form.id?'/'+form.id:''}`,form.id?'PUT':'POST',form);setNotice(form.id?'Cliente actualizado':'Cliente creado');close();await refresh()}
  catch(problem){setError(String(problem))}finally{setSaving(false)}
 };
 const toggle=async(customer:Customer)=>{
  setSaving(true);setError('');setNotice('');
  try{await api(`customers/${customer.id}`,'PUT',{...customer,active:!customer.active});setNotice(customer.active?'Cliente desactivado':'Cliente activado');await refresh()}
  catch(problem){setError(String(problem))}finally{setSaving(false)}
 };
 const updateType=(type:Customer['type'])=>setForm(current=>({...current,type,identityNumber:type==='LEGAL'?'':current.identityNumber,commercialName:type==='NATURAL'?'':current.commercialName,contactName:type==='NATURAL'?'':current.contactName}));
 return <section className="customers-page">
  <div className="customers-toolbar"><label className="customers-search"><Search size={17}/><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar nombre, DNI, RTN o empresa" aria-label="Buscar clientes"/></label><button type="button" className="customers-primary" onClick={()=>{setForm(empty);setEditing(true);setError('')}}><Plus size={16}/> Nuevo cliente</button></div>
  {error&&!editing&&<div className="customers-message customers-error" role="alert">{error}</div>}{notice&&<div className="customers-message customers-notice" role="status">{notice}</div>}
  <section className="customers-table-panel"><div className="customers-table-heading"><h2><ContactRound size={18}/> Clientes</h2><span>{filtered.length} registros</span></div><div className="customers-scroll"><table><thead><tr><th>Cliente</th><th>Tipo</th><th>DNI / RTN</th><th>Contacto</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
    {filtered.map(customer=><tr key={customer.id}><td><b>{customer.name}</b>{customer.commercialName&&<small>{customer.commercialName}</small>}{customer.wholesale&&<small className="customers-wholesale-badge">Cliente mayorista</small>}</td><td>{customer.type==='NATURAL'?'Persona natural':'Persona jurídica'}</td><td>{customer.identityNumber||customer.taxId||'—'}</td><td>{customer.phone||customer.email||customer.contactName||'—'}</td><td><span className={customer.active?'customers-active':'customers-inactive'}>{customer.active?'Activo':'Inactivo'}</span></td><td><div className="customers-actions"><button type="button" disabled={saving} onClick={()=>{setForm({...customer});setEditing(true);setError('')}}>Editar</button><button type="button" disabled={saving} onClick={()=>void toggle(customer)}>{customer.active?'Desactivar':'Activar'}</button></div></td></tr>)}
   {!filtered.length&&<tr><td colSpan={6}>{search?'No hay clientes que coincidan con la búsqueda.':'Aún no hay clientes registrados.'}</td></tr>}
  </tbody></table></div></section>
  {editing&&<div className="customers-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!saving)close()}}><section className="customers-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-form-title">
   <div className="customers-dialog-heading"><h2 id="customer-form-title">{form.id?'Editar cliente':'Registrar cliente'}</h2><button type="button" aria-label="Cerrar" title="Cerrar" disabled={saving} onClick={close}><X size={18}/></button></div>
   {error&&<div className="customers-message customers-error" role="alert">{error}</div>}
   <form onSubmit={save}>
    <div className="customers-form-grid"><label>Tipo de cliente<select value={form.type} onChange={event=>updateType(event.target.value as Customer['type'])}><option value="NATURAL">Persona natural</option><option value="LEGAL">Persona jurídica</option></select></label>
        <label className="customers-name">{form.type==='NATURAL'?'Nombre completo':'Nombre o razón social'}<input required maxLength={160} autoFocus value={form.name} onChange={event=>setForm(current=>({...current,name:event.target.value}))}/></label>
        <label className="customers-wholesale-toggle"><input type="checkbox" checked={form.wholesale} onChange={event=>setForm(current=>({...current,wholesale:event.target.checked}))}/><span>Cliente mayorista</span></label>
     {form.type==='NATURAL'?<><label>DNI<input maxLength={30} value={form.identityNumber} onChange={event=>setForm(current=>({...current,identityNumber:event.target.value}))} placeholder="Número de identidad"/></label><label>RTN<input maxLength={30} value={form.taxId} onChange={event=>setForm(current=>({...current,taxId:event.target.value}))}/></label></>:<><label>RTN<input maxLength={30} value={form.taxId} onChange={event=>setForm(current=>({...current,taxId:event.target.value}))}/></label><label>Nombre comercial<input maxLength={160} value={form.commercialName} onChange={event=>setForm(current=>({...current,commercialName:event.target.value}))}/></label><label>Persona de contacto<input maxLength={160} value={form.contactName} onChange={event=>setForm(current=>({...current,contactName:event.target.value}))}/></label></>}
     <label>Teléfono<input type="tel" maxLength={30} value={form.phone} onChange={event=>setForm(current=>({...current,phone:event.target.value}))}/></label><label>Correo electrónico<input type="email" maxLength={254} value={form.email} onChange={event=>setForm(current=>({...current,email:event.target.value}))}/></label><label className="customers-address">Dirección<textarea maxLength={500} rows={3} value={form.address} onChange={event=>setForm(current=>({...current,address:event.target.value}))}/></label>
    </div>
    <div className="customers-form-actions"><button type="submit" className="customers-primary" disabled={saving}><Save size={16}/>{saving?'Guardando...':'Guardar cliente'}</button><button type="button" disabled={saving} onClick={close}>Cancelar</button></div>
   </form>
  </section></div>}
 </section>;
}
