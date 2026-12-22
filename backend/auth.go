package main

import (
 "context"
 "crypto/rand"
 "crypto/sha256"
 "encoding/hex"
 "encoding/json"
 "errors"
 "log"
 "net/http"
 "os"
 "strings"
 "time"

 "github.com/jackc/pgx/v5/pgxpool"
 "golang.org/x/crypto/bcrypt"
)

type ctxKey int
const userKey ctxKey = 1
type Identity struct { ID int64 `json:"id"`; Username string `json:"username"`; Permissions []string `json:"permissions"` }
func digest(token string) string { h:=sha256.Sum256([]byte(token));return hex.EncodeToString(h[:]) }
func audit(ctx context.Context, db *pgxpool.Pool, id int64, action, detail string) { _,_ = db.Exec(ctx,"INSERT INTO audit_log(user_id,action,details) VALUES($1,$2,$3)",id,action,detail) }
func bootstrap(ctx context.Context,db *pgxpool.Pool) error {
 schema,err:=os.ReadFile("/app/security.sql");if err!=nil{return err}
 for _,statement:=range strings.Split(string(schema),";"){statement=strings.TrimSpace(statement);if statement==""{continue};if _,err=db.Exec(ctx,statement);err!=nil{return err}}
 orgSchema,err:=os.ReadFile("/app/organization.sql");if err!=nil{return err};for _,statement:=range strings.Split(string(orgSchema),";"){statement=strings.TrimSpace(statement);if statement==""{continue};if _,err=db.Exec(ctx,statement);err!=nil{return err}}
 opsSchema,err:=os.ReadFile("/app/operations.sql");if err!=nil{return err};for _,statement:=range strings.Split(string(opsSchema),";"){statement=strings.TrimSpace(statement);if statement==""{continue};if _,err=db.Exec(ctx,statement);err!=nil{return err}}
    catalogSchema,err:=os.ReadFile("/app/catalog.sql");if err!=nil{return err};for _,statement:=range strings.Split(string(catalogSchema),";"){statement=strings.TrimSpace(statement);if statement==""{continue};if _,err=db.Exec(ctx,statement);err!=nil{return err}}
 var count int; if err=db.QueryRow(ctx,"SELECT count(*) FROM users").Scan(&count);err!=nil{return err}
 if count>0{return nil}
 username:=strings.TrimSpace(os.Getenv("ADMIN_USER")); password:=os.Getenv("ADMIN_PASSWORD")
 if username==""||len(password)<12{return errors.New("first run requires ADMIN_USER and ADMIN_PASSWORD (minimum 12 characters)")}
 hash,err:=bcrypt.GenerateFromPassword([]byte(password),bcrypt.DefaultCost);if err!=nil{return err}
 tx,err:=db.Begin(ctx);if err!=nil{return err};defer tx.Rollback(ctx)
 var id int64
 if err=tx.QueryRow(ctx,"INSERT INTO users(username,password_hash) VALUES($1,$2) RETURNING id",username,string(hash)).Scan(&id);err!=nil{return err}
 if _,err=tx.Exec(ctx,"INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE code='ADMIN'",id);err!=nil{return err}
 if err=tx.Commit(ctx);err!=nil{return err};log.Printf("Initial administrator created: %s",username);return nil
}
func identity(ctx context.Context,db *pgxpool.Pool,token string)(Identity,error){
 var u Identity;err:=db.QueryRow(ctx,`SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active`,digest(token)).Scan(&u.ID,&u.Username)
 if err!=nil{return u,err}
 rows,err:=db.Query(ctx,`SELECT DISTINCT rp.permission_code FROM user_roles ur JOIN role_permissions rp ON rp.role_id=ur.role_id WHERE ur.user_id=$1`,u.ID);if err!=nil{return u,err};defer rows.Close()
 u.Permissions=[]string{};for rows.Next(){var p string;if err=rows.Scan(&p);err!=nil{return u,err};u.Permissions=append(u.Permissions,p)};return u,rows.Err()
}
func authMiddleware(db *pgxpool.Pool,permission string,next http.HandlerFunc) http.HandlerFunc {
 return func(w http.ResponseWriter,r *http.Request){
  cookie,err:=r.Cookie("pos_session");if err!=nil{respond(w,401,map[string]string{"error":"unauthorized"});return}
  u,err:=identity(r.Context(),db,cookie.Value);if err!=nil{respond(w,401,map[string]string{"error":"unauthorized"});return}
  if permission!="" {allowed:=false;for _,p:=range u.Permissions{if p==permission{allowed=true;break}};if !allowed{respond(w,403,map[string]string{"error":"forbidden"});return}}
  next(w,r.WithContext(context.WithValue(r.Context(),userKey,u)))
 }
}
func sameOrigin(r *http.Request) bool {
 origin:=r.Header.Get("Origin");if origin==""{return false}
 scheme:="http";if r.TLS!=nil||r.Header.Get("X-Forwarded-Proto")=="https"{scheme="https"}
 return origin==scheme+"://"+r.Host
}
func securityRoutes(mux *http.ServeMux,db *pgxpool.Pool){
 mux.HandleFunc("POST /api/auth/login",func(w http.ResponseWriter,r *http.Request){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"invalid origin"});return}
  var in struct{Username string `json:"username"`;Password string `json:"password"`}
  if json.NewDecoder(http.MaxBytesReader(w,r.Body,4096)).Decode(&in)!=nil{respond(w,400,map[string]string{"error":"invalid input"});return}
  var id int64;var hash string;err:=db.QueryRow(r.Context(),"SELECT id,password_hash FROM users WHERE username=$1 AND active",strings.TrimSpace(in.Username)).Scan(&id,&hash)
  if err!=nil||bcrypt.CompareHashAndPassword([]byte(hash),[]byte(in.Password))!=nil{time.Sleep(250*time.Millisecond);respond(w,401,map[string]string{"error":"invalid credentials"});return}
  tokenBytes:=make([]byte,32);if _,err=rand.Read(tokenBytes);err!=nil{respond(w,500,map[string]string{"error":"session unavailable"});return};token:=hex.EncodeToString(tokenBytes)
  _,err=db.Exec(r.Context(),"INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '8 hours')",digest(token),id);if err!=nil{respond(w,500,map[string]string{"error":"session unavailable"});return}
  http.SetCookie(w,&http.Cookie{Name:"pos_session",Value:token,Path:"/api",HttpOnly:true,SameSite:http.SameSiteStrictMode,Secure:r.TLS!=nil||r.Header.Get("X-Forwarded-Proto")=="https",MaxAge:8*3600})
  audit(r.Context(),db,id,"auth.login","");u,_:=identity(r.Context(),db,token);respond(w,200,u)
 })
 mux.HandleFunc("GET /api/auth/me",authMiddleware(db,"",func(w http.ResponseWriter,r *http.Request){respond(w,200,r.Context().Value(userKey))}))
 mux.HandleFunc("POST /api/auth/logout",authMiddleware(db,"",func(w http.ResponseWriter,r *http.Request){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"invalid origin"});return}
  c,_:=r.Cookie("pos_session");_,_=db.Exec(r.Context(),"DELETE FROM sessions WHERE token_hash=$1",digest(c.Value))
  u:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,u.ID,"auth.logout","")
  http.SetCookie(w,&http.Cookie{Name:"pos_session",Value:"",Path:"/api",HttpOnly:true,SameSite:http.SameSiteStrictMode,MaxAge:-1});respond(w,200,map[string]bool{"ok":true})
 }))
 mux.HandleFunc("GET /api/users",authMiddleware(db,"users.manage",func(w http.ResponseWriter,r *http.Request){
  rows,err:=db.Query(r.Context(),"SELECT id,username,active FROM users ORDER BY id");if err!=nil{respond(w,500,map[string]string{"error":"database unavailable"});return};defer rows.Close()
  type user struct{ID int64 `json:"id"`;Username string `json:"username"`;Active bool `json:"active"`};out:=[]user{}
  for rows.Next(){var u user;if rows.Scan(&u.ID,&u.Username,&u.Active)!=nil{respond(w,500,map[string]string{"error":"read failed"});return};out=append(out,u)};respond(w,200,out)
 }))
 mux.HandleFunc("POST /api/users",authMiddleware(db,"users.manage",func(w http.ResponseWriter,r *http.Request){
  if !sameOrigin(r){respond(w,403,map[string]string{"error":"invalid origin"});return}
  var in struct{Username string `json:"username"`;Password string `json:"password"`;Role string `json:"role"`}
  if json.NewDecoder(http.MaxBytesReader(w,r.Body,4096)).Decode(&in)!=nil||len(in.Password)<12||len(in.Username)<3{respond(w,400,map[string]string{"error":"invalid user or password (minimum 12 characters)"});return}
  if in.Role!="ADMIN"&&in.Role!="CAJERO"&&in.Role!="INVENTARIO"{respond(w,400,map[string]string{"error":"invalid role"});return}
  hash,err:=bcrypt.GenerateFromPassword([]byte(in.Password),bcrypt.DefaultCost);if err!=nil{respond(w,500,map[string]string{"error":"hash failed"});return}
  tx,err:=db.Begin(r.Context());if err!=nil{respond(w,500,map[string]string{"error":"database unavailable"});return};defer tx.Rollback(r.Context())
  var id int64;err=tx.QueryRow(r.Context(),"INSERT INTO users(username,password_hash) VALUES($1,$2) RETURNING id",strings.TrimSpace(in.Username),string(hash)).Scan(&id)
  if err==nil{_,err=tx.Exec(r.Context(),"INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE code=$2",id,in.Role)}
  if err!=nil{respond(w,409,map[string]string{"error":"user already exists or could not be created"});return}
  if err=tx.Commit(r.Context());err!=nil{respond(w,500,map[string]string{"error":"could not save user"});return}
  actor:=r.Context().Value(userKey).(Identity);audit(r.Context(),db,actor.ID,"users.create",in.Username+":"+in.Role);respond(w,201,map[string]any{"id":id,"username":in.Username,"role":in.Role})
 }))
}
