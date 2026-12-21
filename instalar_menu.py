from pathlib import Path
import sys, shutil
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
main=root/'frontend/src/main.tsx'
products=root/'frontend/src/Products.tsx'
if not main.exists() or not products.exists():
    raise SystemExit('Error: ejecuta desde pos-honduras con frontend/src/main.tsx y Products.tsx existentes. No se modificó nada.')
s=main.read_text(encoding='utf-8')
if "import Products from './Products';" not in s:
    s="import Products from './Products';\n"+s
if "view==='productos'" not in s:
    marker="<div className=\"sidebottom\">"
    if marker not in s: raise SystemExit('No se encontró el menú de v0.5; no se modificó nada.')
    s=s.replace(marker,"{user.permissions.includes('catalog.manage')&&<nav><button className={view==='productos'?'active':''} onClick={()=>setView('productos')}>📦 Productos e Inventario</button></nav>}"+marker,1)
    start="{view==='ventas'&&user.permissions.includes('products.read')?"
    if start not in s: raise SystemExit('No se encontró el selector de vistas de v0.5; no se modificó nada.')
    s=s.replace(start,"{view==='productos'&&user.permissions.includes('catalog.manage')?<Products/>:view==='ventas'&&user.permissions.includes('products.read')?",1)
    s=s.replace("view==='org'?'Empresas y sucursales':'Panel general'","view==='org'?'Empresas y sucursales':view==='productos'?'Productos e Inventario':'Panel general'",1)
shutil.copy2(main,main.with_suffix('.tsx.bak'))
main.write_text(s,encoding='utf-8')
print('Menú integrado. Reconstruye con: docker compose up -d --build web')
