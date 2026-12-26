package main

import (
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type dailySaleReportItem struct {
	ID           int64     `json:"id"`
	CreatedAt    time.Time `json:"createdAt"`
	Total        float64   `json:"total"`
	BranchName   string    `json:"branchName"`
	RegisterName string    `json:"registerName"`
	Cashier      string    `json:"cashier"`
	Customer     string    `json:"customer"`
	Payment      string    `json:"payment"`
}

type inventoryReportItem struct {
	BranchName string  `json:"branchName"`
	ProductID  int64   `json:"productId"`
	SKU        string  `json:"sku"`
	Name       string  `json:"name"`
	Unit       string  `json:"unit"`
	Quantity   float64 `json:"quantity"`
}

func reportAdmin(ctxUser Identity, db *pgxpool.Pool, w http.ResponseWriter, r *http.Request) (bool, bool) {
	var isAdmin bool
	if err := db.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM user_roles ur JOIN roles ro ON ro.id=ur.role_id WHERE ur.user_id=$1 AND ro.code='ADMIN')`, ctxUser.ID).Scan(&isAdmin); err != nil {
		respond(w, 500, map[string]string{"error": "No se pudo validar acceso a sucursales"})
		return false, false
	}
	return isAdmin, true
}

func reportRoutes(mux *http.ServeMux, db *pgxpool.Pool) {
	mux.HandleFunc("GET /api/reports/daily-sales", authMiddleware(db, "sales.create", func(w http.ResponseWriter, r *http.Request) {
		actor := r.Context().Value(userKey).(Identity)
		isAdmin, ok := reportAdmin(actor, db, w, r)
		if !ok {
			return
		}
		date := strings.TrimSpace(r.URL.Query().Get("date"))
		if date == "" {
			date = time.Now().Format("2006-01-02")
		}
		if _, err := time.Parse("2006-01-02", date); err != nil {
			respond(w, 400, map[string]string{"error": "La fecha del reporte no es válida"})
			return
		}
		rows, err := db.Query(r.Context(), `SELECT s.id,s.created_at,s.total::float8,b.name,rg.name,u.username,COALESCE(NULLIF(cu.commercial_name,''),cu.name,NULLIF(s.temporary_customer_name,''),'Consumidor final'),COALESCE(string_agg(DISTINCT CASE sp.method WHEN 'CASH' THEN 'Efectivo' WHEN 'CARD' THEN 'Tarjeta' END,', '),'') FROM sales s JOIN branches b ON b.id=s.branch_id JOIN registers rg ON rg.id=s.register_id JOIN users u ON u.id=s.user_id LEFT JOIN customers cu ON cu.id=s.customer_id LEFT JOIN sale_payments sp ON sp.sale_id=s.id WHERE s.created_at::date=$3::date AND ($2 OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$1 AND ub.branch_id=s.branch_id)) GROUP BY s.id,b.name,rg.name,u.username,cu.id ORDER BY s.created_at DESC,s.id DESC`, actor.ID, isAdmin, date)
		if err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo consultar el reporte diario de ventas"})
			return
		}
		defer rows.Close()
		items := []dailySaleReportItem{}
		total := 0.0
		for rows.Next() {
			var item dailySaleReportItem
			if err = rows.Scan(&item.ID, &item.CreatedAt, &item.Total, &item.BranchName, &item.RegisterName, &item.Cashier, &item.Customer, &item.Payment); err != nil {
				respond(w, 500, map[string]string{"error": "No se pudieron leer las ventas del reporte"})
				return
			}
			total += item.Total
			items = append(items, item)
		}
		if err = rows.Err(); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudieron leer las ventas del reporte"})
			return
		}
		respond(w, 200, map[string]any{"date": date, "transactions": len(items), "total": total, "sales": items})
	}))

	mux.HandleFunc("GET /api/reports/inventory", authMiddleware(db, "products.read", func(w http.ResponseWriter, r *http.Request) {
		actor := r.Context().Value(userKey).(Identity)
		isAdmin, ok := reportAdmin(actor, db, w, r)
		if !ok {
			return
		}
		stockFilter := r.URL.Query().Get("stock")
		if stockFilter != "zero" && stockFilter != "available" {
			respond(w, 400, map[string]string{"error": "Selecciona el reporte de productos sin stock o con stock"})
			return
		}
		condition := "COALESCE(bs.quantity,0)<=0"
		if stockFilter == "available" {
			condition = "COALESCE(bs.quantity,0)>0"
		}
		query := `SELECT b.name,p.id,p.sku,p.name,COALESCE(NULLIF(pu.abbreviation,''),pu.name,''),COALESCE(bs.quantity,0)::float8 FROM branch_items bi JOIN products p ON p.id=bi.product_id AND p.active AND p.item_type='PRODUCT' JOIN branches b ON b.id=bi.branch_id AND b.active JOIN companies c ON c.id=b.company_id AND c.active LEFT JOIN branch_stock bs ON bs.branch_id=bi.branch_id AND bs.product_id=bi.product_id LEFT JOIN product_units pu ON pu.id=p.unit_id WHERE bi.enabled AND ($1 OR EXISTS(SELECT 1 FROM user_branches ub WHERE ub.user_id=$2 AND ub.branch_id=b.id)) AND ` + condition + ` ORDER BY b.name,p.name,p.id`
		rows, err := db.Query(r.Context(), query, isAdmin, actor.ID)
		if err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo consultar el reporte de existencias"})
			return
		}
		defer rows.Close()
		items := []inventoryReportItem{}
		for rows.Next() {
			var item inventoryReportItem
			if err = rows.Scan(&item.BranchName, &item.ProductID, &item.SKU, &item.Name, &item.Unit, &item.Quantity); err != nil {
				respond(w, 500, map[string]string{"error": "No se pudo leer el reporte de existencias"})
				return
			}
			items = append(items, item)
		}
		if err = rows.Err(); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo leer el reporte de existencias"})
			return
		}
		respond(w, 200, map[string]any{"stock": stockFilter, "count": len(items), "items": items})
	}))
}
