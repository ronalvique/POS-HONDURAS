import {useEffect,useMemo,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {ShoppingCart,Search,Plus,Minus,Trash2,Wifi,RefreshCw} from 'lucide-react';
import './pos.css';
import './customer-wholesale.css';

type Product={id:number;sku:string;name:string;unit:string;price:number;wholesalePrice:number;taxRate:number;taxCategory:string;stock:number};
type CartLine=Product&{quantity:number};
type ProductPage={items:Product[];hasMore:boolean;stockTracking:boolean};
type Location={companyId:number;companyName:string;branchId:number;branchName:string;registerId:number;registerName:string};
type Shift={open:boolean;id?:number};
type Customer={id:number;type:'NATURAL'|'LEGAL';name:string;identityNumber:string;taxId:string;commercialName:string;contactName:string;phone:string;email:string;address:string;wholesale:boolean;active:boolean};
type CustomerMode='saved'|'temporary'|'none';
type Invoice={id:number;createdAt:string;total:number;paperSize:'LETTER'|'THERMAL_58'|'THERMAL_80';companyName:string;legalName:string;companyTaxId:string;companyAddress:string;companyPhone:string;branchName:string;branchAddress:string;branchPhone:string;registerName:string;cashierName:string;customerName:string;customerIdentity:string;customerTaxId:string;items:{sku:string;name:string;unit:string;quantity:number;unitPrice:number;total:number}[];payments:{method:string;amount:number;tenderedAmount:number;changeAmount:number;receiptReference:string}[]};
const emptyCustomer:Omit<Customer,'id'>={type:'NATURAL',name:'',identityNumber:'',taxId:'',commercialName:'',contactName:'',phone:'',email:'',address:'',wholesale:false,active:true};
const baseCents=(price:number,quantity:number)=>Math.round(price*100)*quantity;
const taxCents=(price:number,quantity:number,rate:number)=>Math.round(baseCents(price,quantity)*rate/100);
const finalUnitPrice=(price:number,rate:number)=>(baseCents(price,1)+taxCents(price,1,rate))/100;

async function api<T>(path:string,method='GET',body?:unknown,signal?:AbortSignal):Promise<T>{
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error de solicitud');
 return data as T;
}

export default function PointOfSale({permissions}:{permissions:string[]}){
 const[locations,setLocations]=useState<Location[]>([]),[selected,setSelected]=useState('');
 const[products,setProducts]=useState<Product[]>([]),[cartProducts,setCartProducts]=useState<Record<number,Product>>({});
 const[stockTracking,setStockTracking]=useState(true);
 const[requireCustomer,setRequireCustomer]=useState(false),[customerMode,setCustomerMode]=useState<CustomerMode>('none'),[customerSearch,setCustomerSearch]=useState(''),[customerResults,setCustomerResults]=useState<Customer[]>([]),[selectedCustomer,setSelectedCustomer]=useState<Customer|null>(null),[customerDialog,setCustomerDialog]=useState(false),[customerSaving,setCustomerSaving]=useState(false),[customerForm,setCustomerForm]=useState({...emptyCustomer});
 const[shift,setShift]=useState<Shift>({open:false}),[cart,setCart]=useState<Record<number,number>>({});
 const[query,setQuery]=useState(''),[paymentMethod,setPaymentMethod]=useState<'CASH'|'CARD'|'MIXED'>('CASH'),[cashAmount,setCashAmount]=useState(''),[cashTendered,setCashTendered]=useState(''),[cardReference,setCardReference]=useState(''),[online,setOnline]=useState(false);
 const[busy,setBusy]=useState(false),[searching,setSearching]=useState(false),[loadingMore,setLoadingMore]=useState(false);
 const[hasMore,setHasMore]=useState(false),[searchVersion,setSearchVersion]=useState(0);
 const[message,setMessage]=useState(''),[error,setError]=useState('');
 const[invoice,setInvoice]=useState<Invoice|null>(null);
 const searchController=useRef<AbortController|null>(null);
 const location=locations.find(item=>String(item.registerId)===selected);
 const canManageCustomers=permissions.includes('customers.manage');

 const refresh=async(loc:Location)=>{
  try{const currentShift=await api<Shift>(`pos/shifts?branchId=${loc.branchId}&registerId=${loc.registerId}`);setShift(currentShift);setError('')}
  catch(e){setError(String(e))}
 };
 const refreshAll=async(loc:Location)=>{await refresh(loc);setSearchVersion(version=>version+1)};

 useEffect(()=>{api<Location[]>('pos/locations').then(list=>{setLocations(list);if(list.length)setSelected(String(list[0].registerId))}).catch(e=>setError(String(e)))},[]);
 useEffect(()=>{if(permissions.includes('sales.create'))api<{requireCustomer:boolean}>('pos/settings').then(settings=>setRequireCustomer(settings.requireCustomer)).catch(e=>setError(String(e)))},[permissions]);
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
    setProducts(result.items);setHasMore(result.hasMore);setStockTracking(result.stockTracking);
    setCartProducts(current=>({...current,...Object.fromEntries(result.items.map(product=>[product.id,product]))}));
   }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError(String(e))}
   finally{if(!controller.signal.aborted)setSearching(false)}
  },250);
  return()=>{window.clearTimeout(timer);controller.abort()};
 },[selected,location?.branchId,query,searchVersion]);

 useEffect(()=>{
  const term=customerSearch.trim();
  if(!canManageCustomers||customerMode!=='saved'||term.length<2){setCustomerResults([]);return}
  const controller=new AbortController();
  const timer=window.setTimeout(async()=>{try{setCustomerResults(await api<Customer[]>(`customers?q=${encodeURIComponent(term)}`,'GET',undefined,controller.signal))}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setError(String(e))}},200);
  return()=>{window.clearTimeout(timer);controller.abort()};
 },[customerSearch,customerMode,canManageCustomers]);

 const wholesaleCustomer=customerMode==='saved'&&selectedCustomer?.wholesale===true;
 const items=useMemo(()=>Object.entries(cart).flatMap(([id,quantity])=>{
  const product=cartProducts[Number(id)];
  return product&&quantity>0?[{...product,price:wholesaleCustomer?product.wholesalePrice:product.price,quantity}]:[];
 }),[cart,cartProducts,wholesaleCustomer]);
 const subtotalCents=useMemo(()=>items.reduce((sum,item)=>sum+baseCents(item.price,item.quantity),0),[items]);
 const taxCentsTotal=useMemo(()=>items.reduce((sum,item)=>sum+taxCents(item.price,item.quantity,item.taxRate),0),[items]);
 const total=(subtotalCents+taxCentsTotal)/100;
 const cashApplied=paymentMethod==='CASH'?total:paymentMethod==='MIXED'?Number(cashAmount)||0:0;
 const cashReceived=Number(cashTendered)||0;
 const cashChange=Math.max(0,cashReceived-cashApplied);
 const add=(id:number,delta=1)=>{
  const product=products.find(item=>item.id===id)||cartProducts[id];
  if(!product)return;
  setCartProducts(current=>({...current,[id]:product}));
  setCart(current=>({...current,[id]:Math.max(0,Math.min(stockTracking?product.stock:10000,(current[id]||0)+delta))}));
 };
 const run=async(fn:()=>Promise<unknown>,success:string)=>{
  setBusy(true);setError('');setMessage('');
  try{await fn();if(success)setMessage(success);if(location)await refreshAll(location)}catch(e){setError(String(e))}finally{setBusy(false)}
 };
 const chooseCustomerMode=(mode:CustomerMode)=>{setCustomerMode(mode);setSelectedCustomer(null);setCustomerSearch('');setCustomerResults([])};
 const saveQuickCustomer=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();setCustomerSaving(true);setError('');
  try{const result=await api<{id:number}>('customers','POST',customerForm);const saved={...customerForm,id:result.id};setSelectedCustomer(saved);setCustomerSearch(saved.name);setCustomerMode('saved');setCustomerDialog(false);setCustomerForm({...emptyCustomer})}
  catch(problem){setError(String(problem))}finally{setCustomerSaving(false)}
 };
 const sale=()=>{
  if(!location||!items.length)return;
  const temporaryCustomerName=customerMode==='temporary'?customerSearch.trim():'';
  if(requireCustomer&&!selectedCustomer&&temporaryCustomerName===''){setError('Selecciona un cliente o escribe un nombre temporal para continuar');return}
    const cash=cashApplied;
    const card=total-cash;
    if(paymentMethod!=='CARD'&&(!Number.isFinite(cashReceived)||cashReceived<cash)){setError('El efectivo recibido debe cubrir el monto aplicado');return}
    if(paymentMethod==='MIXED'&&(!Number.isFinite(cash)||cash<=0||cash>=total)){setError('En pago mixto, el efectivo debe ser mayor que cero y menor que el total');return}
  const invoiceTab=window.open('about:blank','_blank');
  if(!invoiceTab){setError('El navegador bloqueó la pestaña del comprobante. Permite ventanas emergentes e intenta de nuevo.');return}
  void run(async()=>{
   try{
     const payments=paymentMethod==='MIXED'?[{method:'CASH',amount:cash,tenderedAmount:cashReceived},{method:'CARD',amount:card,receiptReference:cardReference.trim()}]:[{method:paymentMethod,amount:total,tenderedAmount:paymentMethod==='CASH'?cashReceived:0,receiptReference:paymentMethod==='CARD'?cardReference.trim():''}];
    const result=await api<{id:number;total:number}>('sales','POST',{branchId:location.branchId,registerId:location.registerId,customerId:customerMode==='saved'?selectedCustomer?.id:null,temporaryCustomerName,items:items.map(item=>({productId:item.id,quantity:item.quantity})),payments});
    setCart({});setCartProducts({});setCardReference('');setCashAmount('');setCashTendered('');setSelectedCustomer(null);setCustomerSearch('');setCustomerMode('none');
    const invoiceUrl=new URL(`/api/sales/${result.id}/invoice`,window.location.origin);
    invoiceTab.location.replace(invoiceUrl.toString());setMessage(`Venta #${result.id} guardada. Comprobante abierto en otra pestaña.`);
   }catch(problem){invoiceTab.close();throw problem}
  },'');
 };
 const loadMore=async()=>{
  if(!location||loadingMore)return;
  const term=query.trim(),controller=searchController.current;if(!controller)return;
  setLoadingMore(true);setError('');
  try{
   const result=await api<ProductPage>(`products?branchId=${location.branchId}&q=${encodeURIComponent(term)}&offset=${products.length}`,'GET',undefined,controller.signal);
  if(!controller.signal.aborted){setProducts(current=>[...current,...result.items]);setHasMore(result.hasMore);setStockTracking(result.stockTracking);setCartProducts(current=>({...current,...Object.fromEntries(result.items.map(product=>[product.id,product]))}))}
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
    <div className="pos-shift"><div><b>{shift.open?'● Caja abierta':'○ Caja cerrada'}</b><small>{shift.open?'Turno #'+shift.id:'Abre un turno desde el apartado Cajas para registrar ventas'}</small></div></div>
   <div className="pos-columns">
    <section className="pos-panel">
     <div className="pos-heading"><h2>Productos</h2></div>
     <label className="pos-search"><Search size={18}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar nombre o código" aria-label="Buscar productos por nombre o código"/></label>
     {searchTerm.length<2?<div className="pos-search-hint" aria-live="polite">Escribe al menos 2 caracteres para buscar productos.</div>:searching?<div className="pos-search-hint" role="status">Buscando productos...</div>:products.length===0?<div className="pos-search-hint" role="status">No se encontraron productos para “{searchTerm}”.</div>:<>
      <div className="pos-products">{products.map(product=>{const unitPrice=wholesaleCustomer?product.wholesalePrice:product.price;return <button type="button" key={product.id} disabled={stockTracking&&product.stock<=0||!shift.open} onClick={()=>add(product.id)}><small>{product.sku}</small><b>{product.name}</b><span>{product.unit||'Sin unidad'}</span><strong>L {unitPrice.toFixed(2)}</strong><small>{wholesaleCustomer?'Precio mayorista':'Precio normal'}</small><strong className="pos-final-price">{product.taxCategory==='EXEMPT'?'Exento':product.taxCategory==='ZERO_RATE'?'Alícuota 0%':`Base + ISV ${product.taxRate}%`} · Final: L {finalUnitPrice(unitPrice,product.taxRate).toFixed(2)}</strong><span>{stockTracking?`${product.stock} disponibles`:'Existencias sin control'}</span><Plus className="pos-plus" size={18}/></button>})}</div>
      {hasMore&&<button className="pos-load-more" type="button" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?'Cargando...':'Cargar más resultados'}</button>}
     </>}
    </section>
    <section className="pos-panel pos-cart"><h2><ShoppingCart size={19}/> Venta actual</h2><div className="pos-cart-items">
     {items.length===0?<div className="pos-empty">Busca y selecciona productos para comenzar</div>:items.map(item=><div key={item.id}><span><b>{item.name}</b><small>L {item.price.toFixed(2)} c/u</small></span><div><button type="button" aria-label={'Quitar una unidad de '+item.name} onClick={()=>add(item.id,-1)}><Minus size={13}/></button>{item.quantity}<button type="button" aria-label={'Agregar una unidad de '+item.name} onClick={()=>add(item.id,1)}><Plus size={13}/></button><button type="button" aria-label={'Quitar '+item.name+' del carrito'} onClick={()=>setCart(current=>({...current,[item.id]:0}))}><Trash2 size={13}/></button></div></div>)}
    </div><div className="pos-pay"><div>Total <strong>L {total.toFixed(2)}</strong></div><fieldset className="pos-customer"><legend>Cliente {requireCustomer?'(obligatorio)':'(opcional)'}</legend><div className="pos-customer-modes" role="group" aria-label="Modo de cliente">{canManageCustomers&&<button type="button" className={customerMode==='saved'?'selected':''} onClick={()=>chooseCustomerMode('saved')}>Guardado</button>}<button type="button" className={customerMode==='temporary'?'selected':''} onClick={()=>chooseCustomerMode('temporary')}>Temporal</button>{!requireCustomer&&<button type="button" className={customerMode==='none'?'selected':''} onClick={()=>chooseCustomerMode('none')}>Sin cliente</button>}</div>
    {customerMode==='saved'&&canManageCustomers&&<div className="pos-customer-picker"><label>Buscar cliente<input value={customerSearch} onChange={event=>{setSelectedCustomer(null);setCustomerSearch(event.target.value)}} placeholder="Nombre, DNI o RTN"/></label>{selectedCustomer&&<small className="pos-customer-selected">Seleccionado: {selectedCustomer.name}{selectedCustomer.wholesale?' · Cliente mayorista':''}</small>}{!selectedCustomer&&customerSearch.trim().length>=2&&<div className="pos-customer-results">{customerResults.map(customer=><button type="button" key={customer.id} onClick={()=>{setSelectedCustomer(customer);setCustomerSearch(customer.name);setCustomerResults([])}}><b>{customer.name}{customer.wholesale&&' · Mayorista'}</b><small>{customer.type==='NATURAL'?'Persona natural':'Persona jurídica'} · {customer.identityNumber||customer.taxId||customer.phone||'Sin identificación'}</small></button>)}{!customerResults.length&&<small>No se encontraron clientes.</small>}</div>}<button type="button" className="pos-customer-add" onClick={()=>{setCustomerForm({...emptyCustomer});setCustomerDialog(true)}}><Plus size={14}/> Registrar cliente</button></div>}
     {customerMode==='temporary'&&<label>Nombre para esta venta<input maxLength={160} value={customerSearch} onChange={event=>setCustomerSearch(event.target.value)} placeholder="Se guarda solo con la venta"/><small>No se agrega al catálogo de clientes.</small></label>}
     {customerMode==='none'&&!requireCustomer&&<small>La venta se registrará sin cliente.</small>}
    </fieldset><fieldset className="pos-payment"><legend>Forma de pago</legend><div role="group" aria-label="Forma de pago">{(['CASH','CARD','MIXED'] as const).map(method=><button type="button" key={method} className={paymentMethod===method?'selected':''} onClick={()=>setPaymentMethod(method)}>{method==='CASH'?'Efectivo':method==='CARD'?'Tarjeta':'Mixto'}</button>)}</div>
    {paymentMethod==='MIXED'&&<label>Efectivo aplicado<input type="number" min="0.01" max={total.toFixed(2)} step="0.01" value={cashAmount} onChange={event=>setCashAmount(event.target.value)} placeholder="L 0.00"/><small>Tarjeta: L {Math.max(0,total-(Number(cashAmount)||0)).toFixed(2)}</small></label>}
    {paymentMethod!=='CARD'&&<label>Dinero recibido<input type="number" min={cashApplied.toFixed(2)} step="0.01" value={cashTendered} onChange={event=>setCashTendered(event.target.value)} placeholder="L 0.00"/><small className={cashReceived<cashApplied?'':'pos-change'}>{cashReceived<cashApplied?'Falta efectivo por recibir: ': 'Cambio: '}L {cashReceived<cashApplied?(cashApplied-cashReceived).toFixed(2):cashChange.toFixed(2)}</small></label>}
     {(paymentMethod==='CARD'||paymentMethod==='MIXED')&&<label>Referencia del voucher físico<input maxLength={80} value={cardReference} onChange={event=>setCardReference(event.target.value)} placeholder="Autorización o número de recibo"/></label>}
    </fieldset><button type="button" disabled={!items.length||!shift.open||busy||!permissions.includes('sales.create')||requireCustomer&&!selectedCustomer&&!(customerMode==='temporary'&&customerSearch.trim())||paymentMethod!=='CARD'&&cashReceived<cashApplied||paymentMethod==='MIXED'&&(!cashAmount||Number(cashAmount)<=0||Number(cashAmount)>=total)} onClick={sale}>{busy?'Procesando...':'Registrar venta'}</button><small>Conserve el voucher físico del POS; no se almacenan datos de tarjeta.</small></div></section>
   </div>
  </>}
  {customerDialog&&<div className="pos-customer-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!customerSaving)setCustomerDialog(false)}}><section className="pos-customer-dialog" role="dialog" aria-modal="true" aria-labelledby="pos-customer-title"><div><h2 id="pos-customer-title">Registrar cliente</h2><button type="button" aria-label="Cerrar" disabled={customerSaving} onClick={()=>setCustomerDialog(false)}>×</button></div>{error&&<p className="pos-error" role="alert">{error}</p>}<form onSubmit={saveQuickCustomer}><label>Tipo de cliente<select value={customerForm.type} onChange={event=>setCustomerForm(current=>({...current,type:event.target.value as Customer['type'],identityNumber:event.target.value==='LEGAL'?'':current.identityNumber,commercialName:event.target.value==='NATURAL'?'':current.commercialName,contactName:event.target.value==='NATURAL'?'':current.contactName}))}><option value="NATURAL">Persona natural</option><option value="LEGAL">Persona jurídica</option></select></label><label>{customerForm.type==='NATURAL'?'Nombre completo':'Nombre o razón social'}<input required maxLength={160} value={customerForm.name} onChange={event=>setCustomerForm(current=>({...current,name:event.target.value}))}/></label><label className="pos-customer-wholesale"><input type="checkbox" checked={customerForm.wholesale} onChange={event=>setCustomerForm(current=>({...current,wholesale:event.target.checked}))}/> Cliente mayorista</label>{customerForm.type==='NATURAL'?<label>DNI<input maxLength={30} value={customerForm.identityNumber} onChange={event=>setCustomerForm(current=>({...current,identityNumber:event.target.value}))}/></label>:<><label>RTN<input maxLength={30} value={customerForm.taxId} onChange={event=>setCustomerForm(current=>({...current,taxId:event.target.value}))}/></label><label>Nombre comercial<input maxLength={160} value={customerForm.commercialName} onChange={event=>setCustomerForm(current=>({...current,commercialName:event.target.value}))}/></label><label>Persona de contacto<input maxLength={160} value={customerForm.contactName} onChange={event=>setCustomerForm(current=>({...current,contactName:event.target.value}))}/></label></>}<label>Teléfono<input maxLength={30} value={customerForm.phone} onChange={event=>setCustomerForm(current=>({...current,phone:event.target.value}))}/></label><label>Correo<input type="email" maxLength={254} value={customerForm.email} onChange={event=>setCustomerForm(current=>({...current,email:event.target.value}))}/></label><div><button type="submit" disabled={customerSaving}>{customerSaving?'Guardando...':'Guardar y seleccionar'}</button><button type="button" disabled={customerSaving} onClick={()=>setCustomerDialog(false)}>Cancelar</button></div></form></section></div>}
  {invoice&&<div className="sale-invoice-backdrop"><article className={`sale-invoice-sheet paper-${invoice.paperSize.toLowerCase()}`} role="dialog" aria-modal="true" aria-label={`Comprobante de venta ${invoice.id}`}><div className="sale-invoice-toolbar"><button type="button" onClick={()=>window.print()}>Imprimir de nuevo</button><button type="button" onClick={()=>setInvoice(null)}>Cerrar</button></div><header className="sale-invoice-header"><strong>{invoice.companyName}</strong>{invoice.legalName&&invoice.legalName!==invoice.companyName&&<span>{invoice.legalName}</span>}{invoice.companyTaxId&&<span>RTN: {invoice.companyTaxId}</span>}{invoice.companyAddress&&<span>{invoice.companyAddress}</span>}{invoice.companyPhone&&<span>Tel: {invoice.companyPhone}</span>}<hr/><strong>{invoice.branchName}</strong>{invoice.branchAddress&&<span>{invoice.branchAddress}</span>}{invoice.branchPhone&&<span>Tel: {invoice.branchPhone}</span>}<h1>COMPROBANTE DE VENTA</h1><b>DOCUMENTO NO FISCAL</b></header><section className="sale-invoice-meta"><div><span>Venta</span><strong>#{invoice.id}</strong></div><div><span>Fecha</span><strong>{new Date(invoice.createdAt).toLocaleString('es-HN')}</strong></div><div><span>Caja</span><strong>{invoice.registerName}</strong></div><div><span>Atendió</span><strong>{invoice.cashierName}</strong></div></section><section className="sale-invoice-customer"><strong>Cliente: {invoice.customerName||'Consumidor final'}</strong>{invoice.customerIdentity&&<span>DNI: {invoice.customerIdentity}</span>}{invoice.customerTaxId&&<span>RTN: {invoice.customerTaxId}</span>}</section><table className="sale-invoice-items"><thead><tr><th>Descripción</th><th>Cant.</th><th>Precio</th><th>Total</th></tr></thead><tbody>{invoice.items.map((item,index)=><tr key={`${item.sku}-${index}`}><td>{item.name}{item.unit&&<small>{item.unit}</small>}</td><td>{item.quantity.toLocaleString('es-HN',{maximumFractionDigits:3})}</td><td>L {item.unitPrice.toFixed(2)}</td><td>L {item.total.toFixed(2)}</td></tr>)}</tbody></table><div className="sale-invoice-total"><span>TOTAL</span><strong>L {invoice.total.toFixed(2)}</strong></div><section className="sale-invoice-payments"><strong>Pagos</strong>{invoice.payments.map((payment,index)=><div key={`${payment.method}-${index}`}><span>{payment.method==='CASH'?'Efectivo':'Tarjeta'}{payment.receiptReference&&` · ${payment.receiptReference}`}</span><b>L {payment.amount.toFixed(2)}</b></div>)}{invoice.payments.some(payment=>payment.method==='CASH'&&payment.changeAmount>0)&&<div><span>Cambio</span><b>L {invoice.payments.reduce((sum,payment)=>sum+payment.changeAmount,0).toFixed(2)}</b></div>}</section><footer>Este comprobante no es factura fiscal ni sustituye un documento autorizado por el SAR.</footer></article></div>}
 </div>;
}