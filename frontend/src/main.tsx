import Products from './Products';
import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {BarChart3,Boxes,Building2,ChevronDown,ContactRound,Database,LayoutDashboard,Ruler,ShieldCheck,ShoppingCart,Store,Users,Wallet} from 'lucide-react';
import Admin from './Admin';
import Organization from './Organization';
import PointOfSale from './PointOfSale';
import Dashboard from './Dashboard';
import Reports from './Reports';
import CashManagement from './CashManagement';
import InventorySettings from './InventorySettings';
import CAISettings from './CAISettings';
import BackupManager from './BackupManager';
import Customers from './Customers';
import Units from './Units';
import './style.css';

type Identity={id:number;username:string;permissions:string[]};
type AdminSection='users'|'roles'|'audit'|'organization'|'units'|'settings'|'cai'|'backups';
type AdminGroup='access'|'business'|'configuration'|'data';

function App(){
 const[user,setUser]=useState<Identity|null>(null),[checking,setChecking]=useState(true),[name,setName]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[view,setView]=useState('ventas'),[adminSection,setAdminSection]=useState<AdminSection>('users'),[adminGroup,setAdminGroup]=useState<AdminGroup|null>('access');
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
 const canSeeReports=user.permissions.includes('sales.create')||user.permissions.includes('products.read');
 const canManageAdministration=canManageUsers||canManageOrganization||canManageUnits;
 const adminGroupFor=(section:AdminSection):AdminGroup=>section==='users'||section==='roles'||section==='audit'?'access':section==='organization'||section==='units'?'business':section==='settings'||section==='cai'?'configuration':'data';
 const openAdministration=()=>{
  setView('admin');
  const current=adminSection;
  const next=current==='users'&&canManageUsers||current==='roles'&&canManageUsers||current==='audit'&&canManageUsers||current==='organization'&&canManageOrganization||current==='units'&&canManageUnits||current==='settings'&&canManageUnits||current==='cai'&&canManageUnits||current==='backups'&&canManageUsers?current:canManageUsers?'users':canManageOrganization?'organization':'units';
  setAdminSection(next);setAdminGroup(adminGroupFor(next));
 };

 return <div className="shell">
  <aside>
   <div className="brand"><Store size={27}/><span>POS <b>Honduras</b><small>Edición de desarrollo v0.5</small></span></div>
   <nav>
    {user.permissions.includes('products.read')&&<button className={view==='ventas'?'active':''} onClick={()=>setView('ventas')}><ShoppingCart/> Punto de venta</button>}
    {user.permissions.includes('shifts.manage')&&<button className={view==='cajas'?'active':''} onClick={()=>setView('cajas')}><Wallet/> Cajas</button>}
    {canManageCustomers&&<button className={view==='clientes'?'active':''} onClick={()=>setView('clientes')}><ContactRound/> Clientes</button>}
    {canSeeReports&&<button className={view==='reportes'?'active':''} onClick={()=>setView('reportes')}><BarChart3/> Reportes</button>}
    {canManageAdministration&&<button className={view==='admin'?'active':''} onClick={openAdministration}><Users/> Administración</button>}
    <button className={view==='inicio'?'active':''} onClick={()=>setView('inicio')}><LayoutDashboard/> Resumen</button>
   </nav>
   {canManageUnits&&<nav><button className={view==='productos'?'active':''} onClick={()=>setView('productos')}><Boxes size={18}/> Inventario</button></nav>}
   <div className="sidebottom">Sesión: {user.username}<br/><button className="logout" onClick={logout}>Cerrar sesión</button><br/>Prototipo sin facturación fiscal</div>
  </aside>
  <main>
    <header><div><div className="eyebrow">COMERCIO LOCAL</div><h1>{view==='ventas'?'Punto de venta':view==='cajas'?'Apertura y cierre de cajas':view==='clientes'?'Clientes':view==='reportes'?'Reportes':view==='admin'?'Administración':view==='productos'?'Inventario':view==='inicio'?'Resumen':'Panel general'}</h1><p>Operación local · Go + PostgreSQL + React</p></div></header>
    {view==='productos'&&canManageUnits?<Products/>:view==='clientes'&&canManageCustomers?<Customers/>:view==='cajas'&&user.permissions.includes('shifts.manage')?<CashManagement/>:view==='ventas'&&user.permissions.includes('products.read')?<PointOfSale permissions={user.permissions}/>:view==='reportes'&&canSeeReports?<Reports permissions={user.permissions}/>:view==='admin'&&canManageAdministration? <>
    <div className="admin-workspace">
     <nav className="admin-sidebar" aria-label="Menú de administración">
      {canManageUsers&&<section className="admin-menu-group"><button type="button" aria-expanded={adminGroup==='access'} onClick={()=>setAdminGroup(adminGroup==='access'?null:'access')}><Users size={17}/><span>Accesos</span><ChevronDown className={adminGroup==='access'?'expanded':''} size={16}/></button>{adminGroup==='access'&&<div className="admin-menu-options"><button className={adminSection==='users'?'selected':''} onClick={()=>setAdminSection('users')}>Usuarios</button><button className={adminSection==='roles'?'selected':''} onClick={()=>setAdminSection('roles')}>Roles y permisos</button><button className={adminSection==='audit'?'selected':''} onClick={()=>setAdminSection('audit')}>Auditoría</button></div>}</section>}
      {(canManageOrganization||canManageUnits)&&<section className="admin-menu-group"><button type="button" aria-expanded={adminGroup==='business'} onClick={()=>setAdminGroup(adminGroup==='business'?null:'business')}><Building2 size={17}/><span>Organización</span><ChevronDown className={adminGroup==='business'?'expanded':''} size={16}/></button>{adminGroup==='business'&&<div className="admin-menu-options">{canManageOrganization&&<button className={adminSection==='organization'?'selected':''} onClick={()=>setAdminSection('organization')}>Empresas y sucursales</button>}{canManageUnits&&<button className={adminSection==='units'?'selected':''} onClick={()=>setAdminSection('units')}>Unidades de producto</button>}</div>}</section>}
      {canManageUnits&&<section className="admin-menu-group"><button type="button" aria-expanded={adminGroup==='configuration'} onClick={()=>setAdminGroup(adminGroup==='configuration'?null:'configuration')}><Boxes size={17}/><span>Configuración</span><ChevronDown className={adminGroup==='configuration'?'expanded':''} size={16}/></button>{adminGroup==='configuration'&&<div className="admin-menu-options"><button className={adminSection==='settings'?'selected':''} onClick={()=>setAdminSection('settings')}>Generales</button><button className={adminSection==='cai'?'selected':''} onClick={()=>setAdminSection('cai')}>CAI por sucursal</button></div>}</section>}
      {canManageUsers&&<section className="admin-menu-group"><button type="button" aria-expanded={adminGroup==='data'} onClick={()=>setAdminGroup(adminGroup==='data'?null:'data')}><Database size={17}/><span>Datos</span><ChevronDown className={adminGroup==='data'?'expanded':''} size={16}/></button>{adminGroup==='data'&&<div className="admin-menu-options"><button className={adminSection==='backups'?'selected':''} onClick={()=>setAdminSection('backups')}>Respaldos y restauración</button></div>}</section>}
     </nav>
     <div className="admin-content">{(adminSection==='users'||adminSection==='roles'||adminSection==='audit')&&canManageUsers?<Admin key={adminSection} selfId={user.id} section={adminSection}/>:adminSection==='organization'&&canManageOrganization?<Organization/>:adminSection==='units'&&canManageUnits?<Units/>:adminSection==='settings'&&canManageUnits?<InventorySettings/>:adminSection==='cai'&&canManageUnits?<CAISettings/>:adminSection==='backups'&&canManageUsers?<BackupManager/>:null}</div>
    </div>
  </>:view==='inicio'?<Dashboard/>:<section className="panel"><h2>POS Honduras v0.5</h2><p>Ventas asociadas a sucursal y caja, existencias independientes y turnos de caja.</p></section>}
  </main>
 </div>;
}

createRoot(document.getElementById('root')!).render(<App/>);