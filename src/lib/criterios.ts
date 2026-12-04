// Criterios activos de una búsqueda (condiciones de texto y filtros), cada uno con
// los parámetros que quedan al quitarlo. Los usan las etiquetas del buscador
// (SearchForm) y la sección "Parámetros de la consulta" del PDF (informe.ts).
import { type Ambito, etiquetaAmbito, etiquetaMes, ORDENES_GOBIERNO, PROCEDIMIENTOS } from "./fields";
import { type ParamsBusqueda, condicionesDe } from "./contratos";
import { fmtMXN } from "./format";

export interface Criterio {
  label: string;
  value: string;
  // Parámetros de la búsqueda sin este criterio (para el ✕ de la etiqueta).
  quitar: ParamsBusqueda;
}

/**
 * Pone `q` como condición del campo `ambito` y conserva las demás. Si ese campo ya
 * tenía condición, la reemplaza. Es lo que hace el clic en un proveedor o en una
 * institución de los paneles: acota en vez de empezar de cero.
 */
export function conCondicion(p: ParamsBusqueda, ambito: Ambito, q: string): ParamsBusqueda {
  return { ...p, ambito, q, otras: condicionesDe(p).filter((c) => c.ambito !== ambito), pagina: 0 };
}

/** Quita la condición del campo `ambito`; la última que quede pasa a la barra. */
export function sinCondicion(p: ParamsBusqueda, ambito: Ambito): ParamsBusqueda {
  const resto = condicionesDe(p).filter((c) => c.ambito !== ambito);
  const barra = resto.pop();
  return { ...p, ambito: barra?.ambito ?? p.ambito, q: barra?.q ?? "", otras: resto, pagina: 0 };
}

const rango = (a: number | null, b: number | null, fmt: (n: number) => string, sinA: string, sinB: string) =>
  `${a != null ? fmt(a) : sinA} – ${b != null ? fmt(b) : sinB}`;

/** Criterios activos, en el orden en que se muestran: texto primero, luego filtros. */
export function criterios(p: ParamsBusqueda): Criterio[] {
  const sin = (cambios: Partial<ParamsBusqueda>): ParamsBusqueda => ({ ...p, ...cambios, pagina: 0 });
  const out: Criterio[] = condicionesDe(p).map((c) => ({
    label: etiquetaAmbito(c.ambito),
    value: c.q,
    quitar: sinCondicion(p, c.ambito),
  }));

  if (p.anios.length) {
    out.push({
      label: p.anios.length > 1 ? "Años" : "Año",
      value: p.anios.slice().sort().join(", "),
      quitar: sin({ anios: [] }),
    });
  }
  if (p.tiposContratacion.length) {
    out.push({ label: "Tipo de contratación", value: p.tiposContratacion.join(", "), quitar: sin({ tiposContratacion: [] }) });
  }
  if (p.procedimientos.length) {
    out.push({
      label: "Procedimiento",
      value: p.procedimientos.map((v) => PROCEDIMIENTOS.find((x) => x.value === v)?.label ?? v).join(", "),
      quitar: sin({ procedimientos: [] }),
    });
  }
  if (p.estatus.length) out.push({ label: "Estatus", value: p.estatus.join(", "), quitar: sin({ estatus: [] }) });
  if (p.ordenesGobierno.length) {
    out.push({
      label: "Orden de gobierno",
      value: p.ordenesGobierno.map((v) => ORDENES_GOBIERNO.find((o) => o.value === v)?.label ?? v).join(", "),
      quitar: sin({ ordenesGobierno: [] }),
    });
  }
  if (p.caracteres.length) out.push({ label: "Carácter", value: p.caracteres.join(", "), quitar: sin({ caracteres: [] }) });
  if (p.importeMin != null || p.importeMax != null) {
    out.push({
      label: "Importe",
      value: rango(p.importeMin, p.importeMax, fmtMXN, "0", "sin límite"),
      quitar: sin({ importeMin: null, importeMax: null }),
    });
  }
  if (p.fundacionMin != null || p.fundacionMax != null) {
    out.push({
      label: "Año de fundación de la empresa",
      value: rango(p.fundacionMin, p.fundacionMax, String, "—", "—"),
      quitar: sin({ fundacionMin: null, fundacionMax: null }),
    });
  }
  if (p.mesAlta) out.push({ label: "Mes de alta en la plataforma", value: etiquetaMes(p.mesAlta), quitar: sin({ mesAlta: null }) });
  return out;
}
