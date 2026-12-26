package main

import (
 "encoding/json"
 "net/http"
 "strconv"
 "strings"

 "github.com/jackc/pgx/v5/pgxpool"
)

type customer struct {
 ID int64 `json:"id"`
 Type string `json:"type"`
 Name string `json:"name"`
 IdentityNumber string `json:"identityNumber"`
 TaxID string `json:"taxId"`
 CommercialName string `json:"commercialName"`
 ContactName string `json:"contactName"`
 Phone string `json:"phone"`
 Email string `json:"email"`
 Address string `json:"address"`
 Wholesale bool `json:"wholesale"`
 Active bool `json:"active"`
}

func customerRoutes(mux *http.ServeMux,db *pgxpool.Pool){
 mux.HandleFunc("GET /api/customers",authMiddleware(db,"customers.manage",func(w http.ResponseWriter,r *http.Request){
  query:=strings.TrimSpace(r.URL.Query().Get("q"))
    rows,err:=db.Query(r.Context(),`SELECT id,type,name,identity_number,tax_id,commercial_name,contact_name,phone,email,address,wholesale,active FROM customers WHERE $1='' OR strpos(lower(name),lower($1))>0 OR strpos(lower(identity_number),lower($1))>0 OR strpos(lower(tax_id),lower($1))>0 OR strpos(lower(commercial_name),lower($1))>0 ORDER BY name,id LIMIT 500`,query)
  if err!=nil{respond(w,500,map[string]string{"error":"Error consultando clientes"});return};defer rows.Close()
    result:=[]customer{};for rows.Next(){var item customer;if err=rows.Scan(&item.ID,&item.Type,&item.Name,&item.IdentityNumber,&item.TaxID,&item.CommercialName,&item.ContactName,&item.Phone,&item.Email,&item.Address,&item.Wholesale,&item.Active);err!=nil{respond(w,500,map[string]string{"error":"Error leyendo clientes"});return};result=append(result,item)};if rows.Err()!=nil{respond(w,500,map[string]string{"error":"Error leyendo clientes"});return};respond(w,200,result)
 }))
 save:=func(w http.ResponseWriter,r *http.Request,id int64){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"Origen inválido"});return}
  var item customer;if json.NewDecoder(http.MaxBytesReader(w,r.Body,8192)).Decode(&item)!=nil{respond(w,400,map[string]string{"error":"Datos de cliente inválidos"});return}
  item.Name=strings.TrimSpace(item.Name);item.IdentityNumber=strings.TrimSpace(item.IdentityNumber);item.TaxID=strings.TrimSpace(item.TaxID);item.CommercialName=strings.TrimSpace(item.CommercialName);item.ContactName=strings.TrimSpace(item.ContactName);item.Phone=strings.TrimSpace(item.Phone);item.Email=strings.TrimSpace(item.Email);item.Address=strings.TrimSpace(item.Address)
  if item.Name==""||len([]rune(item.Name))>160||(item.Type!="NATURAL"&&item.Type!="LEGAL")||len(item.IdentityNumber)>30||len(item.TaxID)>30||len([]rune(item.CommercialName))>160||len([]rune(item.ContactName))>160||len(item.Phone)>30||len(item.Email)>254||len([]rune(item.Address))>500{respond(w,400,map[string]string{"error":"Nombre, tipo o campos de cliente inválidos"});return}
  if item.Type=="NATURAL"{item.CommercialName="";item.ContactName=""}else{item.IdentityNumber=""}
  var err error
    if id==0{err=db.QueryRow(r.Context(),`INSERT INTO customers(type,name,identity_number,tax_id,commercial_name,contact_name,phone,email,address,wholesale,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,item.Type,item.Name,item.IdentityNumber,item.TaxID,item.CommercialName,item.ContactName,item.Phone,item.Email,item.Address,item.Wholesale,item.Active).Scan(&id)}else{var tag interface{RowsAffected() int64};tag,err=db.Exec(r.Context(),`UPDATE customers SET type=$1,name=$2,identity_number=$3,tax_id=$4,commercial_name=$5,contact_name=$6,phone=$7,email=$8,address=$9,wholesale=$10,active=$11,updated_at=now() WHERE id=$12`,item.Type,item.Name,item.IdentityNumber,item.TaxID,item.CommercialName,item.ContactName,item.Phone,item.Email,item.Address,item.Wholesale,item.Active,id);if err==nil&&tag.RowsAffected()==0{respond(w,404,map[string]string{"error":"Cliente no encontrado"});return}}
  if err!=nil{respond(w,409,map[string]string{"error":"No se pudo guardar; verifica que DNI y RTN no estén registrados"});return}
  actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"customer.save",strconv.FormatInt(id,10));respond(w,200,map[string]int64{"id":id})
 }
 mux.HandleFunc("POST /api/customers",authMiddleware(db,"customers.manage",func(w http.ResponseWriter,r *http.Request){save(w,r,0)}))
 mux.HandleFunc("PUT /api/customers/{id}",authMiddleware(db,"customers.manage",func(w http.ResponseWriter,r *http.Request){id,err:=strconv.ParseInt(r.PathValue("id"),10,64);if err!=nil||id<=0{respond(w,400,map[string]string{"error":"ID inválido"});return};save(w,r,id)}))
}
