const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const areas=['Producción','Lavado','Envasado','Almacenamiento','Servicios generales'];
const turnos=['Matutino','Vespertino','Nocturno'];
const publicDir=path.join(__dirname,'public');
const dbPath=process.env.DB_PATH || path.join(__dirname,'database','aquabi.sqlite');
fs.mkdirSync(path.dirname(dbPath),{recursive:true});
const db=new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
db.exec(fs.readFileSync(path.join(__dirname,'database','schema.sql'),'utf8'));
const iso=d=>d.toISOString().slice(0,10);
const round=(n,d=1)=>Number(n.toFixed(d));
function seed(){
 if(db.prepare('SELECT count(*) n FROM mediciones').get().n) return;
 let rng=317; const random=()=>((rng=(rng*16807)%2147483647)/2147483647);
 const end=new Date('2026-12-10T12:00:00Z'); const start=new Date(end); start.setUTCFullYear(start.getUTCFullYear()-3); start.setUTCDate(start.getUTCDate()+1);
 const insert=db.prepare('INSERT INTO mediciones VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
 const add=db.prepare('INSERT INTO incidencias VALUES (?,?,?,?,?,?,?,?)');
 db.exec('BEGIN');
 try{let id=0;for(let date=new Date(start);date<=end;date.setUTCDate(date.getUTCDate()+1)){
  for(let a=0;a<areas.length;a++) for(let t=0;t<turnos.length;t++){
   const fecha=iso(date); const leak=random()<.035+(a===1?.025:0); const fail=random()<.025; const maintenance=random()<.024 || (fail&&random()<.5);
   const season=1+.12*Math.sin(date.getUTCMonth()*Math.PI/6); const units=a<3?Math.round((8500+a*1100)*(t===2?.72:1)*(0.8+random()*.4)):0;
   const water=round(([43,35,29,12,17][a]*(t===2?.76:1)*season*(.8+random()*.45)+(leak?18:0)),2);
   const ph=round(7.25+(random()-.5)*1.4+(random()<.035?1.6:0),2); const temp=round(20+random()*8); const turb=round(random()<.045?5.5+random()*3:.3+random()*3,2);
   const quality=ph>=6.5&&ph<=8.5&&turb<=5?'Dentro de parámetros':'Requiere revisión';
   const meter=`M-${String(a+1).padStart(2,'0')}-${t+1}`; const line=`L-${a+1}`;
   insert.run(++id,fecha,['07:00','15:00','23:00'][t],areas[a],line,turnos[t],water,units,ph,temp,turb,quality,meter,fail?'Fuera de servicio':'Operativo',+leak,+maintenance);
   if((end-date)/86400000<90){
    if(leak)add.run(`F-${id}`,'Fuga',fecha,areas[a],meter,water>55?'Alta':'Media','Pendiente','Consumo atípico; verificar físicamente el sistema.');
    if(maintenance)add.run(`M-${id}`,'Mantenimiento',fecha,areas[a],meter,fail?'Alta':'Media','Pendiente','Revisión preventiva o correctiva del equipo.');
    if(quality!=='Dentro de parámetros')add.run(`C-${id}`,'Calidad',fecha,areas[a],meter,'Media','Pendiente','Medición fuera de los criterios de demostración.');
   }
  }
 }db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
}
seed();
const bounds=db.prepare('SELECT min(fecha) inicio,max(fecha) fin,count(*) registros FROM mediciones').get();
const defaults={meta:5,ph_min:6.5,ph_max:8.5,turbidez_max:5};
const prefs=id=>db.prepare('SELECT meta,ph_min,ph_max,turbidez_max FROM preferencias WHERE visitante=?').get(id)||defaults;
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&iso(new Date(s))===s;
function filters(q){let from=q.get('desde')||bounds.inicio,to=q.get('hasta')||bounds.fin; if(!validDate(from)||!validDate(to)||from>to)throw Error('Rango de fechas inválido'); const a=q.get('area')||'',t=q.get('turno')||'',l=q.get('linea')||'';if(a&&!areas.includes(a)||t&&!turnos.includes(t)||l&&!/^L-[1-5]$/.test(l))throw Error('Filtro inválido');return {from,to,a,t,l};}
function rows(f){return db.prepare('SELECT * FROM mediciones WHERE fecha BETWEEN ? AND ? AND (?=\'\' OR area=?) AND (?=\'\' OR turno=?) AND (?=\'\' OR linea=?) ORDER BY fecha DESC,id DESC').all(f.from,f.to,f.a,f.a,f.t,f.t,f.l,f.l);}
function stats(rs,p){const n=rs.length;const sum=k=>rs.reduce((a,r)=>a+r[k],0);const water=sum('consumo_m3'),units=sum('produccion_unidades'); const ok=rs.filter(r=>r.ph>=p.ph_min&&r.ph<=p.ph_max&&r.turbidez_ntu<=p.turbidez_max).length;return {registros:n,consumo:round(water,2),produccion:units,eficiencia:units?round(water*1000/units,2):null,fugas:sum('posible_fuga'),porcentaje_fugas:n?round(sum('posible_fuga')*100/n,2):null,calidad:n?round(ok*100/n,2):null,alertas_calidad:n-ok,ph:n?round(sum('ph')/n,2):null,temperatura:n?round(sum('temperatura_c')/n,2):null,turbidez:n?round(sum('turbidez_ntu')/n,2):null,medidores:n?round(rs.filter(r=>r.estado_medidor==='Operativo').length*100/n,2):null,mantenimiento:sum('mantenimiento')};}
function group(rs,key,p){const m=new Map();rs.forEach(r=>{let k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)});return [...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([label,v])=>({label,...stats(v,p)}));}
function dashboard(q,id){const f=filters(q),rs=rows(f),p=prefs(id),s=stats(rs,p);const from=new Date(f.from),to=new Date(f.to);const span=Math.round((to-from)/86400000)+1;const prevTo=new Date(from-86400000),prevFrom=new Date(from-span*86400000);const prior=stats(rows({...f,from:iso(prevFrom),to:iso(prevTo)}),p);s.variacion=prior.consumo?round((s.consumo-prior.consumo)*100/prior.consumo,2):null;const by=span>93?r=>r.fecha.slice(0,7):r=>r.fecha;const latest=new Map();rs.forEach(r=>{if(!latest.has(r.medidor))latest.set(r.medidor,r)});return {stats:s,trend:group(rs,by,p),areas:group(rs,r=>r.area,p),turnos:group(rs,r=>r.turno,p),lineas:group(rs,r=>r.linea,p),registros:rs.slice(0,100).map(r=>({...r,estado_calidad:r.ph>=p.ph_min&&r.ph<=p.ph_max&&r.turbidez_ntu<=p.turbidez_max?'Dentro de parámetros':'Requiere revisión'})),medidores:[...latest.values()].sort((a,b)=>a.medidor.localeCompare(b.medidor)),preferencias:p};}
function visitor(req,res){let v=(req.headers.cookie||'').match(/(?:^|;\s*)aquabi_demo=([a-f0-9]{32})(?:;|$)/)?.[1];if(!v){v=crypto.randomBytes(16).toString('hex');res.setHeader('Set-Cookie',`aquabi_demo=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${process.env.RENDER?' ; Secure':''}`);}return v;}
function json(res,data,status=200){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>10000)throw Error('Solicitud demasiado grande');}return JSON.parse(text||'{}');}
const states=['Pendiente','En revisión','Confirmada','Resuelta','Leída'];
const allowed={Fuga:['Pendiente','En revisión','Confirmada','Resuelta'],Mantenimiento:['Pendiente','En revisión','Resuelta'],Calidad:['Pendiente','En revisión','Resuelta','Leída']};
const csvCell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css'};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');try{const url=new URL(req.url,'http://localhost');const p=url.pathname;const method=req.method;
 if(method==='GET'&&files[p]){res.writeHead(200,{'Content-Type':mime[path.extname(files[p])],'Cache-Control':'no-cache'});return res.end(fs.readFileSync(path.join(publicDir,files[p])));}
 if(p==='/api/health'&&method==='GET')return json(res,{ok:true,registros:bounds.registros});
 if(!p.startsWith('/api/'))return json(res,{error:'No encontrado'},404);
 const id=visitor(req,res);
 if(method==='GET'&&p==='/api/config')return json(res,{...bounds,areas,turnos,lineas:['L-1','L-2','L-3','L-4','L-5'],clarityId:/^[a-z0-9]+$/i.test(process.env.CLARITY_ID||'')?process.env.CLARITY_ID:''});
 if(method==='GET'&&p==='/api/dashboard')return json(res,dashboard(url.searchParams,id));
 if(method==='GET'&&p==='/api/incidencias'){const f=filters(url.searchParams);const type=url.searchParams.get('tipo')||'';const list=db.prepare(`SELECT i.*,coalesce(c.estado,i.estado) estado FROM incidencias i LEFT JOIN cambios c ON i.id=c.incidencia AND c.visitante=? WHERE i.fecha BETWEEN ? AND ? AND (?='' OR i.area=?) AND (?='' OR i.tipo=?) ORDER BY i.fecha DESC,i.id DESC`).all(id,f.from,f.to,f.a,f.a,type,type);return json(res,list);}
 if(method==='PATCH'&&p.startsWith('/api/incidencias/')){const key=decodeURIComponent(p.slice('/api/incidencias/'.length));const inc=db.prepare('SELECT tipo FROM incidencias WHERE id=?').get(key);if(!inc)return json(res,{error:'Incidencia no encontrada'},404);const b=await body(req);if(!states.includes(b.estado)||!allowed[inc.tipo].includes(b.estado))throw Error('Estado no válido');db.prepare('INSERT INTO cambios VALUES (?,?,?) ON CONFLICT(visitante,incidencia) DO UPDATE SET estado=excluded.estado').run(id,key,b.estado);return json(res,{ok:true});}
 if(method==='PUT'&&p==='/api/preferencias'){const b=await body(req);const {meta,ph_min,ph_max,turbidez_max}=b;if(![meta,ph_min,ph_max,turbidez_max].every(Number.isFinite)||meta<=0||meta>1000||ph_min<0||ph_max>14||ph_min>=ph_max||turbidez_max<=0||turbidez_max>1000)throw Error('Revisa los parámetros');db.prepare('INSERT INTO preferencias VALUES (?,?,?,?,?) ON CONFLICT(visitante) DO UPDATE SET meta=excluded.meta,ph_min=excluded.ph_min,ph_max=excluded.ph_max,turbidez_max=excluded.turbidez_max').run(id,meta,ph_min,ph_max,turbidez_max);return json(res,{ok:true});}
 if(method==='GET'&&p==='/api/reporte.csv'){const rs=rows(filters(url.searchParams)),pr=prefs(id);const cols=['id','fecha','hora','area','linea','turno','consumo_m3','produccion_unidades','ph','temperatura_c','turbidez_ntu','estado_calidad','medidor','estado_medidor','posible_fuga','mantenimiento'];const csv=cols.join(',')+'\n'+rs.map(r=>cols.map(k=>csvCell(k==='estado_calidad'?(r.ph>=pr.ph_min&&r.ph<=pr.ph_max&&r.turbidez_ntu<=pr.turbidez_max?'Dentro de parámetros':'Requiere revisión'):r[k])).join(',')).join('\n');res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="aquabi-mediciones.csv"'});return res.end('\ufeff'+csv);}
 return json(res,{error:'Ruta no encontrada'},404);
 }catch(e){console.error(e.message);return json(res,{error:'No se pudo procesar la solicitud. Revisa los datos.'},400);}});
if(require.main===module)server.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('AquaBI listo en http://localhost:'+(process.env.PORT||3000)+' | '+bounds.registros+' registros'));
module.exports={server,db,stats};
