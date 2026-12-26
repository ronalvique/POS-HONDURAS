import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {ArrowRightLeft,ChevronLeft,ChevronRight,PackagePlus,RefreshCw,Save,Search,X} from 'lucide-react';
import './products.css';

type Branch={id:number;name:string;companyId:number;companyName:string};
type Unit={id:number;name:string;abbreviation:string;active:boolean};
type Item={id:number;sku:string;name:string;category:string;unitId:number;itemType:string;purchasePrice:string;wholesalePrice:string;price:string;taxRate:string;taxCategory:string;active:boolean};
type InventoryItem=Item&{stock:string};
const empty:Item={id:0,sku:'',name:'',category:'',unitId:0,itemType:'PRODUCT',purchasePrice:'0.00',wholesalePrice:'0.00',price:'0.00',taxRate:'0',taxCategory:'EXEMPT',active:true};

async function api(path:string,method='GET',body?:unknown){
 const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Error HTTP '+response.status);
 return data;
}

export default function Products(){
 const[branches,setBranches]=useState<Branch[]>([]),[units,setUnits]=useState<Unit[]>([]),[branch,setBranch]=useState(0),[items,setItems]=useState<Item[]>([]),[enabled,setEnabled]=useState<number[]>([]),[inventory,setInventory]=useState<InventoryItem[]>([]),[stockTracking,setStockTracking]=useState(true),[initialStock,setInitialStock]=useState('');
 const[form,setForm]=useState<Item>(empty),[stock,setStock]=useState<Record<number,string>>({}),[destination,setDestination]=useState(0),[transferProduct,setTransferProduct]=useState(0),[transferQuantity,setTransferQuantity]=useState('1');
 const[error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(false),[action,setAction]=useState<'product'|'transfer'|null>(null),[query,setQuery]=useState(''),[page,setPage]=useState(1);

 const refresh=async(id:number)=>{
  const [catalog,assigned,stockItems]=await Promise.all([api('catalog/items'),api(`catalog/branches/${id}/items`),api(`catalog/branches/${id}/inventory`)]);
  setItems(catalog);setEnabled(assigned);setInventory(stockItems);
 };
 useEffect(()=>{Promise.all([api('catalog/branches'),api('catalog/units'),api('catalog/settings')]).then(([list,configuredUnits,settings]:[Branch[],Unit[],{inventoryTracking:boolean}])=>{setBranches(list);setUnits(configuredUnits);setStockTracking(settings.inventoryTracking);if(list.length){setBranch(list[0].id);setDestination(list.find(b=>b.id!==list[0].id)?.id||0)}}).catch(e=>setError(String(e)))},[]);
 useEffect(()=>{if(branch)refresh(branch).catch(e=>setError(String(e)))},[branch]);

 const act=async(fn:()=>Promise<unknown>,message:string)=>{
  setError('');setNotice('');setLoading(true);
  try{await fn();setNotice(message);if(branch)await refresh(branch);return true}catch(e){setError(String(e));return false}finally{setLoading(false)}
 };
 const field=(key:keyof Item,value:Item[keyof Item])=>setForm(current=>({...current,[key]:value}));
 const assignedInventory=inventory.filter(item=>item.active&&item.itemType==='PRODUCT'&&Number(item.stock)>0);
 const normalizedQuery=query.trim().toLocaleLowerCase();
 const filteredItems=items.filter(item=>[item.name,item.sku].some(value=>value.toLocaleLowerCase().includes(normalizedQuery)));
 const pageSize=20;
 const pageCount=Math.max(1,Math.ceil(filteredItems.length/pageSize));
 const pageItems=filteredItems.slice((page-1)*pageSize,page*pageSize);
 const closeAction=()=>{if(!loading)setAction(null)};
 const saveProduct=async(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(!form.id&&stockTracking&&form.itemType==='PRODUCT'&&initialStock.trim()===''){setError('Ingresa la existencia inicial para esta sucursal');return}
  const saved=await act(async()=>{
   const data=await api('catalog/items'+(form.id?'/'+form.id:''),form.id?'PUT':'POST',{...form,taxRate:form.taxRate||'0'});
   const productId=form.id||data.id;
   await api(`catalog/branches/${branch}/items/${productId}`,'PUT',{enabled:true});
   if(!form.id&&stockTracking&&form.itemType==='PRODUCT')await api('pos/stock','PUT',{branchId:branch,productId,quantity:Number(initialStock)});
  },'Producto guardado en el catálogo y habilitado en esta sucursal');
  if(saved){setForm(empty);setInitialStock('');setAction(null)}
 };
 useEffect(()=>{if(page>pageCount)setPage(pageCount)},[page,pageCount]);
 useEffect(()=>{if(!action)return;const onKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!loading)setAction(null)};window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown)},[action,loading]);

 return <div className="products-page">
  <div className="products-toolbar">
  <label>Sucursal activa<select value={branch} onChange={e=>{const selected=Number(e.target.value);setForm(empty);setAction(null);setQuery('');setPage(1);setTransferProduct(0);setDestination(branches.find(item=>item.id!==selected)?.id||0);setBranch(selected)}}><option value={0}>Seleccionar sucursal</option>{branches.map(item=><option key={item.id} value={item.id}>{item.companyName} / {item.name}</option>)}</select></label>
   <div className="products-toolbar-actions">
    <button type="button" onClick={()=>{setForm(empty);setInitialStock('');setAction('product')}} disabled={!branch||loading}><PackagePlus size={16}/> Nuevo producto</button>
    {stockTracking&&<button type="button" onClick={()=>setAction('transfer')} disabled={!branch||loading||!branches.some(item=>item.id!==branch)}><ArrowRightLeft size={16}/> Transferir</button>}
    <button type="button" aria-label="Actualizar inventario" title="Actualizar inventario" onClick={()=>branch&&act(()=>refresh(branch),'Inventario actualizado')} disabled={!branch||loading}><RefreshCw size={16}/></button>
   </div>
  </div>
  {error&&!action&&<div role="alert" className="products-error">{error}</div>}{notice&&<div role="status" className="products-success">{notice}</div>}
  {branch>0&&<>
   <section className="products-card">
    <div className="products-list-header"><h2><PackagePlus size={18}/> Productos y existencias</h2><label className="products-search"><Search size={17}/><input type="search" aria-label="Buscar productos" placeholder="Buscar por nombre o SKU" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label></div>
    <div className="products-scroll"><table><thead><tr><th>Producto</th><th>Precios</th><th>Impuesto</th><th>Existencia</th><th>Disponible aquí</th><th>Acciones</th></tr></thead><tbody>
    {pageItems.map(item=>{const assigned=enabled.includes(item.id),quantity=inventory.find(row=>row.id===item.id)?.stock||'0';return <tr key={item.id}>
      <td><b>{item.name}</b><small>{item.sku}{units.find(unit=>unit.id===item.unitId)?' · '+(units.find(unit=>unit.id===item.unitId)?.abbreviation||units.find(unit=>unit.id===item.unitId)?.name):''}</small></td>
      <td>Base normal L {item.price}<small>Mayoreo L {item.wholesalePrice} · Compra L {item.purchasePrice}</small></td>
      <td>{item.taxCategory==='ZERO_RATE'?'Alícuota 0%':item.taxCategory==='TAXABLE_15'?'Gravado 15%':item.taxCategory==='TAXABLE_18'?'Gravado 18%':item.taxCategory==='TAXABLE_CUSTOM'?`Gravado ${item.taxRate}%`:'Exento'}</td>
      <td>{!stockTracking?'No controlada':item.itemType==='SERVICE'?'Servicio':assigned?quantity:'No asignado'}</td>
      <td><label className="products-inline"><input type="checkbox" checked={assigned} onChange={e=>act(()=>api(`catalog/branches/${branch}/items/${item.id}`,'PUT',{enabled:e.target.checked}),e.target.checked?'Producto habilitado':'Producto deshabilitado')}/> Disponible</label></td>
        <td><button type="button" onClick={()=>{setForm({...item});setStock(current=>({...current,[item.id]:''}));setAction('product')}}>Editar</button></td>
     </tr>})}
      {!items.length&&<tr><td colSpan={6}>No hay productos en el catálogo.</td></tr>}
      {items.length>0&&!filteredItems.length&&<tr><td colSpan={6}>No hay productos que coincidan con “{query}”.</td></tr>}
    </tbody></table></div>
    {filteredItems.length>0&&<div className="products-pagination"><span>Mostrando {(page-1)*pageSize+1}–{Math.min(page*pageSize,filteredItems.length)} de {filteredItems.length}</span><div><button type="button" aria-label="Página anterior" title="Página anterior" disabled={page===1} onClick={()=>setPage(current=>current-1)}><ChevronLeft size={17}/></button><span>Página {page} de {pageCount}</span><button type="button" aria-label="Página siguiente" title="Página siguiente" disabled={page===pageCount} onClick={()=>setPage(current=>current+1)}><ChevronRight size={17}/></button></div></div>}
   </section>
  </>}
      {action&&<div className="products-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)closeAction()}}>
       <section className="products-modal" role="dialog" aria-modal="true" aria-labelledby="products-modal-title">
      <div className="products-modal-heading"><h2 id="products-modal-title">{action==='product'?(form.id?'Editar producto':'Nuevo producto'):'Transferir entre sucursales'}</h2><button type="button" aria-label="Cerrar" title="Cerrar" onClick={closeAction} disabled={loading}><X size={18}/></button></div>
      {error&&<div role="alert" className="products-error">{error}</div>}
      {action==='product'?<form onSubmit={saveProduct}>
       <div className="products-grid">
        <label>Código / SKU<input required value={form.sku} onChange={e=>field('sku',e.target.value)}/></label>
        <label>Nombre<input required value={form.name} onChange={e=>field('name',e.target.value)}/></label>
        <label>Unidad de medida<select value={form.unitId||''} onChange={e=>field('unitId',Number(e.target.value))}><option value="">Sin unidad</option>{units.map(unit=><option key={unit.id} value={unit.id} disabled={!unit.active&&unit.id!==form.unitId}>{unit.name}{unit.abbreviation?' ('+unit.abbreviation+')':''}{unit.active?'':' (inactiva)'}</option>)}</select></label>
        <label>Tipo<select value={form.itemType} onChange={e=>setForm(current=>({...current,itemType:e.target.value}))}><option value="PRODUCT">Producto</option><option value="SERVICE">Servicio</option></select></label>
        <label>Precio de compra<input type="number" min="0" step="0.01" required value={form.purchasePrice} onChange={e=>field('purchasePrice',e.target.value)}/></label>
        <label>Precio de mayoreo<input type="number" min="0" step="0.01" required value={form.wholesalePrice} onChange={e=>field('wholesalePrice',e.target.value)}/></label>
        <label>Precio base normal (sin ISV)<input type="number" min="0" step="0.01" required value={form.price} onChange={e=>field('price',e.target.value)}/></label>
        <label>Tratamiento de ISV<select value={form.taxCategory} onChange={e=>{const taxCategory=e.target.value;setForm(current=>({...current,taxCategory,taxRate:taxCategory==='TAXABLE_15'?'15':taxCategory==='TAXABLE_18'?'18':taxCategory==='TAXABLE_CUSTOM'?(Number(current.taxRate)>0?current.taxRate:'1'):'0'}))}}><option value="EXEMPT">Exento</option><option value="ZERO_RATE">Alícuota cero</option><option value="TAXABLE_15">Gravado 15%</option><option value="TAXABLE_18">Gravado 18%</option><option value="TAXABLE_CUSTOM">Gravado con tasa personalizada</option></select>{form.taxCategory==='TAXABLE_CUSTOM'&&<input aria-label="Tasa personalizada de ISV" type="number" min="0.01" max="100" step="0.01" value={form.taxRate} onChange={e=>field('taxRate',e.target.value)}/>}</label>
       </div>
      <div className="products-options"><label><input type="checkbox" checked={form.active} onChange={e=>field('active',e.target.checked)}/> Producto activo</label></div>
          {!form.id&&stockTracking&&form.itemType==='PRODUCT'&&<label className="products-initial-stock">Existencia inicial en {branches.find(item=>item.id===branch)?.name||'esta sucursal'}<input aria-label="Existencia inicial" type="number" min="0" step="0.001" required value={initialStock} onChange={event=>setInitialStock(event.target.value)}/></label>}
          {form.id>0&&stockTracking&&form.itemType==='PRODUCT'&&<div className="products-stock-editor"><div><b>Existencia en esta sucursal</b><small>Actual: {enabled.includes(form.id)?inventory.find(item=>item.id===form.id)?.stock||'0':'Producto no disponible en esta sucursal'}</small></div>{enabled.includes(form.id)?<><label>Nueva existencia<input aria-label="Nueva existencia" type="number" min="0" step="0.001" placeholder="Cantidad" value={stock[form.id]??''} onChange={e=>setStock(current=>({...current,[form.id]:e.target.value}))}/></label><button type="button" disabled={loading||stock[form.id]===''||stock[form.id]===undefined} onClick={async()=>{const saved=await act(()=>api('pos/stock','PUT',{branchId:branch,productId:form.id,quantity:Number(stock[form.id])}),'Existencia ajustada');if(saved)setStock(current=>({...current,[form.id]:''}))}}>Ajustar existencia</button></>:<small>Guarda el producto para habilitarlo en esta sucursal antes de ajustar existencias.</small>}</div>}
       <div className="products-actions"><button className="products-primary" disabled={loading}><Save size={16}/> Guardar producto</button><button type="button" onClick={closeAction} disabled={loading}>Cancelar</button></div>
      </form>:<form className="products-transfer" onSubmit={async event=>{event.preventDefault();const moved=await act(()=>api('catalog/transfers','POST',{sourceBranchId:branch,destinationBranchId:destination,productId:transferProduct,quantity:Number(transferQuantity)}),'Transferencia completada');if(moved){setTransferProduct(0);setTransferQuantity('1');setAction(null)}}}>
       <label>Producto<select required value={transferProduct||''} onChange={e=>setTransferProduct(Number(e.target.value))}><option value="">Seleccionar producto con existencia</option>{assignedInventory.map(item=><option value={item.id} key={item.id}>{item.name} · disponible: {item.stock}</option>)}</select></label>
       <label>Destino<select required value={destination||''} onChange={e=>setDestination(Number(e.target.value))}><option value="">Seleccionar sucursal destino</option>{branches.filter(item=>item.id!==branch).map(item=><option value={item.id} key={item.id}>{item.companyName} / {item.name}</option>)}</select></label>
       <label>Cantidad<input type="number" min="0.001" step="0.001" required value={transferQuantity} onChange={e=>setTransferQuantity(e.target.value)}/></label>
       <div className="products-actions"><button className="products-primary" disabled={loading||!destination||!assignedInventory.length}><ArrowRightLeft size={16}/> Transferir</button><button type="button" onClick={closeAction} disabled={loading}>Cancelar</button></div>
      </form>}
       </section>
      </div>}
 </div>;
}