package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"strconv"
	"strings"
	"html/template"
	"time"
	"unicode/utf8"
)

type invoiceHTMLData struct {
	Invoice       saleInvoice
	PaperWidthCSS template.CSS
	PaperHeightCSS template.CSS
	ContentWidthCSS template.CSS
	PaddingCSS    template.CSS
	PaperClass    string
	CreatedAt     string
	Thermal       bool
}

var invoiceHTMLTemplate = template.Must(template.New("invoice").Funcs(template.FuncMap{
	"money": func(amount float64) string { return fmt.Sprintf("L %.2f", amount) },
	"quantity": func(amount float64) string { return strconv.FormatFloat(amount, 'f', -1, 64) },
	"isCash": func(method string) bool { return method == "CASH" },
	"taxLabel": func(category string, rate float64) string {
		switch category {
		case "EXEMPT":
			return "Exento"
		case "ZERO_RATE":
			return "Alícuota 0%"
		case "TAXABLE_15":
			return "Gravado 15%"
		case "TAXABLE_18":
			return "Gravado 18%"
		default:
			return fmt.Sprintf("Gravado %.2f%%", rate)
		}
	},
}).Parse(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
@page{size:{{.PaperWidthCSS}} {{.PaperHeightCSS}};margin:0}
*{box-sizing:border-box}
html,body{width:{{.PaperWidthCSS}};margin:0;padding:0;color:#172b32;font-family:Arial,Helvetica,sans-serif}
body{padding:{{.PaddingCSS}};font-size:{{if eq .PaperClass "thermal-58"}}8px{{else if .Thermal}}9px{{else}}11px{{end}}}
.receipt{width:{{.ContentWidthCSS}}}
header{text-align:center;line-height:1.35}
h1{font-size:{{if .Thermal}}13px{{else}}20px{{end}};margin:0 0 3px}
h2{font-size:{{if .Thermal}}11px{{else}}15px{{end}};margin:0 0 2px}
.rule{border:0;border-top:1px solid #637276;margin:7px 0}
.title{font-weight:bold;font-size:{{if .Thermal}}11px{{else}}16px{{end}};margin-top:7px}
.details{margin:8px 0;line-height:1.5}
.customer{margin:7px 0}
.cai{margin:8px 0;padding:6px;border:1px solid #637276;line-height:1.45;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:inherit}
th,td{padding:4px 2px;border-bottom:1px solid #ccd4d5;text-align:right;vertical-align:top;overflow-wrap:anywhere}
th:first-child,td:first-child{text-align:left;width:{{if eq .PaperClass "thermal-58"}}42%{{else}}45%{{end}}}
th:nth-child(2){width:{{if eq .PaperClass "thermal-58"}}12%{{else}}13%{{end}}}
th:nth-child(3){width:{{if eq .PaperClass "thermal-58"}}22%{{else}}19%{{end}}}
th:nth-child(4){width:{{if eq .PaperClass "thermal-58"}}24%{{else}}23%{{end}}}
.item-name{font-weight:600}.unit,.reference{display:block;color:#536568;font-size:0.9em}
.tax-category{display:block;color:#536568;font-size:0.85em}
.tax-summary{margin:8px 0;line-height:1.55}.tax-row{display:flex;justify-content:space-between;gap:6px}
.total{display:flex;justify-content:space-between;font-weight:bold;font-size:{{if .Thermal}}13px{{else}}17px{{end}};border-top:2px solid #172b32;border-bottom:2px solid #172b32;padding:7px 2px;margin:9px 0}
.payments{line-height:1.6}.payment{display:flex;justify-content:space-between;gap:6px}
footer{margin-top:10px;padding-top:7px;border-top:1px solid #9da9aa;text-align:center;color:#536568;font-size:9px;line-height:1.35}
{{if .Thermal}}.receipt{overflow-wrap:anywhere}th,td{padding:3px 1px}{{end}}
</style>
</head>
<body><main class="receipt">
<header>
<h1>{{.Invoice.CompanyName}}</h1>
{{if and .Invoice.LegalName (ne .Invoice.LegalName .Invoice.CompanyName)}}<div>{{.Invoice.LegalName}}</div>{{end}}
{{if .Invoice.CompanyTaxID}}<div>RTN: {{.Invoice.CompanyTaxID}}</div>{{end}}
{{if .Invoice.CompanyAddress}}<div>{{.Invoice.CompanyAddress}}</div>{{end}}
{{if .Invoice.CompanyPhone}}<div>Tel: {{.Invoice.CompanyPhone}}</div>{{end}}
<hr class="rule">
<h2>{{.Invoice.BranchName}}</h2>
{{if .Invoice.BranchAddress}}<div>{{.Invoice.BranchAddress}}</div>{{end}}
{{if .Invoice.BranchPhone}}<div>Tel: {{.Invoice.BranchPhone}}</div>{{end}}
<div class="title">COMPROBANTE DE VENTA</div>
</header>
{{if .Invoice.CAIEnabled}}<section class="cai"><b>{{.Invoice.CAIDocumentType}}</b><br>CAI: {{.Invoice.CAICode}}<br>Establecimiento: {{.Invoice.CAIEstablishment}} · Punto de emisión: {{.Invoice.CAIEmissionPoint}}<br>Rango autorizado: {{.Invoice.CAIRangeStart}} al {{.Invoice.CAIRangeEnd}}<br>Fecha límite de emisión: {{.Invoice.CAIExpirationDate}}</section>{{end}}
<hr class="rule">
<section class="details">
<div><b>Venta:</b> #{{.Invoice.ID}}</div><div><b>Fecha:</b> {{.CreatedAt}}</div>
<div><b>Caja:</b> {{.Invoice.RegisterName}}</div><div><b>Atendió:</b> {{.Invoice.CashierName}}</div>
</section>
<section class="customer"><div><b>Tipo de comprador:</b> {{if eq .Invoice.CustomerKind "REGISTERED"}}Cliente registrado{{else if eq .Invoice.CustomerKind "TEMPORARY"}}Cliente temporal{{else}}Consumidor final{{end}}</div><div><b>Cliente:</b> {{.Invoice.CustomerName}}</div>
{{if .Invoice.CustomerIdentity}}<div>DNI: {{.Invoice.CustomerIdentity}}</div>{{end}}
{{if .Invoice.CustomerTaxID}}<div>RTN: {{.Invoice.CustomerTaxID}}</div>{{end}}
{{if and (eq .Invoice.CustomerType "LEGAL") .Invoice.CustomerContact}}<div>Contacto: {{.Invoice.CustomerContact}}</div>{{end}}
</section>
<table><thead><tr><th>Artículo</th><th>Cant.</th><th>Precio</th><th>Total</th></tr></thead><tbody>
{{range .Invoice.Items}}<tr><td><span class="item-name">{{.Name}}</span>{{if .Unit}}<small class="unit">{{.Unit}}</small>{{end}}<small class="tax-category">{{taxLabel .TaxCategory .TaxRate}}</small></td><td>{{quantity .Quantity}}</td><td>{{money .UnitPrice}}</td><td>{{money .Total}}</td></tr>{{end}}
</tbody></table>
<section class="tax-summary">
<div class="tax-row"><span>Importe Exento</span><b>{{money .Invoice.ExemptAmount}}</b></div>
<div class="tax-row"><span>Importe Exonerado (no aplicado)</span><b>{{money .Invoice.ExoneratedAmount}}</b></div>
<div class="tax-row"><span>Importe Gravado al 15%</span><b>{{money .Invoice.Taxable15Amount}}</b></div>
<div class="tax-row"><span>ISV 15%</span><b>{{money .Invoice.Tax15Amount}}</b></div>
<div class="tax-row"><span>Importe Gravado al 18%</span><b>{{money .Invoice.Taxable18Amount}}</b></div>
<div class="tax-row"><span>ISV 18%</span><b>{{money .Invoice.Tax18Amount}}</b></div>
<div class="tax-row"><span>Importe con alícuota cero</span><b>{{money .Invoice.ZeroRatedAmount}}</b></div>
{{if gt .Invoice.CustomTaxableAmount 0.0}}<div class="tax-row"><span>Otros importes gravados</span><b>{{money .Invoice.CustomTaxableAmount}}</b></div><div class="tax-row"><span>ISV otras tasas</span><b>{{money .Invoice.CustomTaxAmount}}</b></div>{{end}}
<div class="tax-row"><span>Total ISV</span><b>{{money .Invoice.TotalTax}}</b></div>
</section>
<div class="total"><span>TOTAL</span><span>{{money .Invoice.Total}}</span></div>
<section class="payments"><b>Pagos</b>
{{range .Invoice.Payments}}<div class="payment"><span>{{if isCash .Method}}Efectivo{{else}}Tarjeta{{end}}</span><b>{{money .Amount}}</b></div>
{{if .ReceiptReference}}<small class="reference">Referencia: {{.ReceiptReference}}</small>{{end}}
{{if and (isCash .Method) (gt .ChangeAmount 0.0)}}<div class="payment"><span>Cambio</span><b>{{money .ChangeAmount}}</b></div>{{end}}
{{end}}</section>
</main></body></html>`))

func renderInvoicePDF(ctx context.Context, gotenbergURL string, invoice saleInvoice) ([]byte, error) {
	widthMM := 215.9
	paddingMM := 10.0
	thermal := false
	className := "letter"
	switch invoice.PaperSize {
	case "THERMAL_58":
		widthMM, paddingMM, thermal, className = 58, 2, true, "thermal-58"
	case "THERMAL_80":
		widthMM, paddingMM, thermal, className = 80, 3, true, "thermal-80"
	}
	contentWidth := widthMM - paddingMM*2
	heightMM := 279.4
	if thermal {
		heightMM = estimateThermalHeight(invoice, contentWidth, paddingMM, className == "thermal-58")
	}
	data := invoiceHTMLData{
		Invoice: invoice, PaperWidthCSS: template.CSS(strconv.FormatFloat(widthMM, 'f', 2, 64) + "mm"),
		PaperHeightCSS: template.CSS(strconv.FormatFloat(heightMM, 'f', 2, 64) + "mm"),
		ContentWidthCSS: template.CSS(strconv.FormatFloat(contentWidth, 'f', 2, 64) + "mm"),
		PaddingCSS: template.CSS(strconv.FormatFloat(paddingMM, 'f', 2, 64) + "mm"),
		PaperClass: className, CreatedAt: invoice.CreatedAt.Format("02/01/2006 15:04"), Thermal: thermal,
	}
	var html bytes.Buffer
	if err := invoiceHTMLTemplate.Execute(&html, data); err != nil {
		return nil, fmt.Errorf("render invoice HTML: %w", err)
	}
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	file, err := form.CreateFormFile("files", "index.html")
	if err != nil {
		return nil, err
	}
	if _, err = file.Write(html.Bytes()); err != nil {
		return nil, err
	}
	fields := map[string]string{
		"paperWidth":       strconv.FormatFloat(widthMM/25.4, 'f', 4, 64),
		"paperHeight":      strconv.FormatFloat(heightMM/25.4, 'f', 4, 64),
		"preferCssPageSize": "true",
		"printBackground":  "true",
		"marginTop":        "0",
		"marginBottom":     "0",
		"marginLeft":       "0",
		"marginRight":      "0",
	}
	for key, value := range fields {
		if err = form.WriteField(key, value); err != nil {
			return nil, err
		}
	}
	if err = form.Close(); err != nil {
		return nil, err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(gotenbergURL, "/")+"/forms/chromium/convert/html", &body)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Content-Type", form.FormDataContentType())
	client := &http.Client{Timeout: 60 * time.Second}
	response, err := client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("request Gotenberg: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Gotenberg returned HTTP %d", response.StatusCode)
	}
	pdf, err := io.ReadAll(io.LimitReader(response.Body, 20<<20))
	if err != nil {
		return nil, fmt.Errorf("read generated PDF: %w", err)
	}
	return pdf, nil
}

func estimateThermalHeight(invoice saleInvoice, contentWidth, paddingMM float64, narrow bool) float64 {
	columns := 38
	if narrow {
		columns = 25
	}
	lineCount := func(value string) float64 {
		runes := utf8.RuneCountInString(value)
		if runes == 0 {
			return 0
		}
		return float64((runes + columns - 1) / columns)
	}
	lines := 0.0
	for _, value := range []string{invoice.CompanyName, invoice.LegalName, invoice.CompanyTaxID, invoice.CompanyAddress, invoice.CompanyPhone, invoice.BranchName, invoice.BranchAddress, invoice.BranchPhone, invoice.RegisterName, invoice.CashierName, invoice.CustomerName, invoice.CustomerIdentity, invoice.CustomerTaxID} {
		lines += lineCount(value)
	}
	itemLines := 0.0
	for _, item := range invoice.Items {
		itemLines += lineCount(item.Name + " " + item.Unit)
	}
	paymentLines := 0.0
	for _, payment := range invoice.Payments {
		paymentLines += 1 + lineCount(payment.ReceiptReference)
		if payment.ChangeAmount > 0 {
			paymentLines++
		}
	}
	lineHeight := 4.2
	if narrow {
		lineHeight = 3.8
	}
	height := 112 + 2*paddingMM + (lines+itemLines+paymentLines)*lineHeight
	if height < 105 {
		height = 105
	}
	return height
}