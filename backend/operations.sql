CREATE TABLE IF NOT EXISTS branch_stock (
 branch_id BIGINT NOT NULL REFERENCES branches(id),
 product_id BIGINT NOT NULL REFERENCES products(id),
 quantity NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK(quantity>=0),
 PRIMARY KEY(branch_id,product_id)
);
CREATE TABLE IF NOT EXISTS cash_shifts (
 id BIGSERIAL PRIMARY KEY,
 register_id BIGINT NOT NULL REFERENCES registers(id),
 opened_by BIGINT NOT NULL REFERENCES users(id),
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 opening_amount NUMERIC(12,2) NOT NULL CHECK(opening_amount>=0),
 closed_by BIGINT REFERENCES users(id),
 closed_at TIMESTAMPTZ,
 counted_amount NUMERIC(12,2),
 CHECK((closed_at IS NULL AND closed_by IS NULL AND counted_amount IS NULL) OR (closed_at IS NOT NULL AND closed_by IS NOT NULL AND counted_amount IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_shift_per_register ON cash_shifts(register_id) WHERE closed_at IS NULL;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS company_id BIGINT REFERENCES companies(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS branch_id BIGINT REFERENCES branches(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS register_id BIGINT REFERENCES registers(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS shift_id BIGINT REFERENCES cash_shifts(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users(id);
CREATE INDEX IF NOT EXISTS idx_sales_branch_created ON sales(branch_id,created_at);
INSERT INTO permissions(code,description) VALUES
 ('shifts.manage','Abrir y cerrar caja'),
 ('stock.manage','Ajustar existencias por sucursal') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' AND p.code IN ('shifts.manage','stock.manage') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code FROM roles r CROSS JOIN permissions p WHERE r.code='CAJERO' AND p.code='shifts.manage' ON CONFLICT DO NOTHING;
