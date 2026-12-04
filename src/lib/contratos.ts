import { query } from "./db";
import { type Ambito, type FamiliaProcedimiento, type Orden, PROCEDIMIENTOS } from "./fields";

export const POR_PAGINA = 50;
const TOP_GRUPOS = 100; // máx. proveedores/instituciones que devolvemos por búsqueda

export interface Filtros {
  anios: string[];
  tiposContratacion: string[];
  procedimientos: string[]; // valores de PROCEDIMIENTOS.value
  estatus: string[];
  ordenesGobierno: string[];
  caracteres: string[];
  importeMin: number | null;
  importeMax: number | null;
  fundacionMin: number | null;
  fundacionMax: number | null;
}

/** Una condición de texto: buscar `q` en el campo `ambito`. */
export interface Condicion {
  ambito: Ambito;
  q: string;
}

export interface ParamsBusqueda extends Filtros {
  // Condición que está en la barra de búsqueda (la última que se editó).
  q: string;
  ambito: Ambito;
  // Condiciones anteriores sobre otros campos; se suman a la de la barra (Y).
  // Una por campo: dentro de un campo ya se combinan palabras con OR, -, "…".
  otras: Condicion[];
  orden: Orden;
  pagina: number; // base 0
  mesAlta: string | null; // "YYYY-MM": mes en que se agregó a la plataforma
}

export interface Grupo {
  clave: string | null;
  rfc?: string | null;
  n: number;
  total: number;
}

export interface PorAnio {
  anio: string | null;
  n: number;
  total: number;
}

export interface PorProcedimiento {
  familia: FamiliaProcedimiento;
  n: number;
  total: number;
}

export interface Contrato {
  codigo_contrato: string | null;
  num_contrato: string | null; // número que le da la dependencia (p. ej. FTM/PTM/LP/005/2024)
  titulo_contrato: string | null;
  descripcion_contrato: string | null;
  proveedor_contratista: string | null;
  institucion: string | null;
  siglas_institucion: string | null;
  importe: number | null;
  moneda_norm: string | null;
  anio_fuente: string | null;
  fecha_publicacion: string | null;
  estatus_contrato: string | null;
  tipo_contratacion: string | null;
  tipo_procedimiento: string | null;
  direccion_anuncio: string | null;
  anio_fundacion_empresa: number | null;
  rfc: string | null;
  created_at: string | null; // fecha en que se agregó a la plataforma
}

export interface Resultado {
  n: number;
  total: number;
  promedio: number;
  nProveedores: number;
  nInstituciones: number;
  porAnio: PorAnio[];
  porProcedimiento: PorProcedimiento[];
  proveedores: Grupo[];
  instituciones: Grupo[];
  resultados: Contrato[];
  pagina: number;
  porPagina: number;
  topGrupos: number;
}

const ORDEN_SQL: Record<Orden, string> = {
  importe_desc: "importe DESC NULLS LAST",
  importe_asc: "importe ASC NULLS LAST",
  fecha_desc: "fecha_publicacion DESC NULLS LAST",
  fecha_asc: "fecha_publicacion ASC NULLS LAST",
  agregado_desc: "created_at DESC NULLS LAST",
  agregado_asc: "created_at ASC NULLS LAST",
};

// Expresión CASE que asigna cada contrato a su familia de procedimiento, con los
// mismos patrones que el filtro "Procedimiento". Las familias no se traslapan
// (todas son prefijos distintos salvo "%ENTES P%", que solo aparece como
// "ENTRE ENTES PÚBLICOS"), así que cada contrato cae en una sola.
// Los patrones son constantes del código, no entrada del usuario.
const FAMILIA_PROCEDIMIENTO_SQL = `CASE
        WHEN nullif(btrim(tipo_procedimiento), '') IS NULL THEN 'sin_dato'
${PROCEDIMIENTOS.map((x) => `        WHEN tipo_procedimiento LIKE '${x.patron.replace(/'/g, "''")}' THEN '${x.value}'`).join("\n")}
        ELSE 'otros'
      END`;

// Subconsulta (sobre el CTE m) con el desglose por familia: de mayor a menor número
// de contratos, con "Otros" y "Sin dato" siempre al final.
const POR_PROCEDIMIENTO_SQL = `(SELECT json_agg(x) FROM (
         SELECT familia, count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM (SELECT ${FAMILIA_PROCEDIMIENTO_SQL} AS familia, importe FROM m) f
          GROUP BY familia ORDER BY familia IN ('otros', 'sin_dato'), familia = 'sin_dato', count(*) DESC
       ) x)`;

// Búsqueda por número de contrato o de procedimiento. Las dependencias escriben el
// mismo número con guiones, diagonales o espacios ("FTM-SEN/PTM/LP/010/2023" vs
// "FTM/SEN/PTM/LP/010/2023"), así que se compara sin nada que no sea letra o dígito.
// La expresión es idéntica a la de los índices de db-migration/12_numero_contrato_index.sql;
// si cambia aquí, hay que cambiarla allá o la consulta deja de usar el índice.
const COLUMNAS_NUMERO = ["num_contrato", "numero_procedimiento", "referencia_expediente"] as const;
const numeroNormalizadoSql = (col: string) => `regexp_replace(upper(${col}), '[^A-Z0-9]', '', 'g')`;
/** Mismo resultado que numeroNormalizadoSql, del lado de la app. */
export const normalizarNumero = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
// Con menos caracteres el prefijo traería medio catálogo.
const MIN_NUMERO = 4;
// Tope de números por búsqueda: cada uno agrega tres condiciones al WHERE.
const MAX_NUMEROS = 20;
// Varios números en una sola búsqueda: "A or B", "A o B", "A, B", "A; B" o uno por línea.
// Los espacios sueltos no separan, porque hay quien escribe "FTM PTM AD 006 2024".
const SEPARADOR_NUMEROS = /\s+(?:or|o)\s+|[,;\n]+/i;

/**
 * Condición para el ámbito "numero". Cada número se compara normalizado y por su
 * principio ("FTM/PTM/LP" trae todas esas licitaciones) contra las tres columnas
 * indexadas; además, tal cual, contra el código numérico de CompraNet (igualdad
 * sobre idx_contrato_compuesto). Un parámetro por número: así el planificador ve
 * cada prefijo como constante y usa los índices (con LIKE ANY(arreglo) no los usa).
 */
function condicionNumero(termino: string, params: unknown[]): string {
  const crudos = termino
    .split(SEPARADOR_NUMEROS)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_NUMEROS);
  const conds: string[] = [];
  for (const num of new Set(crudos.map(normalizarNumero))) {
    if (num.length < MIN_NUMERO) continue; // demasiado corto: solo vale como código exacto
    params.push(`${num}%`);
    const i = params.length;
    conds.push(...COLUMNAS_NUMERO.map((c) => `${numeroNormalizadoSql(c)} LIKE $${i}`));
  }
  params.push(crudos);
  conds.push(`codigo_contrato = ANY($${params.length}::text[])`);
  return `(${conds.join("\n        OR ")})`;
}

// Condición full-text según el ámbito. `idx` es el número de parámetro ($n) del
// término. Cada ámbito usa el índice GIN por-campo correspondiente; 'todo' usa
// la columna generada search_vector. Siempre sin acentos (immutable_unaccent) y
// con operadores booleanos (websearch_to_tsquery: AND por defecto, OR, -, "…").
function ftsCondicion(ambito: Ambito, idx: number): string {
  const tsq = `websearch_to_tsquery('simple', public.immutable_unaccent($${idx}))`;
  const campo = (col: string) =>
    `to_tsvector('simple', public.immutable_unaccent(coalesce(${col},''))) @@ ${tsq}`;
  switch (ambito) {
    case "proveedor":
      return campo("proveedor_contratista");
    case "titulo":
      return campo("titulo_contrato");
    case "descripcion":
      return campo("descripcion_contrato");
    case "institucion":
      // Una sola opción "Institución" que busca tanto el nombre completo como las
      // siglas (p. ej. "SEDENA" o "Secretaría de la Defensa" traen lo mismo).
      return `(${campo("institucion")} OR ${campo("siglas_institucion")})`;
    case "rfc":
      // RFC es un identificador exacto: igualdad sobre el índice btree idx_contratos_rfc.
      return `rfc = upper(btrim($${idx}))`;
    default:
      return `search_vector @@ ${tsq}`;
  }
}

/**
 * Todas las condiciones de texto activas, sin vacías: primero las anteriores y al
 * final la de la barra. Un campo aparece una sola vez (gana la barra).
 */
export function condicionesDe(p: ParamsBusqueda): Condicion[] {
  return [...p.otras.filter((c) => c.ambito !== p.ambito), { ambito: p.ambito, q: p.q }]
    .map((c) => ({ ambito: c.ambito, q: c.q.trim() }))
    .filter((c) => c.q);
}

// Construye el WHERE con condiciones parametrizadas (sin interpolar valores del
// usuario en el SQL). Devuelve el texto y el arreglo de parámetros en orden.
function construirWhere(p: ParamsBusqueda): { sql: string; params: unknown[] } {
  const conds: string[] = [];
  const params: unknown[] = [];

  // Cada condición de texto se suma con Y; cada campo usa su propio índice y
  // PostgreSQL los cruza.
  for (const c of condicionesDe(p)) {
    if (c.ambito === "numero") {
      conds.push(condicionNumero(c.q, params));
    } else {
      params.push(c.q);
      conds.push(ftsCondicion(c.ambito, params.length));
    }
  }

  const add = (sql: (i: number) => string, val: unknown) => {
    params.push(val);
    conds.push(sql(params.length));
  };

  if (p.anios.length) add((i) => `anio_fuente = ANY($${i})`, p.anios);
  if (p.tiposContratacion.length) add((i) => `tipo_contratacion = ANY($${i})`, p.tiposContratacion);
  if (p.estatus.length) add((i) => `estatus_contrato = ANY($${i})`, p.estatus);
  if (p.ordenesGobierno.length) add((i) => `orden_de_gobierno = ANY($${i})`, p.ordenesGobierno);
  if (p.caracteres.length) add((i) => `caracter_procedimiento = ANY($${i})`, p.caracteres);
  if (p.importeMin != null) add((i) => `importe >= $${i}`, p.importeMin);
  if (p.importeMax != null) add((i) => `importe <= $${i}`, p.importeMax);
  if (p.mesAlta) {
    // Rango [inicio de mes, inicio del mes siguiente): usa el índice de created_at
    // en vez de un to_char() por fila.
    const [y, m] = p.mesAlta.split("-").map(Number);
    const inicio = `${p.mesAlta}-01`;
    const finAnio = m === 12 ? y + 1 : y;
    const finMes = m === 12 ? 1 : m + 1;
    const fin = `${finAnio}-${String(finMes).padStart(2, "0")}-01`;
    params.push(inicio, fin);
    conds.push(`created_at >= $${params.length - 1} AND created_at < $${params.length}`);
  }
  if (p.fundacionMin != null) add((i) => `anio_fundacion_empresa >= $${i}`, p.fundacionMin);
  if (p.fundacionMax != null) add((i) => `anio_fundacion_empresa <= $${i}`, p.fundacionMax);
  if (p.procedimientos.length) {
    const patrones = p.procedimientos
      .map((v) => PROCEDIMIENTOS.find((x) => x.value === v)?.patron)
      .filter((x): x is NonNullable<typeof x> => x != null);
    if (patrones.length) add((i) => `tipo_procedimiento LIKE ANY($${i})`, patrones);
  }

  return { sql: conds.length ? conds.join("\n      AND ") : "true", params };
}

/** ¿Hay algo que buscar? (término o al menos un filtro) */
export function hayBusqueda(p: ParamsBusqueda): boolean {
  return Boolean(
    condicionesDe(p).length ||
      p.anios.length ||
      p.tiposContratacion.length ||
      p.procedimientos.length ||
      p.estatus.length ||
      p.ordenesGobierno.length ||
      p.caracteres.length ||
      p.importeMin != null ||
      p.importeMax != null ||
      p.fundacionMin != null ||
      p.fundacionMax != null ||
      p.mesAlta != null,
  );
}

export interface MesAlta {
  mes: string; // "YYYY-MM"
  n: number; // contratos agregados ese mes
}

// Memo de 10 min: agregar por mes sobre >1M filas cuesta, y la lista cambia poco
// (solo cuando se cargan contratos). Se comparte entre portada, /nuevos y filtros.
let mesesCache: { at: number; data: MesAlta[] } | null = null;

/** Meses (YYYY-MM) en que se han agregado contratos, del más reciente al más antiguo. */
export async function mesesDeAlta(): Promise<MesAlta[]> {
  const ahora = Date.now();
  if (mesesCache && ahora - mesesCache.at < 10 * 60_000) return mesesCache.data;
  const data = await query<MesAlta>(
    `SELECT to_char(created_at, 'YYYY-MM') AS mes, count(*)::int AS n
       FROM contratos.contratos
      WHERE created_at IS NOT NULL
      GROUP BY 1 ORDER BY 1 DESC`,
  );
  mesesCache = { at: ahora, data };
  return data;
}

interface FilaBundle {
  n: number;
  total: number;
  promedio: number;
  n_proveedores: number;
  n_instituciones: number;
  por_anio: PorAnio[] | null;
  por_procedimiento: PorProcedimiento[] | null;
  proveedores: Grupo[] | null;
  instituciones: Grupo[] | null;
  resultados: Contrato[] | null;
}

/**
 * Una sola consulta: materializa el conjunto que coincide y, en esa misma
 * pasada, calcula KPIs + desglose por año + todos los proveedores e
 * instituciones (top por importe) + la página de resultados.
 */
export async function buscar(p: ParamsBusqueda): Promise<Resultado> {
  const { sql: where, params } = construirWhere(p);
  const orden = ORDEN_SQL[p.orden] ?? ORDEN_SQL.importe_desc;
  const offset = Math.max(0, p.pagina) * POR_PAGINA;

  const sql = `
    WITH m AS MATERIALIZED (
      SELECT codigo_contrato, num_contrato, titulo_contrato, descripcion_contrato, proveedor_contratista,
             institucion, siglas_institucion, importe, moneda_norm, anio_fuente,
             fecha_publicacion, estatus_contrato, tipo_contratacion, tipo_procedimiento,
             direccion_anuncio, rfc, anio_fundacion_empresa, created_at
        FROM contratos.contratos
       WHERE ${where}
    )
    SELECT
      (SELECT count(*)::int FROM m) AS n,
      (SELECT coalesce(sum(importe), 0)::float8 FROM m) AS total,
      (SELECT coalesce(avg(importe), 0)::float8 FROM m) AS promedio,
      (SELECT count(DISTINCT proveedor_contratista)::int FROM m) AS n_proveedores,
      (SELECT count(DISTINCT coalesce(siglas_institucion, institucion))::int FROM m) AS n_instituciones,
      (SELECT json_agg(x) FROM (
         SELECT anio_fuente AS anio, count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM m GROUP BY anio_fuente ORDER BY anio_fuente
       ) x) AS por_anio,
      ${POR_PROCEDIMIENTO_SQL} AS por_procedimiento,
      (SELECT json_agg(x) FROM (
         SELECT proveedor_contratista AS clave,
                min(rfc) FILTER (WHERE rfc IS NOT NULL AND btrim(rfc) <> '') AS rfc,
                count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM m WHERE proveedor_contratista IS NOT NULL
          GROUP BY proveedor_contratista ORDER BY coalesce(sum(importe), 0) DESC, count(*) DESC
          LIMIT ${TOP_GRUPOS}
       ) x) AS proveedores,
      (SELECT json_agg(x) FROM (
         SELECT coalesce(siglas_institucion, institucion) AS clave, count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM m WHERE coalesce(siglas_institucion, institucion) IS NOT NULL
          GROUP BY coalesce(siglas_institucion, institucion) ORDER BY coalesce(sum(importe), 0) DESC, count(*) DESC
          LIMIT ${TOP_GRUPOS}
       ) x) AS instituciones,
      (SELECT json_agg(x) FROM (
         SELECT codigo_contrato, num_contrato, titulo_contrato, descripcion_contrato, proveedor_contratista,
                institucion, siglas_institucion, importe, moneda_norm, anio_fuente,
                fecha_publicacion, estatus_contrato, tipo_contratacion, tipo_procedimiento,
                direccion_anuncio, anio_fundacion_empresa, rfc, created_at
           FROM m ORDER BY ${orden} LIMIT ${POR_PAGINA} OFFSET ${offset}
       ) x) AS resultados
  `;

  const rows = await query<FilaBundle>(sql, params);
  const r = rows[0];

  return {
    n: r.n,
    total: r.total,
    promedio: r.promedio,
    nProveedores: r.n_proveedores,
    nInstituciones: r.n_instituciones,
    porAnio: r.por_anio ?? [],
    porProcedimiento: r.por_procedimiento ?? [],
    proveedores: r.proveedores ?? [],
    instituciones: r.instituciones ?? [],
    resultados: r.resultados ?? [],
    pagina: p.pagina,
    porPagina: POR_PAGINA,
    topGrupos: TOP_GRUPOS,
  };
}

// --- Informe PDF -----------------------------------------------------------

export const INFORME_MAX_CONTRATOS = 5000; // tope de filas en el desglose del PDF
export const INFORME_MAX_GRUPOS = 100; // tope de proveedores/instituciones en el PDF

export interface DatosInforme {
  n: number;
  total: number;
  promedio: number;
  nProveedores: number;
  nInstituciones: number;
  porAnio: PorAnio[];
  porProcedimiento: PorProcedimiento[];
  proveedores: Grupo[];
  instituciones: Grupo[];
  contratos: Contrato[];
  maxContratos: number;
}

interface FilaInforme {
  n: number;
  total: number;
  promedio: number;
  n_proveedores: number;
  n_instituciones: number;
  por_anio: PorAnio[] | null;
  por_procedimiento: PorProcedimiento[] | null;
  proveedores: Grupo[] | null;
  instituciones: Grupo[] | null;
  contratos: Contrato[] | null;
}

/**
 * Datos para el informe PDF: mismos KPIs/agregados que buscar(), pero sin
 * paginar — devuelve hasta INFORME_MAX_CONTRATOS contratos (ordenados por monto)
 * y hasta INFORME_MAX_GRUPOS proveedores/instituciones.
 */
export async function datosInforme(p: ParamsBusqueda): Promise<DatosInforme> {
  const { sql: where, params } = construirWhere(p);

  const sql = `
    WITH m AS MATERIALIZED (
      SELECT codigo_contrato, num_contrato, titulo_contrato, descripcion_contrato, proveedor_contratista,
             institucion, siglas_institucion, importe, moneda_norm, anio_fuente,
             fecha_publicacion, estatus_contrato, tipo_contratacion, tipo_procedimiento,
             direccion_anuncio, rfc, anio_fundacion_empresa, created_at
        FROM contratos.contratos
       WHERE ${where}
    )
    SELECT
      (SELECT count(*)::int FROM m) AS n,
      (SELECT coalesce(sum(importe), 0)::float8 FROM m) AS total,
      (SELECT coalesce(avg(importe), 0)::float8 FROM m) AS promedio,
      (SELECT count(DISTINCT proveedor_contratista)::int FROM m) AS n_proveedores,
      (SELECT count(DISTINCT coalesce(siglas_institucion, institucion))::int FROM m) AS n_instituciones,
      (SELECT json_agg(x) FROM (
         SELECT anio_fuente AS anio, count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM m GROUP BY anio_fuente ORDER BY anio_fuente
       ) x) AS por_anio,
      ${POR_PROCEDIMIENTO_SQL} AS por_procedimiento,
      (SELECT json_agg(x) FROM (
         SELECT proveedor_contratista AS clave,
                min(rfc) FILTER (WHERE rfc IS NOT NULL AND btrim(rfc) <> '') AS rfc,
                count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM m WHERE proveedor_contratista IS NOT NULL
          GROUP BY proveedor_contratista ORDER BY coalesce(sum(importe), 0) DESC, count(*) DESC
          LIMIT ${INFORME_MAX_GRUPOS}
       ) x) AS proveedores,
      (SELECT json_agg(x) FROM (
         SELECT coalesce(siglas_institucion, institucion) AS clave, count(*)::int AS n, coalesce(sum(importe), 0)::float8 AS total
           FROM m WHERE coalesce(siglas_institucion, institucion) IS NOT NULL
          GROUP BY coalesce(siglas_institucion, institucion) ORDER BY coalesce(sum(importe), 0) DESC, count(*) DESC
          LIMIT ${INFORME_MAX_GRUPOS}
       ) x) AS instituciones,
      (SELECT json_agg(x) FROM (
         SELECT codigo_contrato, num_contrato, titulo_contrato, descripcion_contrato, proveedor_contratista,
                institucion, siglas_institucion, importe, moneda_norm, anio_fuente,
                fecha_publicacion, estatus_contrato, tipo_contratacion, tipo_procedimiento,
                direccion_anuncio, anio_fundacion_empresa, rfc, created_at
           FROM m ORDER BY importe DESC NULLS LAST LIMIT ${INFORME_MAX_CONTRATOS}
       ) x) AS contratos
  `;

  const rows = await query<FilaInforme>(sql, params);
  const r = rows[0];

  return {
    n: r.n,
    total: r.total,
    promedio: r.promedio,
    nProveedores: r.n_proveedores,
    nInstituciones: r.n_instituciones,
    porAnio: r.por_anio ?? [],
    porProcedimiento: r.por_procedimiento ?? [],
    proveedores: r.proveedores ?? [],
    instituciones: r.instituciones ?? [],
    contratos: r.contratos ?? [],
    maxContratos: INFORME_MAX_CONTRATOS,
  };
}
