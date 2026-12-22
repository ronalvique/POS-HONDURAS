import {useEffect,useMemo,useRef,useState} from 'react';
import {ShoppingCart,Package,Search,Plus,Minus,Trash2,Wifi,RefreshCw} from 'lucide-react';
import './pos.css';

type Product={id:number;sku:string;name:string;price:number;stock:number};
type CartLine=Product&{quantity:number};
type ProductPage={items:Product[];hasMore:boolean};
type Location={companyId:number;companyName:string;branchId:number;branchName:string;registerId:number;registerName:string};
type Shift={open:boolean;id?:number;openingAmount?:number};

async function api<T>(path:string,method='GET',body?:unknown,signal?:AbortSignal):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

export default function PointOfSale({permissions}:{permissions:string[]}){
 const[locations,setLocations]=useState<Location[]>([]),[selected,setSelected]=useState('');
 const[products,setProducts]=useState<Product[]>([]),[cartProducts,setCartProducts]=useState<Record<number,Product>>({});
 const[shift,setShift]=useState<Shift>({open:false}),[cart,setCart]=useState<Record<number,number>>({});
 const[query,setQuery]=useState(''),[amount,setAmount]=useState('0'),[online,setOnline]=useState(false);
 const[busy,setBusy]=useState(false),[searching,setSearching]=useState(false),[loadingMore,setLoadingMore]=useState(false);
 const[hasMore,setHasMore]=useState(false),[searchVersion,setSearchVersion]=useState(0);
 const[message,setMessage]=useState(''),[error,setError]=useState('');
 const searchController=useRef<AbortController|null>(null);
 const location=locations.find(item=>String(item.registerId)===selected);

 const refresh=async(loc:Location)=>{
  try{const currentShift=await api<Shift>(`pos/shifts?branchId=${loc.branchId}&registerId=${loc.registerId}`);setShift(currentShift);setError('')}
  catch(e){setError(String(e))}
 };
 const refreshAll=async(loc:Location)=>{await refresh(loc);setSearchVersion(version=>version+1)};

 useEffect(()=>{api<Location[]>('pos/locations').then(list=>{setLocations(list);if(list.length)setSelected(String(list[0].registerId))}).catch(e=>setError(String(e)))},[]);
 useEffect(()=>{
  if(!location)return;
  setCart({});setCartProducts({});setProducts([]);setQuery('');setShift({open:false});
  void refresh(location);
  const events=new EventSource('/api/events?branchId='+location.branchId);
  events.onopen=()=>setOnline(true);events.onerror=()=>setOnline(false);
  events.addEventListener('update',()=>void refreshAll(location));
  return()=>{events.close();setOnline(false)};
 },[selected,locations]);

 useEffect(()=>{
  const term=query.trim();
  const controller=new AbortController();
  searchController.current=controller;
  setProducts([]);setHasMore(false);setLoadingMore(false);
  if(!location||term.length<2){setSearching(false);return()=>controller.abort()}
  setSearching(true);
  const timer=window.setTimeout(async()=>{
   try{
    const result=await api<ProductPage>(`products?branchId=${location.branchId}&q=${encodeURIComponent(term)}`,'GET',undefined,controller.signal);
    setProducts(result.items);setHasMore(result.hasMore);
    setCartProducts(current=>({...current,...Object.fromEntries(result.items.map(product=>[product.id,product]))}));
   }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError(String(e))}
   finally{if(!controller.signal.aborted)setSearching(false)}
  },250);
  return()=>{window.clearTimeout(timer);controller.abort()};
 },[selected,location?.branchId,query,searchVersion]);

 const items=useMemo(()=>Object.entries(cart).flatMap(([id,quantity])=>{
  const product=cartProducts[Number(id)];
  return product&&quantity>0?[{...product,quantity}]:[];
 }),[cart,cartProducts]);
 const total=useMemo(()=>items.reduce((sum,item)=>sum+item.price*item.quantity,0),[items]);
 const add=(id:number,delta=1)=>{
  const product=products.find(item=>item.id===id)||cartProducts[id];
  if(!product)return;
  setCartProducts(current=>({...current,[id]:product}));
  setCart(current=>({...current,[id]:Math.max(0,Math.min(product.stock,(current[id]||0)+delta))}));
 };
 const run=async(fn:()=>Promise<unknown>,success:string)=>{
  setBusy(true);setError('');setMessage('');
  try{await fn();if(success)setMessage(success);if(location)await refreshAll(location)}catch(e){setError(String(e))}finally{setBusy(false)}
 };
 const shiftAction=(action:'open'|'close')=>{
  if(!location)return;
  const value=Number(amount);if(!Number.isFinite(value)||value<0){setError('Importe inválido');return}
  void run(()=>api('pos/shifts/'+action,'POST',{branchId:location.branchId,registerId:location.registerId,amount:value}),action==='open'?'Caja abierta':'Caja cerrada');
 };
 const sale=()=>{
  if(!location||!items.length)return;
  void run(async()=>{
   const result=await api<{id:number;total:number}>('sales','POST',{branchId:location.branchId,registerId:location.registerId,items:items.map(item=>({productId:item.id,quantity:item.quantity}))});
   setCart({});setCartProducts({});setMessage(`Venta #${result.id} registrada: L ${Number(result.total).toFixed(2)}. No es factura fiscal.`);
  },'');
 };
 const loadMore=async()=>{
  if(!location||loadingMore)return;
  const term=query.trim(),controller=searchController.current;if(!controller)return;
  setLoadingMore(true);setError('');
  try{
   const result=await api<ProductPage>(`products?branchId=${location.branchId}&q=${encodeURIComponent(term)}&offset=${products.length}`,'GET',undefined,controller.signal);
   if(!controller.signal.aborted){setProducts(current=>[...current,...result.items]);setHasMore(result.hasMore);setCartProducts(current=>({...current,...Object.fromEntries(result.items.map(product=>[product.id,product]))}))}
  }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError(String(e))}
  finally{if(!controller.signal.aborted)setLoadingMore(false)}
 };
 const searchTerm=query.trim();

 return <div className="pos-v5">
  <div className="pos-context">
   <label>Empresa / sucursal / caja<select value={selected} onChange={event=>setSelected(event.target.value)}><option value="">Seleccionar caja</option>{locations.map(item=><option key={item.registerId} value={item.registerId}>{item.companyName} · {item.branchName} · {item.registerName}</option>)}</select></label>
   <span className={online?'pos-connected':'pos-disconnected'}><Wifi size={16}/>{online?'Tiempo real conectado':'Sin conexión de eventos'}</span>
   <button type="button" onClick={()=>location&&void refreshAll(location)}><RefreshCw size={15}/> Actualizar</button>
  </div>
  {error&&<div className="pos-error" role="alert">{error}</div>}{message&&<div className="pos-success" role="status">{message}</div>}
  {!location?<div className="pos-empty">No tienes cajas autorizadas. Solicita al administrador que cree una caja y te asigne su sucursal.</div>:<>
   <div className="pos-shift"><div><b>{shift.open?'● Caja abierta':'○ Caja cerrada'}</b><small>{shift.open?'Turno #'+shift.id+' · Fondo inicial L '+shift.openingAmount?.toFixed(2):'Debes abrir caja antes de registrar ventas'}</small></div>
    {permissions.includes('shifts.manage')&&<div className="pos-shift-actions"><label>{shift.open?'Efectivo contado al cierre':'Fondo inicial'}<input type="number" min="0" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)}/></label><button type="button" disabled={busy} onClick={()=>shiftAction(shift.open?'close':'open')}>{shift.open?'Cerrar caja':'Abrir caja'}</button></div>}
   </div>
   <div className="pos-columns">
    <section className="pos-panel">
     <div className="pos-heading"><h2>Productos</h2></div>
     <label className="pos-search"><Search size={18}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar nombre o código" aria-label="Buscar productos por nombre o código"/></label>
     {searchTerm.length<2?<div className="pos-search-hint" aria-live="polite">Escribe al menos 2 caracteres para buscar productos.</div>:searching?<div className="pos-search-hint" role="status">Buscando productos...</div>:products.length===0?<div className="pos-search-hint" role="status">No se encontraron productos para “{searchTerm}”.</div>:<>
      <div className="pos-products">{products.map(product=><button type="button" key={product.id} disabled={product.stock<=0||!shift.open} onClick={()=>add(product.id)}><div className="pos-icon"><Package size={24}/></div><small>{product.sku}</small><b>{product.name}</b><strong>L {product.price.toFixed(2)}</strong><span>{product.stock} disponibles</span><Plus className="pos-plus" size={18}/></button>)}</div>
      {hasMore&&<button className="pos-load-more" type="button" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?'Cargando...':'Cargar más resultados'}</button>}
     </>}
    </section>
    <section className="pos-panel pos-cart"><h2><ShoppingCart size={19}/> Venta actual</h2><div className="pos-cart-items">
     {items.length===0?<div className="pos-empty">Busca y selecciona productos para comenzar</div>:items.map(item=><div key={item.id}><span><b>{item.name}</b><small>L {item.price.toFixed(2)} c/u</small></span><div><button type="button" aria-label={'Quitar una unidad de '+item.name} onClick={()=>add(item.id,-1)}><Minus size={13}/></button>{item.quantity}<button type="button" aria-label={'Agregar una unidad de '+item.name} onClick={()=>add(item.id,1)}><Plus size={13}/></button><button type="button" aria-label={'Quitar '+item.name+' del carrito'} onClick={()=>setCart(current=>({...current,[item.id]:0}))}><Trash2 size={13}/></button></div></div>)}
    </div><div className="pos-pay"><div>Total <strong>L {total.toFixed(2)}</strong></div><button type="button" disabled={!items.length||!shift.open||busy||!permissions.includes('sales.create')} onClick={sale}>{busy?'Procesando...':'Registrar venta'}</button><small>Prototipo sin CAI, ISV ni cobro real.</small></div></section>
   </div>
  </>}
 </div>;
}