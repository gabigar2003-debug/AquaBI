# AquaBI — Inteligencia hídrica

Aplicación web de demostración para monitorear operaciones industriales. No contiene mapas de calor: se obtienen externamente en Microsoft Clarity. No representa una plataforma oficial de Coca-Cola FEMSA y no está conectada a sensores reales.

## 1. Ejecutar en Windows con Visual Studio Code

1. Instala Node.js 22.13 o posterior (recomendado 22.16 o una versión LTS compatible) desde https://nodejs.org/.
2. Descomprime el ZIP y abre la carpeta `AquaBI-VSCode` en VS Code (Archivo > Abrir carpeta).
3. Abre Terminal > Nueva terminal. Escribe:

```powershell
node -v
npm start
```

4. Abre http://localhost:3000 en Chrome o Edge. No uses Live Server ni abras index.html directamente: el servidor Node proporciona la API y la base de datos.
5. Para detenerlo, Ctrl+C. Si el puerto está ocupado, usa `$env:PORT="3001"; npm start` y abre http://localhost:3001.

No es necesario instalar paquetes npm: el proyecto usa módulos integrados en Node, incluido SQLite. El aviso ExperimentalWarning de SQLite en Node 22 es normal.

## 2. Base de datos

`database/aquabi.sqlite` se genera automáticamente la primera vez. Se crean 16,440 mediciones simuladas del 11/12/2023 al 10/12/2026 (cinco áreas, tres turnos por día). El historial de incidencias detalladas cubre los últimos 90 días; las métricas de incidencias sí abarcan el conjunto de tres años. Los datos son ficticios y reproducibles. El SQL está en `database/schema.sql`.

Tablas: `mediciones`, `incidencias`, `cambios`, `preferencias`. Cada visitante tiene una cookie técnica aleatoria para separar sus cambios y preferencias. No hay autenticación real, ni registro de datos personales. Las alertas de fugas requieren inspección; no son confirmaciones automáticas. La disponibilidad se calcula sobre lecturas, no sobre dispositivos únicos; los estados de dispositivos muestran su última lectura en el periodo. La calidad se recalcula con los parámetros ilustrativos de cada visitante. Las incidencias se filtran por fecha y área; los filtros de línea y turno solo afectan mediciones.

Puedes consultar SQLite con la extensión SQLite Viewer de VS Code o DB Browser for SQLite. Por ejemplo:

```sql
SELECT area, ROUND(SUM(consumo_m3),2) AS consumo_m3
FROM mediciones GROUP BY area ORDER BY consumo_m3 DESC;
```

Pruebas automatizadas: `npm test`. Para reiniciar la demo local, detén el servidor y elimina `database/aquabi.sqlite` y sus archivos auxiliares `-wal` y `-shm` si existen. Se regenerarán al iniciar.

## 3. Publicar en Internet

### GitHub
1. Crea una cuenta en https://github.com/ y un repositorio llamado `aquabi`.
2. Sube el contenido de la carpeta (no el ZIP ni la carpeta contenedora): `server.js`, `test.js`, `package.json`, `.node-version`, `.gitignore`, `public`, `database/schema.sql`, `README.md`. No subas los archivos `.sqlite` locales.
3. Comprueba que `package.json` está en la raíz del repositorio.

### Render
1. Entra a https://dashboard.render.com/ y crea un **Web Service** (no Static Site).
2. Conecta el repositorio GitHub `aquabi`.
3. Runtime: Node. Build Command: `npm install`. Start Command: `npm start`.
4. Selecciona el plan que corresponda. No es necesario configurar PORT manualmente: Render lo proporciona.
5. Deploy; abre la URL `onrender.com` que te asignen. `/api/health` debe mostrar `ok:true`.
6. El plan gratuito usa disco temporal: la base se reconstruye si el servicio reinicia, se suspende o se vuelve a desplegar, y se pierden los cambios de visitantes. Sirve para una exposición breve con datos simulados, pero no para guardar datos permanentemente. Para persistencia real, contrata un servicio compatible con disco persistente, monta el disco en `/var/data` y define `DB_PATH=/var/data/aquabi.sqlite` como variable de entorno. Consulta el precio vigente antes de contratar. Para una instalación empresarial se necesitarían además autenticación, autorización, copias de seguridad y una arquitectura de ingestión de datos real.

Guías oficiales: https://render.com/docs/web-services ; https://render.com/docs/free ; https://render.com/docs/disks

## 4. Microsoft Clarity

1. En https://clarity.microsoft.com/ crea un proyecto AquaBI y registra la URL publicada de Render.
2. En Settings/Configuración > Setup/Instalación, localiza el código de instalación manual. Copia el ID que aparece al final del código (no la etiqueta script completa).
3. En Render > tu Web Service > Environment, añade `CLARITY_ID` con ese valor y guarda/redeploy.
4. Abre la URL pública. Aparecerá un aviso de privacidad; acepta la analítica en una sesión de prueba. Si rechazas, no se carga el código de Clarity. El aviso se puede volver a abrir desde el pie de página.
5. En Clarity comprueba que se detecta la instalación. Realiza pruebas de navegación voluntarias con compañeros informados: menús, filtros, tablas, gráficas, detalles y reportes. Consulta Recordings y Heatmaps (clics y desplazamientos) cuando existan datos suficientes.
6. Guarda capturas de los resultados reales para tu punto 10. Clarity analiza el uso de la página, no el consumo de agua. Revisa las opciones de enmascaramiento y consentimiento de Clarity; no introduzcas información personal o confidencial.

Documentación: https://learn.microsoft.com/clarity/setup-and-installation/clarity-setup

Para probar la configuración local en PowerShell: `$env:CLARITY_ID="TU_ID"; npm start`. Usa preferentemente el dominio público para recopilar evidencia.

## 5. Estructura

```
AquaBI-VSCode/
  package.json
  server.js             # HTTP, API, generación de datos y acceso SQLite
  test.js               # pruebas API
  database/schema.sql   # esquema SQL
  public/index.html     # interfaz
  public/style.css      # estilos adaptables
  public/app.js         # filtros, gráficas, navegación, acciones, Clarity
```

Esta versión se desarrolló a partir del alcance de AquaBI previamente descrito; el enlace Figma Make no pudo inspeccionarse, por lo que no es una copia visual exacta. No tiene cuentas reales, conexión Power BI, sensores en directo ni publicación ya realizada.
