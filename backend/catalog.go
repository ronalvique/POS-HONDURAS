package main

import (
 "context"
 "encoding/json"
    "fmt"
 "net/http"
 "strconv"
 "strings"
 "time"
 "github.com/jackc/pgx/v5/pgxpool"
)

type catalogItem struct {
 ID int64 `json:"id"`
 SKU string `json:"sku"`
 Name string `json:"name"`
 Category string `json:"category"`
 ItemType string `json:"itemType"`
 PurchasePrice string `json:"purchasePrice"`
 WholesalePrice string `json:"wholesalePrice"`
 Price string `json:"price"`
 TaxRate string `json:"taxRate"`
 TaxCategory string `json:"taxCategory"`
 Active bool `json:"active"`
 UnitID int64 `json:"unitId"`
}
func catalogBranchAllowed(r *http.Request,db *pgxpool.Pool,branchID int64)bool{
    u:=r.Context().Value(userKey).(Identity)
    var ok bool
    err:=db.QueryRow(r.Context(),`SELECT EXISTS(SELECT 1 FROM branches b JOIN companies c ON c.id=b.company_id WHERE b.id=$1 AND b.active AND c.active AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=$2 AND ro.code='ADMIN') OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$2 AND ub.branch_id=b.id)))`,branchID,u.ID).Scan(&ok)
    return err==nil&&ok
}
func inventoryTrackingEnabled(ctx context.Context,db *pgxpool.Pool)(bool,error){
 var enabled bool
 err:=db.QueryRow(ctx,`SELECT value FROM app_settings WHERE key='inventory_tracking'`).Scan(&enabled)
 return enabled,err
}
func customerRequired(ctx context.Context,db *pgxpool.Pool)(bool,error){
 var required bool
 err:=db.QueryRow(ctx,`SELECT value FROM app_settings WHERE key='require_customer'`).Scan(&required)
 return required,err
}
type generalSettings struct {
 InventoryTracking bool `json:"inventoryTracking"`
 InvoicePaperSize string `json:"invoicePaperSize"`
 CAIEnabled bool `json:"caiEnabled"`
 CAICode string `json:"caiCode"`
 CAIExpirationDate string `json:"caiExpirationDate"`
 CAIDocumentType string `json:"caiDocumentType"`
 CAIEstablishment string `json:"caiEstablishment"`
 CAIEmissionPoint string `json:"caiEmissionPoint"`
 CAIRangeStart string `json:"caiRangeStart"`
 CAIRangeEnd string `json:"caiRangeEnd"`
}
func catalogSettings(ctx context.Context,db *pgxpool.Pool)(generalSettings,error){
 var settings generalSettings
 err:=db.QueryRow(ctx,`SELECT (SELECT value FROM app_settings WHERE key='inventory_tracking'),invoice_paper_size,cai_enabled,cai_code,COALESCE(to_char(cai_expiration_date,'YYYY-MM-DD'),''),cai_document_type,cai_establishment,cai_emission_point,cai_range_start,cai_range_end FROM print_settings WHERE singleton=TRUE`).Scan(&settings.InventoryTracking,&settings.InvoicePaperSize,&settings.CAIEnabled,&settings.CAICode,&settings.CAIExpirationDate,&settings.CAIDocumentType,&settings.CAIEstablishment,&settings.CAIEmissionPoint,&settings.CAIRangeStart,&settings.CAIRangeEnd)
 return settings,err
}
type branchCAISetting struct {
 BranchID int64 `json:"branchId"`
 BranchName string `json:"branchName"`
 CompanyName string `json:"companyName"`
 Configured bool `json:"configured"`
 CAIEnabled bool `json:"caiEnabled"`
 CAICode string `json:"caiCode"`
 CAIExpirationDate string `json:"caiExpirationDate"`
 CAIDocumentType string `json:"caiDocumentType"`
 CAIEstablishment string `json:"caiEstablishment"`
 CAIEmissionPoint string `json:"caiEmissionPoint"`
 CAIRangeStart string `json:"caiRangeStart"`
 CAIRangeEnd string `json:"caiRangeEnd"`
}
func catalogCAIRoutes(mux *http.ServeMux,db *pgxpool.Pool){
 mux.HandleFunc("GET /api/catalog/cai-settings",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
  user:=r.Context().Value(userKey).(Identity)
  rows,err:=db.Query(r.Context(),`SELECT b.id,b.name,c.trade_name,cs.branch_id IS NOT NULL,COALESCE(cs.cai_enabled,FALSE),COALESCE(cs.cai_code,''),COALESCE(to_char(cs.cai_expiration_date,'YYYY-MM-DD'),''),COALESCE(cs.cai_document_type,'FACTURA'),COALESCE(cs.cai_establishment,''),COALESCE(cs.cai_emission_point,''),COALESCE(cs.cai_range_start,''),COALESCE(cs.cai_range_end,'') FROM branches b JOIN companies c ON c.id=b.company_id LEFT JOIN branch_cai_settings cs ON cs.branch_id=b.id WHERE b.active AND c.active AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=$1 AND ro.code='ADMIN') OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$1 AND ub.branch_id=b.id)) ORDER BY c.trade_name,b.name`,user.ID)
  if err!=nil{respond(w,500,map[string]string{"error":"Error consultando CAI por sucursal"});return};defer rows.Close()
  result:=[]branchCAISetting{};for rows.Next(){var item branchCAISetting;if err=rows.Scan(&item.BranchID,&item.BranchName,&item.CompanyName,&item.Configured,&item.CAIEnabled,&item.CAICode,&item.CAIExpirationDate,&item.CAIDocumentType,&item.CAIEstablishment,&item.CAIEmissionPoint,&item.CAIRangeStart,&item.CAIRangeEnd);err!=nil{respond(w,500,map[string]string{"error":"Error leyendo CAI por sucursal"});return};result=append(result,item)};if rows.Err()!=nil{respond(w,500,map[string]string{"error":"Error leyendo CAI por sucursal"});return};respond(w,200,result)
 }))
 mux.HandleFunc("PUT /api/catalog/branches/{id}/cai-settings",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return}
  branchID,parseErr:=strconv.ParseInt(r.PathValue("id"),10,64);if parseErr!=nil||branchID<=0{respond(w,400,map[string]string{"error":"Sucursal inválida"});return};if !catalogBranchAllowed(r,db,branchID){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return}
  var item branchCAISetting;if json.NewDecoder(http.MaxBytesReader(w,r.Body,8192)).Decode(&item)!=nil{respond(w,400,map[string]string{"error":"Configuración de CAI inválida"});return}
  item.CAICode=strings.TrimSpace(item.CAICode);item.CAIExpirationDate=strings.TrimSpace(item.CAIExpirationDate);item.CAIDocumentType=strings.TrimSpace(item.CAIDocumentType);item.CAIEstablishment=strings.TrimSpace(item.CAIEstablishment);item.CAIEmissionPoint=strings.TrimSpace(item.CAIEmissionPoint);item.CAIRangeStart=strings.TrimSpace(item.CAIRangeStart);item.CAIRangeEnd=strings.TrimSpace(item.CAIRangeEnd)
  if item.CAIEnabled&&(item.CAICode==""||item.CAIExpirationDate==""||item.CAIDocumentType==""||item.CAIEstablishment==""||item.CAIEmissionPoint==""||item.CAIRangeStart==""||item.CAIRangeEnd==""){respond(w,400,map[string]string{"error":"Completa todos los datos requeridos del CAI para esta sucursal"});return}
  if item.CAIExpirationDate!=""{if _,err:=time.Parse("2006-01-02",item.CAIExpirationDate);err!=nil{respond(w,400,map[string]string{"error":"Fecha límite del CAI inválida"});return}}
  if len(item.CAICode)>80||len(item.CAIDocumentType)>30||len(item.CAIEstablishment)>30||len(item.CAIEmissionPoint)>30||len(item.CAIRangeStart)>80||len(item.CAIRangeEnd)>80{respond(w,400,map[string]string{"error":"Los datos del CAI exceden el tamaño permitido"});return}
  if !item.CAIEnabled{item.CAICode="";item.CAIExpirationDate="";item.CAIDocumentType="FACTURA";item.CAIEstablishment="";item.CAIEmissionPoint="";item.CAIRangeStart="";item.CAIRangeEnd=""}
  _,err:=db.Exec(r.Context(),`INSERT INTO branch_cai_settings(branch_id,cai_enabled,cai_code,cai_expiration_date,cai_document_type,cai_establishment,cai_emission_point,cai_range_start,cai_range_end,updated_at) VALUES($1,$2,$3,NULLIF($4,'')::date,$5,$6,$7,$8,$9,now()) ON CONFLICT(branch_id) DO UPDATE SET cai_enabled=EXCLUDED.cai_enabled,cai_code=EXCLUDED.cai_code,cai_expiration_date=EXCLUDED.cai_expiration_date,cai_document_type=EXCLUDED.cai_document_type,cai_establishment=EXCLUDED.cai_establishment,cai_emission_point=EXCLUDED.cai_emission_point,cai_range_start=EXCLUDED.cai_range_start,cai_range_end=EXCLUDED.cai_range_end,updated_at=now()`,branchID,item.CAIEnabled,item.CAICode,item.CAIExpirationDate,item.CAIDocumentType,item.CAIEstablishment,item.CAIEmissionPoint,item.CAIRangeStart,item.CAIRangeEnd)
  if err!=nil{respond(w,500,map[string]string{"error":"No se pudo guardar el CAI de la sucursal"});return};user:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,user.ID,"branch.cai.update",fmt.Sprintf("branch=%d enabled=%t",branchID,item.CAIEnabled));respond(w,200,map[string]bool{"ok":true})
 }))
}
func catalogRoutes(mux *http.ServeMux,db *pgxpool.Pool,hub *Hub){
 catalogUnitRoutes(mux,db)
 catalogCAIRoutes(mux,db)
 mux.HandleFunc("GET /api/catalog/customer-settings",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){required,err:=customerRequired(r.Context(),db);if err!=nil{respond(w,500,map[string]string{"error":"Error consultando configuración de clientes"});return};respond(w,200,map[string]bool{"requireCustomer":required})}))
 mux.HandleFunc("PUT /api/catalog/customer-settings",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return};var v struct{RequireCustomer *bool `json:"requireCustomer"`};if json.NewDecoder(http.MaxBytesReader(w,r.Body,2048)).Decode(&v)!=nil||v.RequireCustomer==nil{respond(w,400,map[string]string{"error":"Configuración de cliente inválida"});return};_,err:=db.Exec(r.Context(),`INSERT INTO app_settings(key,value) VALUES('require_customer',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`,*v.RequireCustomer);if err!=nil{respond(w,500,map[string]string{"error":"No se pudo guardar la configuración de clientes"});return};actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"settings.require_customer",fmt.Sprint(*v.RequireCustomer));respond(w,200,map[string]bool{"requireCustomer":*v.RequireCustomer})}))
 mux.HandleFunc("GET /api/catalog/settings",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){settings,err:=catalogSettings(r.Context(),db);if err!=nil{respond(w,500,map[string]string{"error":"Error consultando configuración"});return};respond(w,200,settings)}))
 mux.HandleFunc("PUT /api/catalog/settings",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return};var v struct{InventoryTracking *bool `json:"inventoryTracking"`;InvoicePaperSize *string `json:"invoicePaperSize"`;CAIEnabled *bool `json:"caiEnabled"`;CAICode *string `json:"caiCode"`;CAIExpirationDate *string `json:"caiExpirationDate"`;CAIDocumentType *string `json:"caiDocumentType"`;CAIEstablishment *string `json:"caiEstablishment"`;CAIEmissionPoint *string `json:"caiEmissionPoint"`;CAIRangeStart *string `json:"caiRangeStart"`;CAIRangeEnd *string `json:"caiRangeEnd"`};if json.NewDecoder(http.MaxBytesReader(w,r.Body,8192)).Decode(&v)!=nil||v.InventoryTracking==nil&&v.InvoicePaperSize==nil&&v.CAIEnabled==nil{respond(w,400,map[string]string{"error":"Configuración inválida"});return};if v.InvoicePaperSize!=nil{*v.InvoicePaperSize=strings.TrimSpace(*v.InvoicePaperSize);if *v.InvoicePaperSize!="LETTER"&&*v.InvoicePaperSize!="THERMAL_58"&&*v.InvoicePaperSize!="THERMAL_80"{respond(w,400,map[string]string{"error":"Tamaño de papel no válido"});return}};caiCode,caiExpiry,caiDocType,caiEstablishment,caiEmissionPoint,caiRangeStart,caiRangeEnd:="","","FACTURA","","","","";if v.CAIEnabled!=nil{if v.CAICode!=nil{caiCode=strings.TrimSpace(*v.CAICode)};if v.CAIExpirationDate!=nil{caiExpiry=strings.TrimSpace(*v.CAIExpirationDate)};if v.CAIDocumentType!=nil{caiDocType=strings.TrimSpace(*v.CAIDocumentType)};if v.CAIEstablishment!=nil{caiEstablishment=strings.TrimSpace(*v.CAIEstablishment)};if v.CAIEmissionPoint!=nil{caiEmissionPoint=strings.TrimSpace(*v.CAIEmissionPoint)};if v.CAIRangeStart!=nil{caiRangeStart=strings.TrimSpace(*v.CAIRangeStart)};if v.CAIRangeEnd!=nil{caiRangeEnd=strings.TrimSpace(*v.CAIRangeEnd)};if *v.CAIEnabled&&(caiCode==""||caiExpiry==""||caiDocType==""||caiEstablishment==""||caiEmissionPoint==""||caiRangeStart==""||caiRangeEnd==""){respond(w,400,map[string]string{"error":"Completa todos los datos requeridos del CAI"});return};if caiExpiry!=""{if _,err:=time.Parse("2006-01-02",caiExpiry);err!=nil{respond(w,400,map[string]string{"error":"Fecha límite del CAI inválida"});return}};if len(caiCode)>80||len(caiDocType)>30||len(caiEstablishment)>30||len(caiEmissionPoint)>30||len(caiRangeStart)>80||len(caiRangeEnd)>80{respond(w,400,map[string]string{"error":"Los datos del CAI exceden el tamaño permitido"});return}};tx,err:=db.Begin(r.Context());if err!=nil{respond(w,500,map[string]string{"error":"No se pudo iniciar la actualización"});return};defer tx.Rollback(r.Context());if v.InventoryTracking!=nil{_,err=tx.Exec(r.Context(),`INSERT INTO app_settings(key,value) VALUES('inventory_tracking',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value`,*v.InventoryTracking)};if err==nil&&v.InvoicePaperSize!=nil{_,err=tx.Exec(r.Context(),`UPDATE print_settings SET invoice_paper_size=$1 WHERE singleton=TRUE`,*v.InvoicePaperSize)};if err==nil&&v.CAIEnabled!=nil{_,err=tx.Exec(r.Context(),`UPDATE print_settings SET cai_enabled=$1,cai_code=$2,cai_expiration_date=NULLIF($3,'')::date,cai_document_type=$4,cai_establishment=$5,cai_emission_point=$6,cai_range_start=$7,cai_range_end=$8 WHERE singleton=TRUE`,*v.CAIEnabled,caiCode,caiExpiry,caiDocType,caiEstablishment,caiEmissionPoint,caiRangeStart,caiRangeEnd)};if err!=nil{respond(w,500,map[string]string{"error":"No se pudo guardar la configuración"});return};if err=tx.Commit(r.Context());err!=nil{respond(w,500,map[string]string{"error":"No se pudo confirmar la configuración"});return};settings,err:=catalogSettings(r.Context(),db);if err!=nil{respond(w,500,map[string]string{"error":"Error leyendo la configuración guardada"});return};actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"settings.update",fmt.Sprintf("inventory=%t paper=%s cai=%t",settings.InventoryTracking,settings.InvoicePaperSize,settings.CAIEnabled));respond(w,200,settings)}))
 mux.HandleFunc("GET /api/catalog/branches",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
        u:=r.Context().Value(userKey).(Identity)
        rows,err:=db.Query(r.Context(),`SELECT b.id,b.name,b.company_id,c.trade_name FROM branches b JOIN companies c ON c.id=b.company_id WHERE b.active AND c.active AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=$1 AND ro.code='ADMIN') OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$1 AND ub.branch_id=b.id)) ORDER BY c.trade_name,b.name`,u.ID)
        if err!=nil{respond(w,500,map[string]string{"error":"Error consultando sucursales"});return};defer rows.Close()
        out:=[]map[string]any{};for rows.Next(){var id,companyID int64;var name,companyName string;if rows.Scan(&id,&name,&companyID,&companyName)!=nil{respond(w,500,map[string]string{"error":"Error leyendo sucursales"});return};out=append(out,map[string]any{"id":id,"name":name,"companyId":companyID,"companyName":companyName})};respond(w,200,out)
 }))
 mux.HandleFunc("GET /api/catalog/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
    rows,err:=db.Query(r.Context(),`SELECT id,sku,name,category,item_type,purchase_price::text,wholesale_price::text,price::text,tax_rate::text,tax_category,active,COALESCE(unit_id,0) FROM products ORDER BY name`)
  if err!=nil{respond(w,500,map[string]string{"error":"Error consultando artículos"});return};defer rows.Close()
    items:=[]catalogItem{};for rows.Next(){var x catalogItem;if err=rows.Scan(&x.ID,&x.SKU,&x.Name,&x.Category,&x.ItemType,&x.PurchasePrice,&x.WholesalePrice,&x.Price,&x.TaxRate,&x.TaxCategory,&x.Active,&x.UnitID);err!=nil{respond(w,500,map[string]string{"error":"Error leyendo artículos"});return};items=append(items,x)};respond(w,200,items)
 }))
 save:=func(w http.ResponseWriter,r *http.Request,id int64){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return}
  var x catalogItem;if json.NewDecoder(http.MaxBytesReader(w,r.Body,8192)).Decode(&x)!=nil{respond(w,400,map[string]string{"error":"JSON inválido"});return}
  x.SKU=strings.TrimSpace(x.SKU);x.Name=strings.TrimSpace(x.Name)
    if x.SKU==""||x.Name==""||x.UnitID<0||(x.ItemType!="PRODUCT"&&x.ItemType!="SERVICE"){respond(w,400,map[string]string{"error":"Código, nombre, unidad y tipo válidos requeridos"});return}
    if x.UnitID>0{var active bool;if err:=db.QueryRow(r.Context(),`SELECT active FROM product_units WHERE id=$1`,x.UnitID).Scan(&active);err!=nil{respond(w,400,map[string]string{"error":"La unidad no existe"});return};if !active{var currentUnitID int64;if id==0||db.QueryRow(r.Context(),`SELECT COALESCE(unit_id,0) FROM products WHERE id=$1`,id).Scan(&currentUnitID)!=nil||currentUnitID!=x.UnitID{respond(w,400,map[string]string{"error":"La unidad está inactiva; elige una unidad activa"});return}}}
  for _,s:=range []string{x.PurchasePrice,x.WholesalePrice,x.Price,x.TaxRate}{v,e:=strconv.ParseFloat(s,64);if e!=nil||v<0||v>100000000{respond(w,400,map[string]string{"error":"Importe inválido"});return}}
  tax,_:=strconv.ParseFloat(x.TaxRate,64);if tax>100{respond(w,400,map[string]string{"error":"Impuesto inválido"});return}
  if x.TaxCategory==""{switch tax{case 0:x.TaxCategory="EXEMPT";case 15:x.TaxCategory="TAXABLE_15";case 18:x.TaxCategory="TAXABLE_18";default:x.TaxCategory="TAXABLE_CUSTOM"}}
  switch x.TaxCategory{case "EXEMPT","ZERO_RATE":tax=0;case "TAXABLE_15":tax=15;case "TAXABLE_18":tax=18;case "TAXABLE_CUSTOM":if tax<=0{respond(w,400,map[string]string{"error":"La tasa personalizada debe ser mayor que cero"});return};default:respond(w,400,map[string]string{"error":"Clasificación tributaria inválida"});return}
  x.TaxRate=strconv.FormatFloat(tax,'f',2,64)
  var err error
    if id==0{err=db.QueryRow(r.Context(),`INSERT INTO products(sku,name,category,item_type,purchase_price,wholesale_price,price,tax_rate,tax_category,active,unit_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NULLIF($11,0)) RETURNING id`,x.SKU,x.Name,x.Category,x.ItemType,x.PurchasePrice,x.WholesalePrice,x.Price,x.TaxRate,x.TaxCategory,x.Active,x.UnitID).Scan(&id)}else{var tag interface{RowsAffected() int64};tag,err=db.Exec(r.Context(),`UPDATE products SET sku=$1,name=$2,category=$3,item_type=$4,purchase_price=$5,wholesale_price=$6,price=$7,tax_rate=$8,tax_category=$9,active=$10,unit_id=NULLIF($11,0) WHERE id=$12`,x.SKU,x.Name,x.Category,x.ItemType,x.PurchasePrice,x.WholesalePrice,x.Price,x.TaxRate,x.TaxCategory,x.Active,x.UnitID,id);if err==nil&&tag.RowsAffected()==0{respond(w,404,map[string]string{"error":"No encontrado"});return}}
  if err!=nil{respond(w,409,map[string]string{"error":"No se pudo guardar (código duplicado o datos inválidos)"});return}
  actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"catalog.save",strconv.FormatInt(id,10));respond(w,200,map[string]any{"id":id})
 }
 mux.HandleFunc("POST /api/catalog/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){save(w,r,0)}))
 mux.HandleFunc("PUT /api/catalog/items/{id}",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};save(w,r,id)}))
 mux.HandleFunc("GET /api/catalog/branches/{id}/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};if !catalogBranchAllowed(r,db,id){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return};rows,e:=db.Query(r.Context(),`SELECT product_id FROM branch_items WHERE branch_id=$1 AND enabled`,id);if e!=nil{respond(w,500,map[string]string{"error":"Error consultando asignaciones"});return};defer rows.Close();ids:=[]int64{};for rows.Next(){var p int64;if rows.Scan(&p)!=nil{respond(w,500,map[string]string{"error":"Error leyendo asignaciones"});return};ids=append(ids,p)};respond(w,200,ids)}))
 mux.HandleFunc("GET /api/catalog/branches/{id}/inventory",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
        id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};if !catalogBranchAllowed(r,db,id){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return}
        rows,e:=db.Query(r.Context(),`SELECT p.id,p.sku,p.name,p.category,p.item_type,p.purchase_price::text,p.wholesale_price::text,p.price::text,p.tax_rate::text,p.tax_category,p.active,COALESCE(s.quantity,0)::text,COALESCE(p.unit_id,0) FROM products p JOIN branch_items bi ON bi.product_id=p.id AND bi.branch_id=$1 AND bi.enabled LEFT JOIN branch_stock s ON s.product_id=p.id AND s.branch_id=$1 ORDER BY p.name`,id)
        if e!=nil{respond(w,500,map[string]string{"error":"Error consultando inventario"});return};defer rows.Close()
        type inventoryItem struct{catalogItem;Stock string `json:"stock"`};out:=[]inventoryItem{};for rows.Next(){var x inventoryItem;if rows.Scan(&x.ID,&x.SKU,&x.Name,&x.Category,&x.ItemType,&x.PurchasePrice,&x.WholesalePrice,&x.Price,&x.TaxRate,&x.TaxCategory,&x.Active,&x.Stock,&x.UnitID)!=nil{respond(w,500,map[string]string{"error":"Error leyendo inventario"});return};out=append(out,x)};respond(w,200,out)
    }))
 mux.HandleFunc("PUT /api/catalog/branches/{id}/items/{product}",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return};b,e1:=strconv.ParseInt(r.PathValue("id"),10,64);p,e2:=strconv.ParseInt(r.PathValue("product"),10,64);if e1!=nil||e2!=nil||b<=0||p<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};if !catalogBranchAllowed(r,db,b){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return};var v struct{Enabled bool `json:"enabled"`};if json.NewDecoder(http.MaxBytesReader(w,r.Body,2048)).Decode(&v)!=nil{respond(w,400,map[string]string{"error":"JSON inválido"});return};_,e:=db.Exec(r.Context(),`INSERT INTO branch_items(branch_id,product_id,enabled) VALUES($1,$2,$3) ON CONFLICT(branch_id,product_id) DO UPDATE SET enabled=excluded.enabled`,b,p,v.Enabled);if e!=nil{respond(w,409,map[string]string{"error":"Sucursal o artículo inválido"});return};respond(w,200,map[string]bool{"ok":true})}))
 mux.HandleFunc("POST /api/catalog/transfers",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
        if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return};tracking,settingErr:=inventoryTrackingEnabled(r.Context(),db);if settingErr!=nil{respond(w,500,map[string]string{"error":"Error consultando configuración"});return};if !tracking{respond(w,409,map[string]string{"error":"Active el control global de existencias para transferir inventario"});return}
        var v struct{SourceBranchID int64 `json:"sourceBranchId"`;DestinationBranchID int64 `json:"destinationBranchId"`;ProductID int64 `json:"productId"`;Quantity float64 `json:"quantity"`}
        if json.NewDecoder(http.MaxBytesReader(w,r.Body,4096)).Decode(&v)!=nil||v.SourceBranchID<=0||v.DestinationBranchID<=0||v.SourceBranchID==v.DestinationBranchID||v.ProductID<=0||v.Quantity<0.001||v.Quantity>999999999.999{respond(w,400,map[string]string{"error":"Datos de transferencia inválidos"});return}
        if !catalogBranchAllowed(r,db,v.SourceBranchID)||!catalogBranchAllowed(r,db,v.DestinationBranchID){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return}
        u:=r.Context().Value(userKey).(Identity);tx,err:=db.Begin(r.Context());if err!=nil{respond(w,500,map[string]string{"error":"No se pudo iniciar transferencia"});return};defer tx.Rollback(r.Context())
        var valid bool;err=tx.QueryRow(r.Context(),`SELECT EXISTS(SELECT 1 FROM products p JOIN branch_items bi ON bi.product_id=p.id AND bi.branch_id=$1 AND bi.enabled WHERE p.id=$2 AND p.active AND p.item_type='PRODUCT')`,v.SourceBranchID,v.ProductID).Scan(&valid);if err!=nil||!valid{respond(w,400,map[string]string{"error":"El producto no está habilitado en la sucursal de origen"});return}
        branchIDs:=[]int64{v.SourceBranchID,v.DestinationBranchID};if branchIDs[0]>branchIDs[1]{branchIDs[0],branchIDs[1]=branchIDs[1],branchIDs[0]}
        for _,id:=range branchIDs{if _,err=tx.Exec(r.Context(),`INSERT INTO branch_stock(branch_id,product_id,quantity) VALUES($1,$2,0) ON CONFLICT(branch_id,product_id) DO NOTHING`,id,v.ProductID);err!=nil{respond(w,500,map[string]string{"error":"No se pudo bloquear inventario"});return}}
        quantities:=map[int64]float64{};for _,id:=range branchIDs{var quantity float64;if err=tx.QueryRow(r.Context(),`SELECT quantity::float8 FROM branch_stock WHERE branch_id=$1 AND product_id=$2 FOR UPDATE`,id,v.ProductID).Scan(&quantity);err!=nil{respond(w,500,map[string]string{"error":"No se pudo leer inventario"});return};quantities[id]=quantity}
        if quantities[v.SourceBranchID]<v.Quantity{respond(w,409,map[string]string{"error":"Existencia insuficiente en la sucursal de origen"});return}
        var transferID int64;qty:=fmt.Sprintf("%.3f",v.Quantity);if err=tx.QueryRow(r.Context(),`INSERT INTO inventory_transfers(source_branch_id,destination_branch_id,product_id,quantity,user_id) VALUES($1,$2,$3,$4,$5) RETURNING id`,v.SourceBranchID,v.DestinationBranchID,v.ProductID,qty,u.ID).Scan(&transferID);err!=nil{respond(w,500,map[string]string{"error":"No se pudo registrar la transferencia"});return}
        _,err=tx.Exec(r.Context(),`UPDATE branch_stock SET quantity=quantity-$1 WHERE branch_id=$2 AND product_id=$3`,qty,v.SourceBranchID,v.ProductID);if err==nil{_,err=tx.Exec(r.Context(),`UPDATE branch_stock SET quantity=quantity+$1 WHERE branch_id=$2 AND product_id=$3`,qty,v.DestinationBranchID,v.ProductID)};if err==nil{_,err=tx.Exec(r.Context(),`INSERT INTO branch_items(branch_id,product_id,enabled) VALUES($1,$2,TRUE) ON CONFLICT(branch_id,product_id) DO UPDATE SET enabled=TRUE`,v.DestinationBranchID,v.ProductID)}
        if err==nil{_,err=tx.Exec(r.Context(),`INSERT INTO inventory_movements(branch_id,product_id,user_id,delta,reason,transfer_id) VALUES($1,$2,$3,$4,'transfer_out',$5),($6,$2,$3,$7,'transfer_in',$5)`,v.SourceBranchID,v.ProductID,u.ID,"-"+qty,transferID,v.DestinationBranchID,qty)}
        if err!=nil{respond(w,500,map[string]string{"error":"No se pudo completar la transferencia"});return};if err=tx.Commit(r.Context());err!=nil{respond(w,500,map[string]string{"error":"No se pudo confirmar la transferencia"});return}
        audit(r.Context(),db,u.ID,"inventory.transfer",fmt.Sprintf("transfer=%d product=%d source=%d destination=%d quantity=%s",transferID,v.ProductID,v.SourceBranchID,v.DestinationBranchID,qty));hub.publish(fmt.Sprintf(`{"type":"stock","branchId":%d}`,v.SourceBranchID));hub.publish(fmt.Sprintf(`{"type":"stock","branchId":%d}`,v.DestinationBranchID));respond(w,201,map[string]any{"id":transferID})
    }))
}

type catalogUnit struct{ID int64 `json:"id"`;Name string `json:"name"`;Abbreviation string `json:"abbreviation"`;Active bool `json:"active"`}
func catalogUnitRoutes(mux *http.ServeMux,db *pgxpool.Pool){
 mux.HandleFunc("GET /api/catalog/units",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
  rows,err:=db.Query(r.Context(),`SELECT id,name,abbreviation,active FROM product_units ORDER BY active DESC,name`);if err!=nil{respond(w,500,map[string]string{"error":"Error consultando unidades"});return};defer rows.Close()
  units:=[]catalogUnit{};for rows.Next(){var unit catalogUnit;if rows.Scan(&unit.ID,&unit.Name,&unit.Abbreviation,&unit.Active)!=nil{respond(w,500,map[string]string{"error":"Error leyendo unidades"});return};units=append(units,unit)};respond(w,200,units)
 }))
 save:=func(w http.ResponseWriter,r *http.Request,id int64){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return}
  var unit catalogUnit;if json.NewDecoder(http.MaxBytesReader(w,r.Body,4096)).Decode(&unit)!=nil{respond(w,400,map[string]string{"error":"JSON inválido"});return}
  unit.Name=strings.TrimSpace(unit.Name);unit.Abbreviation=strings.TrimSpace(unit.Abbreviation)
  if unit.Name==""||len([]rune(unit.Name))>80||len([]rune(unit.Abbreviation))>16{respond(w,400,map[string]string{"error":"Nombre o abreviatura inválidos"});return}
  var err error
  if id==0{err=db.QueryRow(r.Context(),`INSERT INTO product_units(name,abbreviation,active) VALUES($1,$2,$3) RETURNING id`,unit.Name,unit.Abbreviation,unit.Active).Scan(&id)}else{var tag interface{RowsAffected() int64};tag,err=db.Exec(r.Context(),`UPDATE product_units SET name=$1,abbreviation=$2,active=$3 WHERE id=$4`,unit.Name,unit.Abbreviation,unit.Active,id);if err==nil&&tag.RowsAffected()==0{respond(w,404,map[string]string{"error":"Unidad no encontrada"});return}}
  if err!=nil{respond(w,409,map[string]string{"error":"No se pudo guardar la unidad (nombre duplicado o datos inválidos)"});return}
  actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"catalog.unit.save",strconv.FormatInt(id,10));respond(w,200,map[string]any{"id":id})
 }
 mux.HandleFunc("POST /api/catalog/units",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){save(w,r,0)}))
 mux.HandleFunc("PUT /api/catalog/units/{id}",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){id,err:=strconv.ParseInt(r.PathValue("id"),10,64);if err!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};save(w,r,id)}))
}
