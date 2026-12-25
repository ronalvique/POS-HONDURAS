import Products from './Products';
import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {Boxes,Building2,ContactRound,LayoutDashboard,Ruler,ShoppingCart,Store,Users,Wallet} from 'lucide-react';
import Admin from './Admin';
import Organization from './Organization';
import PointOfSale from './PointOfSale';
import CashManagement from './CashManagement';
import InventorySettings from './InventorySettings';
import Customers from './Customers';
import Units from './Units';
import './style.css';

type Identity={id:number;username:string;permissions:string[]};
type AdminSection='users'|'organization'|'units'|'settings';

function App(){
 const[user,setUser]=useState<Identity|null>(null),[checking,setChecking]=useState(true),[name,setName]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[view,setView]=useState('ventas'),[adminSection,setAdminSection]=useState<AdminSection>('users');
 useEffect(()=>{fetch('/api/auth/me').then(response=>response.ok?response.json():null).then(setUser).finally(()=>setChecking(false))},[]);
 const login=async(event:FormEvent)=>{
  event.preventDefault();setError('');
  try{
   const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name,password})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Acceso rechazado');
   setUser(data);setPassword('');
  }catch(error){setError(String(error))}
 };
 const logout=async()=>{await fetch('/api/auth/logout',{method:'POST'});setUser(null);setView('ventas');setAdminSection('users')};
 if(checking)return <div className="loginbox">Cargando...</div>;
 if(!user)return <div className="loginbox"><form onSubmit={login}><div className="loginlogo">POS Honduras</div><h2>Iniciar sesión</h2><label>Usuario<input required autoComplete="username" value={name} onChange={event=>setName(event.target.value)}/></label><label>Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button className="pay">Ingresar</button></form></div>;

 const canManageUsers=user.permissions.includes('users.manage');
 const canManageOrganization=user.permissions.includes('companies.manage');
 const canManageUnits=user.permissions.includes('catalog.manage');
 const canManageCustomers=user.permissions.includes('customers.manage');
 const canManageAdministration=canManageUsers||canManageOrganization||canManageUnits;
 const openAdministration=()=>{
  setView('admin');
  setAdminSection(current=>{
  if(current==='users'&&canManageUsers||current==='organization'&&canManageOrganization||current==='units'&&canManageUnits||current==='settings'&&canManageUnits)return current;
   if(canManageUsers)return 'users';
   if(canManageOrganization)return 'organization';
   return 'units';
  });
 };

 return <div className="shell">
  <aside>
   <div className="brand"><Store size={27}/><span>POS <b>Honduras</b><small>Edición de desarrollo v0.5</small></span></div>
   <nav>
    {user.permissions.includes('products.read')&&<button className={view==='ventas'?'active':''} onClick={()=>setView('ventas')}><ShoppingCart/> Punto de venta</button>}
    {user.permissions.includes('shifts.manage')&&<button className={view==='cajas'?'active':''} onClick={()=>setView('cajas')}><Wallet/> Cajas</button>}
    {canManageCustomers&&<button className={view==='clientes'?'active':''} onClick={()=>setView('clientes')}><ContactRound/> Clientes</button>}
    {canManageAdministration&&<button className={view==='admin'?'active':''} onClick={openAdministration}><Users/> Administración</button>}
    <button className={view==='inicio'?'active':''} onClick={()=>setView('inicio')}><LayoutDashboard/> Resumen</button>
   </nav>
   {canManageUnits&&<nav><button className={view==='productos'?'active':''} onClick={()=>setView('productos')}><Boxes size={18}/> Inventario</button></nav>}
   <div className="sidebottom">Sesión: {user.username}<br/><button className="logout" onClick={logout}>Cerrar sesión</button><br/>Prototipo sin facturación fiscal</div>
  </aside>
  <main>
    <header><div><div className="eyebrow">COMERCIO LOCAL</div><h1>{view==='ventas'?'Punto de venta':view==='cajas'?'Apertura y cierre de cajas':view==='clientes'?'Clientes':view==='admin'?'Administración':view==='productos'?'Inventario':'Panel general'}</h1><p>Operación local · Go + PostgreSQL + React</p></div></header>
    {view==='productos'&&canManageUnits?<Products/>:view==='clientes'&&canManageCustomers?<Customers/>:view==='cajas'&&user.permissions.includes('shifts.manage')?<CashManagement/>:view==='ventas'&&user.permissions.includes('products.read')?<PointOfSale permissions={user.permissions}/>:view==='admin'&&canManageAdministration? <>
    <div className="admin-sections" role="tablist" aria-label="Secciones de administración">
     {canManageUsers&&<button type="button" role="tab" aria-selected={adminSection==='users'} className={adminSection==='users'?'active':''} onClick={()=>setAdminSection('users')}><Users size={17}/> Usuarios y permisos</button>}
     {canManageOrganization&&<button type="button" role="tab" aria-selected={adminSection==='organization'} className={adminSection==='organization'?'active':''} onClick={()=>setAdminSection('organization')}><Building2 size={17}/> Empresas y sucursales</button>}
     {canManageUnits&&<button type="button" role="tab" aria-selected={adminSection==='units'} className={adminSection==='units'?'active':''} onClick={()=>setAdminSection('units')}><Ruler size={17}/> Unidades de producto</button>}
    {canManageUnits&&<button type="button" role="tab" aria-selected={adminSection==='settings'} className={adminSection==='settings'?'active':''} onClick={()=>setAdminSection('settings')}><Boxes size={17}/> Configuraciones generales</button>}
    </div>
      {adminSection==='users'&&canManageUsers?<Admin selfId={user.id}/>:adminSection==='organization'&&canManageOrganization?<Organization/>:adminSection==='units'&&canManageUnits?<Units/>:adminSection==='settings'&&canManageUnits?<InventorySettings/>:null}
   </>:<section className="panel"><h2>POS Honduras v0.5</h2><p>Ventas asociadas a sucursal y caja, existencias independientes y turnos de caja.</p></section>}
  </main>
 </div>;
}

createRoot(document.getElementById('root')!).render(<App/>);