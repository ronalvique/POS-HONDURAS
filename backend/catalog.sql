ALTER TABLE products ADD COLUMN IF NOT EXISTS item_type TEXT NOT NULL DEFAULT 'PRODUCT' CHECK(item_type IN ('PRODUCT','SERVICE'));
ALTER TABLE products DROP COLUMN IF EXISTS track_stock;
ALTER TABLE products ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS wholesale_price NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK(tax_rate>=0 AND tax_rate<=100);
ALTER TABLE products ADD COLUMN IF NOT EXISTS tax_category TEXT NOT NULL DEFAULT 'EXEMPT' CHECK(tax_category IN ('EXEMPT','ZERO_RATE','TAXABLE_15','TAXABLE_18','TAXABLE_CUSTOM'));
UPDATE products SET tax_category=CASE tax_rate WHEN 15 THEN 'TAXABLE_15' WHEN 18 THEN 'TAXABLE_18' ELSE 'TAXABLE_CUSTOM' END WHERE tax_rate>0 AND tax_category='EXEMPT';
ALTER TABLE products ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS product_units(id BIGSERIAL PRIMARY KEY,name TEXT NOT NULL UNIQUE,abbreviation TEXT NOT NULL DEFAULT '',active BOOLEAN NOT NULL DEFAULT TRUE);
ALTER TABLE products ADD COLUMN IF NOT EXISTS unit_id BIGINT REFERENCES product_units(id);
INSERT INTO product_units(name,abbreviation) VALUES ('Unidad','UND'),('Caja','CJ'),('Fardo','FD'),('Paquete','PQT') ON CONFLICT(name) DO NOTHING;
CREATE TABLE IF NOT EXISTS branch_items(branch_id BIGINT NOT NULL REFERENCES branches(id),product_id BIGINT NOT NULL REFERENCES products(id),enabled BOOLEAN NOT NULL DEFAULT TRUE,PRIMARY KEY(branch_id,product_id));
CREATE TABLE IF NOT EXISTS inventory_movements(id BIGSERIAL PRIMARY KEY,branch_id BIGINT NOT NULL REFERENCES branches(id),product_id BIGINT NOT NULL REFERENCES products(id),user_id BIGINT NOT NULL REFERENCES users(id),delta NUMERIC(12,3) NOT NULL,reason TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS inventory_transfers(id BIGSERIAL PRIMARY KEY,source_branch_id BIGINT NOT NULL REFERENCES branches(id),destination_branch_id BIGINT NOT NULL REFERENCES branches(id),product_id BIGINT NOT NULL REFERENCES products(id),quantity NUMERIC(12,3) NOT NULL CHECK(quantity>0),user_id BIGINT NOT NULL REFERENCES users(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),CHECK(source_branch_id<>destination_branch_id));
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS transfer_id BIGINT REFERENCES inventory_transfers(id);
INSERT INTO branch_items(branch_id,product_id,enabled) SELECT b.id,p.id,TRUE FROM branches b CROSS JOIN products p WHERE TRUE ON CONFLICT(branch_id,product_id) DO NOTHING;
INSERT INTO permissions(code,description) VALUES ('catalog.manage','Administrar catálogo y asignaciones') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY,value BOOLEAN NOT NULL);
INSERT INTO app_settings(key,value) VALUES ('inventory_tracking',TRUE) ON CONFLICT(key) DO NOTHING;
INSERT INTO app_settings(key,value) VALUES ('require_customer',FALSE) ON CONFLICT(key) DO NOTHING;
CREATE TABLE IF NOT EXISTS print_settings (
 singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK(singleton),
 invoice_paper_size TEXT NOT NULL DEFAULT 'LETTER' CHECK(invoice_paper_size IN ('LETTER','THERMAL_58','THERMAL_80')),
 cai_enabled BOOLEAN NOT NULL DEFAULT FALSE,
 cai_code TEXT NOT NULL DEFAULT '',
 cai_expiration_date DATE,
 cai_document_type TEXT NOT NULL DEFAULT 'FACTURA',
 cai_establishment TEXT NOT NULL DEFAULT '',
 cai_emission_point TEXT NOT NULL DEFAULT '',
 cai_range_start TEXT NOT NULL DEFAULT '',
 cai_range_end TEXT NOT NULL DEFAULT ''
);
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_code TEXT NOT NULL DEFAULT '';
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_expiration_date DATE;
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_document_type TEXT NOT NULL DEFAULT 'FACTURA';
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_establishment TEXT NOT NULL DEFAULT '';
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_emission_point TEXT NOT NULL DEFAULT '';
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_range_start TEXT NOT NULL DEFAULT '';
ALTER TABLE print_settings ADD COLUMN IF NOT EXISTS cai_range_end TEXT NOT NULL DEFAULT '';
INSERT INTO print_settings(singleton,invoice_paper_size) VALUES (TRUE,'LETTER') ON CONFLICT(singleton) DO NOTHING;
CREATE TABLE IF NOT EXISTS customers (
 id BIGSERIAL PRIMARY KEY,
 type TEXT NOT NULL CHECK(type IN ('NATURAL','LEGAL')),
 name TEXT NOT NULL CHECK(length(trim(name))>0),
 identity_number TEXT NOT NULL DEFAULT '',
 tax_id TEXT NOT NULL DEFAULT '',
 commercial_name TEXT NOT NULL DEFAULT '',
 contact_name TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '',
 email TEXT NOT NULL DEFAULT '',
 address TEXT NOT NULL DEFAULT '',
 wholesale BOOLEAN NOT NULL DEFAULT FALSE,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS wholesale BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_id BIGINT REFERENCES customers(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS temporary_customer_name TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS branch_cai_settings (
 branch_id BIGINT PRIMARY KEY REFERENCES branches(id) ON DELETE CASCADE,
 cai_enabled BOOLEAN NOT NULL DEFAULT FALSE,
 cai_code TEXT NOT NULL DEFAULT '',
 cai_expiration_date DATE,
 cai_document_type TEXT NOT NULL DEFAULT 'FACTURA',
 cai_establishment TEXT NOT NULL DEFAULT '',
 cai_emission_point TEXT NOT NULL DEFAULT '',
 cai_range_start TEXT NOT NULL DEFAULT '',
 cai_range_end TEXT NOT NULL DEFAULT '',
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_identity ON customers(identity_number) WHERE identity_number<>'';
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_tax_id ON customers(tax_id) WHERE tax_id<>'';
INSERT INTO role_permissions(role_id,permission_code) SELECT r.id,p.code FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' AND p.code='catalog.manage' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code) SELECT r.id,p.code FROM roles r CROSS JOIN permissions p WHERE r.code='INVENTARIO' AND p.code IN ('catalog.manage','stock.manage') ON CONFLICT DO NOTHING;
INSERT INTO permissions(code,description) VALUES ('customers.manage','Administrar clientes') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code) SELECT r.id,p.code FROM roles r CROSS JOIN permissions p WHERE r.code IN ('ADMIN','CAJERO') AND p.code='customers.manage' ON CONFLICT DO NOTHING;
