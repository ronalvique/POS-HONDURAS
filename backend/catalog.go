package main

import (
 "encoding/json"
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
func catalogRoutes(mux *http.ServeMux,db *pgxpool.Pool){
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
 mux.HandleFunc("GET /api/catalog/branches/{id}/items",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){id,e:=strconv.ParseInt(r.PathValue("id"),10,64);if e!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};rows,e:=db.Query(r.Context(),`SELECT product_id FROM branch_items WHERE branch_id=$1 AND enabled`,id);if e!=nil{respond(w,500,map[string]string{"error":"Error consultando asignaciones"});return};defer rows.Close();ids:=[]int64{};for rows.Next(){var p int64;if rows.Scan(&p)!=nil{respond(w,500,map[string]string{"error":"Error leyendo asignaciones"});return};ids=append(ids,p)};respond(w,200,ids)}))
 mux.HandleFunc("PUT /api/catalog/branches/{id}/items/{product}",authMiddleware(db,"catalog.manage",func(w http.ResponseWriter,r *http.Request){if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return};b,e1:=strconv.ParseInt(r.PathValue("id"),10,64);p,e2:=strconv.ParseInt(r.PathValue("product"),10,64);if e1!=nil||e2!=nil||b<=0||p<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};var v struct{Enabled bool `json:"enabled"`};if json.NewDecoder(http.MaxBytesReader(w,r.Body,2048)).Decode(&v)!=nil{respond(w,400,map[string]string{"error":"JSON inválido"});return};_,e:=db.Exec(r.Context(),`INSERT INTO branch_items(branch_id,product_id,enabled) VALUES($1,$2,$3) ON CONFLICT(branch_id,product_id) DO UPDATE SET enabled=excluded.enabled`,b,p,v.Enabled);if e!=nil{respond(w,409,map[string]string{"error":"Sucursal o artículo inválido"});return};respond(w,200,map[string]bool{"ok":true})}))
}
