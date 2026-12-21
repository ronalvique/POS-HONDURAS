CREATE TABLE IF NOT EXISTS companies (
 id BIGSERIAL PRIMARY KEY,
 legal_name TEXT NOT NULL,
 trade_name TEXT NOT NULL,
 rtn TEXT NOT NULL UNIQUE,
 email TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '',
 address TEXT NOT NULL DEFAULT '',
 active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS branches (
 id BIGSERIAL PRIMARY KEY,
 company_id BIGINT NOT NULL REFERENCES companies(id),
 code TEXT NOT NULL,
 name TEXT NOT NULL,
 address TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '',
 active BOOLEAN NOT NULL DEFAULT true,
 UNIQUE(company_id,code),
 UNIQUE(id,company_id)
);
CREATE TABLE IF NOT EXISTS registers (
 id BIGSERIAL PRIMARY KEY,
 branch_id BIGINT NOT NULL REFERENCES branches(id),
 code TEXT NOT NULL,
 name TEXT NOT NULL,
 active BOOLEAN NOT NULL DEFAULT true,
 UNIQUE(branch_id,code)
);
CREATE TABLE IF NOT EXISTS user_branches (
 user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 branch_id BIGINT NOT NULL REFERENCES branches(id),
 PRIMARY KEY(user_id,branch_id)
);
INSERT INTO permissions(code,description) VALUES
 ('companies.manage','Administrar empresas'),
 ('branches.manage','Administrar sucursales'),
 ('registers.manage','Administrar cajas'),
 ('branches.assign','Asignar sucursales a usuarios')
ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code FROM roles r CROSS JOIN permissions p
WHERE r.code='ADMIN' AND p.code IN ('companies.manage','branches.manage','registers.manage','branches.assign')
ON CONFLICT DO NOTHING;
