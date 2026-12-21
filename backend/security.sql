CREATE TABLE IF NOT EXISTS roles (
 id BIGSERIAL PRIMARY KEY,
 code TEXT UNIQUE NOT NULL,
 description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS permissions (
 code TEXT PRIMARY KEY,
 description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS role_permissions (
 role_id BIGINT NOT NULL REFERENCES roles(id),
 permission_code TEXT NOT NULL REFERENCES permissions(code),
 PRIMARY KEY(role_id, permission_code)
);
CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY,
 username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_roles (
 user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role_id BIGINT NOT NULL REFERENCES roles(id),
 PRIMARY KEY(user_id,role_id)
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_log (
 id BIGSERIAL PRIMARY KEY,
 user_id BIGINT REFERENCES users(id),
 action TEXT NOT NULL,
 details TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO roles(code,description) VALUES ('ADMIN','Administrador'),('CAJERO','Cajero'),('INVENTARIO','Inventario') ON CONFLICT DO NOTHING;
INSERT INTO permissions(code,description) VALUES
 ('sales.create','Registrar ventas'),('products.read','Consultar productos'),('inventory.read','Consultar inventario'),('users.manage','Administrar usuarios')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code)
 SELECT r.id,p.code FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code)
 SELECT r.id,p.code FROM roles r JOIN permissions p ON p.code IN ('sales.create','products.read') WHERE r.code='CAJERO' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_code)
 SELECT r.id,p.code FROM roles r JOIN permissions p ON p.code IN ('products.read','inventory.read') WHERE r.code='INVENTARIO' ON CONFLICT DO NOTHING;
