package main

import (
 "context"
 "encoding/json"
 "log"
 "net/http"
 "os"
 "sync"

 "github.com/jackc/pgx/v5/pgxpool"
)

type Product struct { ID int64 `json:"id"`; SKU string `json:"sku"`; Name string `json:"name"`; Unit string `json:"unit"`; Price float64 `json:"price"`; WholesalePrice float64 `json:"wholesalePrice"`; TaxRate float64 `json:"taxRate"`; TaxCategory string `json:"taxCategory"`; Stock float64 `json:"stock"` }
type Item struct { ProductID int64 `json:"productId"`; Quantity int64 `json:"quantity"` }
type SaleRequest struct { Items []Item `json:"items"` }
type Hub struct { mu sync.Mutex; clients map[chan string]bool }
func (h *Hub) publish(s string) { h.mu.Lock(); defer h.mu.Unlock(); for ch := range h.clients { select {case ch <- s: default:} } }
func respond(w http.ResponseWriter, status int, v any) { w.Header().Set("Content-Type","application/json"); w.WriteHeader(status); _ = json.NewEncoder(w).Encode(v) }
func main() {
 ctx := context.Background()
 db, err := pgxpool.New(ctx,os.Getenv("DATABASE_URL")); if err != nil {log.Fatal(err)}; defer db.Close()
 if err:=bootstrap(ctx,db);err!=nil{log.Fatal(err)}
 hub := &Hub{clients:map[chan string]bool{}}
 mux := http.NewServeMux()
 securityRoutes(mux,db)
 adminRoutes(mux,db)
	adminBackupRoutes(mux,db)
 orgRoutes(mux,db)
 catalogRoutes(mux,db,hub)
 customerRoutes(mux,db)
	reportRoutes(mux,db)
 mux.HandleFunc("GET /api/health",func(w http.ResponseWriter,r *http.Request){respond(w,200,map[string]string{"status":"ok"})})
 operationalRoutes(mux,db,hub,os.Getenv("GOTENBERG_URL"))
 log.Println("POS API listening on :8081");log.Fatal(http.ListenAndServe(":8081",mux))
}
