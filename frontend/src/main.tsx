import Products from './Products';
import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {ShoppingCart,LayoutDashboard,Store,Users,Building2} from 'lucide-react';
import Admin from './Admin';
import Organization from './Organization';
import PointOfSale from './PointOfSale';
import './style.css';
type Identity={id:number;username:string;permissions:string[]};
function App(){const[user,setUser]=useState<Identity|null>(null),[checking,setChecking]=useState(true),[name,setName]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[view,setView]=useState('ventas');
 useEffect(()=>{fetch('/api/auth/me').then(r=>r.ok?r.json():null).then(setUser).finally(()=>setChecking(false))},[]);
 const login=async(e:FormEvent)=>{e.preventDefault();setError('');try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name,password})});const data=await r.json();if(!r.ok)throw Error(data.error||'Acceso rechazado');setUser(data);setPassword('')}catch(e){setError(String(e))}};
 const logout=async()=>{await fetch('/api/auth/logout',{method:'POST'});setUser(null);setView('ventas')};
 if(checking)return <div className="loginbox">Cargando...</div>;
 if(!user)return <div className="loginbox"><form onSubmit={login}><div className="loginlogo">POS Honduras</div><h2>Iniciar sesión</h2><label>Usuario<input required autoComplete="username" value={name} onChange={e=>setName(e.target.value)}/></label><label>Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button className="pay">Ingresar</button></form></div>;
 return <div className="shell"><aside><div className="brand"><Store size={27}/><span>POS <b>Honduras</b><small>Edición de desarrollo v0.5</small></span></div><nav>{user.permissions.includes('products.read')&&<button className={view==='ventas'?'active':''} onClick={()=>setView('ventas')}><ShoppingCart/> Punto de venta</button>}{user.permissions.includes('users.manage')&&<button className={view==='admin'?'active':''} onClick={()=>setView('admin')}><Users/> Administración</button>}{user.permissions.includes('companies.manage')&&<button className={view==='org'?'active':''} onClick={()=>setView('org')}><Building2/> Empresas y sucursales</button>}<button className={view==='inicio'?'active':''} onClick={()=>setView('inicio')}><LayoutDashboard/> Resumen</button></nav>{user.permissions.includes('catalog.manage')&&<nav><button className={view==='productos'?'active':''} onClick={()=>setView('productos')}>📦 Productos e Inventario</button></nav>}<div className="sidebottom">Sesión: {user.username}<br/><button className="logout" onClick={logout}>Cerrar sesión</button><br/>Prototipo sin facturación fiscal</div></aside><main><header><div><div className="eyebrow">COMERCIO LOCAL</div><h1>{view==='ventas'?'Punto de venta':view==='admin'?'Administración':view==='org'?'Empresas y sucursales':view==='productos'?'Productos e Inventario':'Panel general'}</h1><p>Operación local · Go + PostgreSQL + React</p></div></header>{view==='productos'&&user.permissions.includes('catalog.manage')?<Products/>:view==='ventas'&&user.permissions.includes('products.read')?<PointOfSale permissions={user.permissions}/>:view==='admin'&&user.permissions.includes('users.manage')?<Admin selfId={user.id}/>:view==='org'&&user.permissions.includes('companies.manage')?<Organization/>:<section className="panel"><h2>POS Honduras v0.5</h2><p>Ventas asociadas a sucursal y caja, existencias independientes y turnos de caja.</p></section>}</main></div>
}
createRoot(document.getElementById('root')!).render(<App/>);
