CREATE TABLE IF NOT EXISTS mediciones (
 id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, hora TEXT NOT NULL, area TEXT NOT NULL,
 linea TEXT NOT NULL, turno TEXT NOT NULL, consumo_m3 REAL NOT NULL CHECK(consumo_m3>=0),
 produccion_unidades INTEGER NOT NULL, ph REAL NOT NULL, temperatura_c REAL NOT NULL,
 turbidez_ntu REAL NOT NULL, estado_calidad TEXT NOT NULL, medidor TEXT NOT NULL,
 estado_medidor TEXT NOT NULL, posible_fuga INTEGER NOT NULL, mantenimiento INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mediciones_fecha ON mediciones(fecha,area,turno);
CREATE TABLE IF NOT EXISTS incidencias (
 id TEXT PRIMARY KEY, tipo TEXT NOT NULL, fecha TEXT NOT NULL, area TEXT NOT NULL,
 equipo TEXT NOT NULL, prioridad TEXT NOT NULL, estado TEXT NOT NULL, detalle TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cambios (
 visitante TEXT NOT NULL, incidencia TEXT NOT NULL, estado TEXT NOT NULL,
 PRIMARY KEY(visitante,incidencia), FOREIGN KEY(incidencia) REFERENCES incidencias(id)
);
CREATE TABLE IF NOT EXISTS preferencias (
 visitante TEXT PRIMARY KEY, meta REAL NOT NULL DEFAULT 5, ph_min REAL NOT NULL DEFAULT 6.5,
 ph_max REAL NOT NULL DEFAULT 8.5, turbidez_max REAL NOT NULL DEFAULT 5
);
