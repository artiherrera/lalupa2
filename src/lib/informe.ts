import { type ParamsBusqueda, condicionesDe } from "./contratos";
import { criterios } from "./criterios";
import { ORDENES } from "./fields";

export interface FiltroDesc {
  label: string;
  value: string;
}

/**
 * Describe en texto legible los parámetros de la consulta (para el informe): una
 * fila por condición de texto ("Institución: hacienda", "Título: limpieza") y por
 * filtro, en el mismo orden que las etiquetas del buscador.
 */
export function describirConsulta(p: ParamsBusqueda): FiltroDesc[] {
  const out: FiltroDesc[] = condicionesDe(p).length
    ? []
    : [{ label: "Término", value: "(todos los contratos)" }];
  for (const c of criterios(p)) out.push({ label: c.label, value: c.value });
  out.push({ label: "Ordenado por", value: ORDENES.find((o) => o.value === p.orden)?.label ?? p.orden });
  return out;
}

/** Fecha/hora de consulta formateada en zona horaria de México. */
export function selloConsulta(d: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(d);
}

/** Nombre de archivo del PDF, con la fecha (YYYY-MM-DD) en zona de México. */
export function nombreArchivoInforme(d: Date): string {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Mexico_City",
  }).format(d); // en-CA => YYYY-MM-DD
  return `lalupa-informe-${ymd}.pdf`;
}
