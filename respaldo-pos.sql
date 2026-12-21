--
-- PostgreSQL database dump
--

\restrict EhddlGIuYJGniS3XIrRbT7pXfaGM8rxswszgdWeKBSZ8qHZMmFXiF6V5gGNx7xp

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    user_id bigint,
    action text NOT NULL,
    details text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.audit_log OWNER TO pos;

--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: pos
--

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_log_id_seq OWNER TO pos;

--
-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: pos
--

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.permissions (
    code text NOT NULL,
    description text NOT NULL
);


ALTER TABLE public.permissions OWNER TO pos;

--
-- Name: products; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.products (
    id bigint NOT NULL,
    sku text NOT NULL,
    name text NOT NULL,
    price numeric(12,2) NOT NULL,
    stock numeric(12,3) DEFAULT 0 NOT NULL,
    CONSTRAINT products_price_check CHECK ((price >= (0)::numeric))
);


ALTER TABLE public.products OWNER TO pos;

--
-- Name: products_id_seq; Type: SEQUENCE; Schema: public; Owner: pos
--

CREATE SEQUENCE public.products_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.products_id_seq OWNER TO pos;

--
-- Name: products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: pos
--

ALTER SEQUENCE public.products_id_seq OWNED BY public.products.id;


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.role_permissions (
    role_id bigint NOT NULL,
    permission_code text NOT NULL
);


ALTER TABLE public.role_permissions OWNER TO pos;

--
-- Name: roles; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.roles (
    id bigint NOT NULL,
    code text NOT NULL,
    description text NOT NULL
);


ALTER TABLE public.roles OWNER TO pos;

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: pos
--

CREATE SEQUENCE public.roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO pos;

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: pos
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: sale_items; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.sale_items (
    sale_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    CONSTRAINT sale_items_quantity_check CHECK ((quantity > (0)::numeric))
);


ALTER TABLE public.sale_items OWNER TO pos;

--
-- Name: sales; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.sales (
    id bigint NOT NULL,
    total numeric(12,2) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.sales OWNER TO pos;

--
-- Name: sales_id_seq; Type: SEQUENCE; Schema: public; Owner: pos
--

CREATE SEQUENCE public.sales_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sales_id_seq OWNER TO pos;

--
-- Name: sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: pos
--

ALTER SEQUENCE public.sales_id_seq OWNED BY public.sales.id;


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.sessions (
    token_hash text NOT NULL,
    user_id bigint NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.sessions OWNER TO pos;

--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.user_roles (
    user_id bigint NOT NULL,
    role_id bigint NOT NULL
);


ALTER TABLE public.user_roles OWNER TO pos;

--
-- Name: users; Type: TABLE; Schema: public; Owner: pos
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    username text NOT NULL,
    password_hash text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.users OWNER TO pos;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: pos
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO pos;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: pos
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);


--
-- Name: products id; Type: DEFAULT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.products ALTER COLUMN id SET DEFAULT nextval('public.products_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: sales id; Type: DEFAULT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.sales ALTER COLUMN id SET DEFAULT nextval('public.sales_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Data for Name: audit_log; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.audit_log (id, user_id, action, details, created_at) FROM stdin;
1	1	auth.login		2026-12-18 18:02:49.933989+00
2	1	auth.logout		2026-12-18 18:03:56.109196+00
3	1	auth.login		2026-12-18 20:58:43.978877+00
4	1	users.create	CAJERO 1	2026-12-18 21:18:43.921404+00
5	1	auth.logout		2026-12-18 21:19:04.197849+00
6	2	auth.login		2026-12-18 21:19:14.184076+00
7	2	auth.logout		2026-12-18 21:19:25.758199+00
8	1	auth.login		2026-12-18 21:19:36.860361+00
9	1	sales.create	2	2026-12-18 21:28:46.423474+00
\.


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.permissions (code, description) FROM stdin;
sales.create	Registrar ventas
products.read	Consultar productos
inventory.read	Consultar inventario
users.manage	Administrar usuarios
\.


--
-- Data for Name: products; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.products (id, sku, name, price, stock) FROM stdin;
2	1002	Aceite 900 ml	55.00	38.000
1	1001	Arroz 1 lb	18.50	95.000
3	1003	Martillo	185.00	9.000
\.


--
-- Data for Name: role_permissions; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.role_permissions (role_id, permission_code) FROM stdin;
1	sales.create
1	products.read
1	inventory.read
1	users.manage
2	sales.create
2	products.read
3	products.read
3	inventory.read
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.roles (id, code, description) FROM stdin;
1	ADMIN	Administrador
2	CAJERO	Cajero
3	INVENTARIO	Inventario
\.


--
-- Data for Name: sale_items; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.sale_items (sale_id, product_id, quantity, unit_price) FROM stdin;
1	2	1.000	55.00
1	1	1.000	18.50
1	3	1.000	185.00
2	2	6.000	55.00
2	1	4.000	18.50
2	3	2.000	185.00
\.


--
-- Data for Name: sales; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.sales (id, total, created_at) FROM stdin;
1	258.50	2026-12-17 20:58:56.230702+00
2	774.00	2026-12-18 21:28:46.41323+00
\.


--
-- Data for Name: sessions; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.sessions (token_hash, user_id, expires_at, created_at) FROM stdin;
2baceeebaf63a3861fd9706805ffcb72daad8875ff2fabec14c6aa9edffced00	1	2026-12-19 05:19:36.857476+00	2026-12-18 21:19:36.857476+00
\.


--
-- Data for Name: user_roles; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.user_roles (user_id, role_id) FROM stdin;
1	1
2	2
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: pos
--

COPY public.users (id, username, password_hash, active, created_at) FROM stdin;
1	admin	$2a$12$7lmqXTl.Vpqm6v5WomiTkuatwbb9gSLxt3JDzFIeBNTkoIa8G1SxC	t	2026-12-17 21:59:02.054372+00
2	CAJERO 1	$2a$10$Okrmrn6otGm6BH/hr/PqFedKK0w72iVkesWQ0EV3/xzTz6tJmW1TG	t	2026-12-18 21:18:43.915905+00
\.


--
-- Name: audit_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: pos
--

SELECT pg_catalog.setval('public.audit_log_id_seq', 9, true);


--
-- Name: products_id_seq; Type: SEQUENCE SET; Schema: public; Owner: pos
--

SELECT pg_catalog.setval('public.products_id_seq', 3, true);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: pos
--

SELECT pg_catalog.setval('public.roles_id_seq', 21, true);


--
-- Name: sales_id_seq; Type: SEQUENCE SET; Schema: public; Owner: pos
--

SELECT pg_catalog.setval('public.sales_id_seq', 2, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: pos
--

SELECT pg_catalog.setval('public.users_id_seq', 2, true);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (code);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: products products_sku_key; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_sku_key UNIQUE (sku);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (role_id, permission_code);


--
-- Name: roles roles_code_key; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_code_key UNIQUE (code);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: sales sales_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: audit_log audit_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: role_permissions role_permissions_permission_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_code_fkey FOREIGN KEY (permission_code) REFERENCES public.permissions(code);


--
-- Name: role_permissions role_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id);


--
-- Name: sale_items sale_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: sale_items sale_items_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id);


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id);


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: pos
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict EhddlGIuYJGniS3XIrRbT7pXfaGM8rxswszgdWeKBSZ8qHZMmFXiF6V5gGNx7xp

