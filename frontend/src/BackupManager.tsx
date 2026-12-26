import {useRef,useState} from 'react';
import {AlertTriangle,Download,HardDriveUpload,ShieldCheck} from 'lucide-react';
import './backup-manager.css';

type RestoreResult={ok:boolean;warning:string;safetyBackup:string;safetyToken:string};

export default function BackupManager(){
 const[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[safetyBackup,setSafetyBackup]=useState(''),[safetyToken,setSafetyToken]=useState('');
 const fileInput=useRef<HTMLInputElement|null>(null);
 const downloadBackup=async()=>{
  setBusy(true);setError('');setNotice('');setSafetyBackup('');setSafetyToken('');
  try{
   const response=await fetch('/api/admin/backups/download');
   if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'No se pudo generar el respaldo')}
   const blob=await response.blob(),url=URL.createObjectURL(blob),anchor=document.createElement('a');
   anchor.href=url;anchor.download=response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/i)?.[1]||'respaldo-pos.dump';
    document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);setNotice('El respaldo se generó y se descargó correctamente.');
  }catch(problem){setError(String(problem))}finally{setBusy(false)}
 };
 const restore=async(event:React.FormEvent<HTMLFormElement>)=>{
  event.preventDefault();if(!file)return;
  const accepted=window.confirm(`Vas a reemplazar todos los datos actuales con el contenido de “${file.name}”. Se validará primero y se guardará automáticamente un respaldo de seguridad. La operación cerrará las sesiones activas. ¿Deseas continuar?`);
  if(!accepted)return;
  setBusy(true);setError('');setNotice('Validando archivo y preparando respaldo de seguridad...');setSafetyBackup('');setSafetyToken('');
  try{
   const form=new FormData();form.append('backup',file);
   const response=await fetch('/api/admin/backups/restore',{method:'POST',body:form});
   const result=await response.json();if(!response.ok)throw Error(result.error||'No se pudo restaurar el respaldo');
  setSafetyBackup((result as RestoreResult).safetyBackup);setSafetyToken((result as RestoreResult).safetyToken);setNotice(`${(result as RestoreResult).warning} Vuelve a iniciar sesión para continuar.`);setFile(null);
    if(fileInput.current)fileInput.current.value='';
  }catch(problem){setNotice('');setError(String(problem))}finally{setBusy(false)}
 };
 return <section className="backup-manager">
  {error&&<div className="backup-alert backup-alert-error" role="alert"><AlertTriangle size={18}/><span>{error}</span></div>}
  {notice&&<div className="backup-alert backup-alert-success" role="status"><ShieldCheck size={18}/><span>{notice}</span></div>}
  {safetyBackup&&<div className="backup-safety-link"><b>Respaldo de seguridad previo:</b><a href={`/api/admin/backups/${encodeURIComponent(safetyBackup)}?token=${encodeURIComponent(safetyToken)}`}>{safetyBackup}</a><small>Enlace de un solo uso, válido por 30 minutos.</small></div>}
  <section className="admin-card"><div className="backup-heading"><span><Download size={19}/></span><div><h2>Descargar respaldo</h2><p>Genera una copia completa de la base de datos PostgreSQL en formato .dump.</p></div></div><button type="button" className="admin-primary" disabled={busy} onClick={()=>void downloadBackup()}><Download size={16}/>{busy?'Procesando...':'Generar y descargar respaldo'}</button></section>
  <section className="admin-card"><div className="backup-heading"><span><HardDriveUpload size={19}/></span><div><h2>Restaurar respaldo</h2><p>Solo se aceptan archivos .dump generados desde esta sección. El archivo se valida y prueba antes de reemplazar la base activa.</p></div></div>
   <div className="backup-alert backup-alert-warning" role="note"><AlertTriangle size={18}/><span>La restauración reemplaza todos los datos actuales y cierra las sesiones activas. Antes de aplicarla se genera un respaldo automático de la base actual.</span></div>
    <form className="backup-restore-form" onSubmit={event=>void restore(event)}><label>Archivo de respaldo<input ref={fileInput} type="file" accept=".dump,application/octet-stream" required disabled={busy} onChange={event=>{setFile(event.target.files?.[0]||null);setError('');setNotice('')}}/></label>{file&&<small>{file.name} · {(file.size/1024/1024).toFixed(2)} MB</small>}<button type="submit" className="backup-restore-button" disabled={busy||!file}><HardDriveUpload size={16}/>{busy?'Validando y restaurando...':'Validar y restaurar'}</button></form>
  </section>
 </section>;
}
