package main

import (
 "encoding/json"
    "fmt"
 "net/http"
 "strconv"
 "strings"
 "github.com/jackc/pgx/v5/pgxpool"
)

type catalogItem struct {
 ID int64 `json:"id"`
 SKU string `json:"sku"`
 Name string `json:"name"`
 Category string `json:"category"`
 ItemType string `json:"itemType"`
 TrackStock bool `json:"trackStock"`
 PurchasePrice string `json:"purchasePrice"`
 WholesalePrice string `json:"wholesalePrice"`
 Price string `json:"price"`
 TaxRate string `json:"taxRate"`
 Active bool `json:"active"`
}
func catalogBranchAllowed(r *http.Request,db *pgxpool.Pool,branchID int64)bool{
    u:=r.Context().Value(userKey).(Identity)
    var ok bool
    err:=db.QueryRow(r.Context(),`SELECT EXISTS(SELECT 1 FROM branches b JOIN companies c ON c.id=b.company_id WHERE b.id=$1 AND b.active AND c.active AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=$2 AND ro.code='ADMIN') OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$2 AND ub.branch_id=b.id)))`,branchID,u.ID).Scan(&ok)
    return err==nil&&ok
}
func catalogRoutes(mux *http.ServeMux,db *pgxpool.Pool,hub *Hub){
 mux.HandleFunc("GET /api/catalog/branches",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
        u:=r.Context().Value(userKey).(Identity)
        rows,err:=db.Query(r.Context(),`SELECT b.id,b.name,b.company_id,c.trade_name FROM branches b JOIN companies c ON c.id=b.company_id WHERE b.active AND c.active AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=$1 AND ro.code='ADMIN') OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$1 AND ub.branch_id=b.id)) ORDER BY c.trade_name,b.name`,u.ID)
        if err!=nil{respond(w,500,map[string]string{"error":"Error consultando sucursales"});return};defer rows.Close()
        out:=[]map[string]any{};for rows.Next(){var id,companyID int64;var name,companyName string;if rows.Scan(&id,&name,&companyID,&companyName)!=nil{respond(w,500,map[string]string{"error":"Error leyendo sucursales"});return};out=append(out,map[string]any{"id":id,"name":name,"companyId":companyID,"companyName":companyName})};respond(w,200,out)
 }))
 mux.HandleFunc("GET /api/catalog/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
  rows,err:=db.Query(r.Context(),`SELECT id,sku,name,category,item_type,track_stock,purchase_price::text,wholesale_price::text,price::text,tax_rate::text,active FROM products ORDER BY name`)
  if err!=nil{respond(w,500,map[string]string{"error":"Error consultando artículos"});return};defer rows.Close()
  items:=[]catalogItem{};for rows.Next(){var x catalogItem;if err=rows.Scan(&x.ID,&x.SKU,&x.Name,&x.Category,&x.ItemType,&x.TrackStock,&x.PurchasePrice,&x.WholesalePrice,&x.Price,&x.TaxRate,&x.Active);err!=nil{respond(w,500,map[string]string{"error":"Error leyendo artículos"});return};items=append(items,x)};respond(w,200,items)
 }))
 save:=func(w http.ResponseWriter,r *http.Request,id int64){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return}
  var x catalogItem;if json.NewDecoder(http.MaxBytesReader(w,r.Body,8192)).Decode(&x)!=nil{respond(w,400,map[string]string{"error":"JSON inválido"});return}
  x.SKU=strings.TrimSpace(x.SKU);x.Name=strings.TrimSpace(x.Name)
  if x.SKU==""||x.Name==""||(x.ItemType!="PRODUCT"&&x.ItemType!="SERVICE"){respond(w,400,map[string]string{"error":"Código, nombre y tipo requeridos"});return}
  if x.ItemType=="SERVICE"{x.TrackStock=false}
  for _,s:=range []string{x.PurchasePrice,x.WholesalePrice,x.Price,x.TaxRate}{v,e:=strconv.ParseFloat(s,64);if e!=nil||v<0||v>100000000{respond(w,400,map[string]string{"error":"Importe inválido"});return}}
  tax,_:=strconv.ParseFloat(x.TaxRate,64);if tax>100{respond(w,400,map[string]string{"error":"Impuesto inválido"});return}
  var err error
  if id==0{err=db.QueryRow(r.Context(),`INSERT INTO products(sku,name,category,item_type,track_stock,purchase_price,wholesale_price,price,tax_rate,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,x.SKU,x.Name,x.Category,x.ItemType,x.TrackStock,x.PurchasePrice,x.WholesalePrice,x.Price,x.TaxRate,x.Active).Scan(&id)}else{var tag interface{RowsAffected() int64};tag,err=db.Exec(r.Context(),`UPDATE products SET sku=$1,name=$2,category=$3,item_type=$4,track_stock=$5,purchase_price=$6,wholesale_price=$7,price=$8,tax_rate=$9,active=$10 WHERE id=$11`,x.SKU,x.Name,x.Category,x.ItemType,x.TrackStock,x.PurchasePrice,x.WholesalePrice,x.Price,x.TaxRate,x.Active,id);if err==nil&&tag.RowsAffected()==0{respond(w,404,map[string]string{"error":"No encontrado"});return}}
  if err!=nil{respond(w,409,map[string]string{"error":"No se pudo guardar (código duplicado o datos inválidos)"});return}
  actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"catalog.save",strconv.FormatInt(id,10));respond(w,200,map[string]any{"id":id})
 }
 mux.HandleFunc("POST /api/catalog/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){save(w,r,0)}))
 mux.HandleFunc("PUT /api/catalog/items/{id}",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};save(w,r,id)}))
 mux.HandleFunc("GET /api/catalog/branches/{id}/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};if !catalogBranchAllowed(r,db,id){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return};rows,e:=db.Query(r.Context(),`SELECT product_id FROM branch_items WHERE branch_id=$1 AND enabled`,id);if e!=nil{respond(w,500,map[string]string{"error":"Error consultando asignaciones"});return};defer rows.Close();ids:=[]int64{};for rows.Next(){var p int64;if rows.Scan(&p)!=nil{respond(w,500,map[string]string{"error":"Error leyendo asignaciones"});return};ids=append(ids,p)};respond(w,200,ids)}))
 mux.HandleFunc("GET /api/catalog/branches/{id}/inventory",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
        id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};if !catalogBranchAllowed(r,db,id){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return}
        rows,e:=db.Query(r.Context(),`SELECT p.id,p.sku,p.name,p.category,p.item_type,p.track_stock,p.purchase_price::text,p.wholesale_price::text,p.price::text,p.tax_rate::text,p.active,COALESCE(s.quantity,0)::text FROM products p JOIN branch_items bi ON bi.product_id=p.id AND bi.branch_id=$1 AND bi.enabled LEFT JOIN branch_stock s ON s.product_id=p.id AND s.branch_id=$1 ORDER BY p.name`,id)
        if e!=nil{respond(w,500,map[string]string{"error":"Error consultando inventario"});return};defer rows.Close()
        type inventoryItem struct{catalogItem;Stock string `json:"stock"`};out:=[]inventoryItem{};for rows.Next(){var x inventoryItem;if rows.Scan(&x.ID,&x.SKU,&x.Name,&x.Category,&x.ItemType,&x.TrackStock,&x.PurchasePrice,&x.WholesalePrice,&x.Price,&x.TaxRate,&x.Active,&x.Stock)!=nil{respond(w,500,map[string]string{"error":"Error leyendo inventario"});return};out=append(out,x)};respond(w,200,out)
    }))
 mux.HandleFunc("PUT /api/catalog/branches/{id}/items/{product}",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return};b,e1:=strconv.ParseInt(r.PathValue("id"),10,64);p,e2:=strconv.ParseInt(r.PathValue("product"),10,64);if e1!=nil||e2!=nil||b<=0||p<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};if !catalogBranchAllowed(r,db,b){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return};var v struct{Enabled bool `json:"enabled"`};if json.NewDecoder(http.MaxBytesReader(w,r.Body,2048)).Decode(&v)!=nil{respond(w,400,map[string]string{"error":"JSON inválido"});return};_,e:=db.Exec(r.Context(),`INSERT INTO branch_items(branch_id,product_id,enabled) VALUES($1,$2,$3) ON CONFLICT(branch_id,product_id) DO UPDATE SET enabled=excluded.enabled`,b,p,v.Enabled);if e!=nil{respond(w,409,map[string]string{"error":"Sucursal o artículo inválido"});return};respond(w,200,map[string]bool{"ok":true})}))
 mux.HandleFunc("POST /api/catalog/transfers",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){
        if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return}
        var v struct{SourceBranchID int64 `json:"sourceBranchId"`;DestinationBranchID int64 `json:"destinationBranchId"`;ProductID int64 `json:"productId"`;Quantity float64 `json:"quantity"`}
        if json.NewDecoder(http.MaxBytesReader(w,r.Body,4096)).Decode(&v)!=nil||v.SourceBranchID<=0||v.DestinationBranchID<=0||v.SourceBranchID==v.DestinationBranchID||v.ProductID<=0||v.Quantity<0.001||v.Quantity>999999999.999{respond(w,400,map[string]string{"error":"Datos de transferencia inválidos"});return}
        if !catalogBranchAllowed(r,db,v.SourceBranchID)||!catalogBranchAllowed(r,db,v.DestinationBranchID){respond(w,403,map[string]string{"error":"Sucursal no autorizada"});return}
        u:=r.Context().Value(userKey).(Identity);tx,err:=db.Begin(r.Context());if err!=nil{respond(w,500,map[string]string{"error":"No se pudo iniciar transferencia"});return};defer tx.Rollback(r.Context())
        var valid bool;err=tx.QueryRow(r.Context(),`SELECT EXISTS(SELECT 1 FROM products p JOIN branch_items bi ON bi.product_id=p.id AND bi.branch_id=$1 AND bi.enabled WHERE p.id=$2 AND p.active AND p.track_stock)`,v.SourceBranchID,v.ProductID).Scan(&valid);if err!=nil||!valid{respond(w,400,map[string]string{"error":"El producto no está habilitado en la sucursal de origen"});return}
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
