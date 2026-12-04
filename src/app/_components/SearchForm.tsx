import Form from "next/form";
import Link from "next/link";
import {
  ANIOS,
  CARACTERES,
  ESTATUS,
  etiquetaMes,
  ORDENES_GOBIERNO,
  PROCEDIMIENTOS,
  TIPOS_CONTRATACION,
} from "@/lib/fields";
import type { MesAlta, ParamsBusqueda } from "@/lib/contratos";
import { criterios } from "@/lib/criterios";
import { hrefCon } from "@/lib/searchParams";
import { BarraBusqueda } from "./BarraBusqueda";

function Facet({
  titulo,
  name,
  opciones,
  seleccion,
  columnas = false,
}: {
  titulo: string;
  name: string;
  opciones: { value: string; label: string }[];
  seleccion: string[];
  columnas?: boolean; // opciones cortas (años) en rejilla de 3 en vez de lista
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {titulo}
      </legend>
      <div className={columnas ? "grid grid-cols-3 gap-x-1 gap-y-0.5" : "flex flex-col gap-1"}>
        {opciones.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60"
          >
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={seleccion.includes(o.value)}
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600 dark:border-slate-600"
            />
            <span className="truncate" title={o.label}>
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const titulizar = (vals: string[]) =>
  vals.map((v) => ({
    value: v,
    label: v.charAt(0).toUpperCase() + v.slice(1).toLowerCase(),
  }));

function Operador({ ej, desc }: { ej: string; desc: string }) {
  return (
    <div className="flex items-baseline gap-2.5">
      <code className="shrink-0 rounded-md bg-white px-2 py-1 font-mono text-xs text-indigo-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-indigo-300 dark:ring-slate-700">
        {ej}
      </code>
      <span className="text-sm text-slate-600 dark:text-slate-300">{desc}</span>
    </div>
  );
}

// Etiquetas "Campo: valor ✕" con todo lo que está acotando la búsqueda. En /nuevos
// el mes de alta siempre tiene valor (si se quita, vuelve el más reciente), así
// que ahí no se muestra.
function Etiquetas({ p, base }: { p: ParamsBusqueda; base: string }) {
  const lista = criterios(p).filter((c) => !(base === "/nuevos" && c.quitar.mesAlta == null && p.mesAlta != null));
  if (!lista.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-2 pt-3">
      <span className="mr-0.5 text-xs font-medium text-slate-400">Buscando:</span>
      {lista.map((c) => (
        <span
          key={c.label}
          className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border border-indigo-100 bg-indigo-50 py-0.5 pl-3 pr-1 text-sm text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-100"
        >
          <span className="shrink-0 text-indigo-500 dark:text-indigo-400">{c.label}:</span>
          <span className="truncate font-medium" title={c.value}>
            {c.value}
          </span>
          <Link
            href={hrefCon(c.quitar, {}, base)}
            aria-label={`Quitar ${c.label}: ${c.value}`}
            title="Quitar"
            className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-indigo-400 transition-colors hover:bg-indigo-100 hover:text-indigo-700 dark:hover:bg-indigo-900 dark:hover:text-indigo-200"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m6 6 8 8M14 6l-8 8" strokeLinecap="round" />
            </svg>
          </Link>
        </span>
      ))}
      {lista.length > 1 && (
        <Link
          href={base}
          className="ml-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          Limpiar todo
        </Link>
      )}
    </div>
  );
}

export function SearchForm({
  p,
  action = "/",
  meses = [],
}: {
  p: ParamsBusqueda;
  action?: string;
  meses?: MesAlta[];
}) {
  const nFiltros =
    p.anios.length +
    p.tiposContratacion.length +
    p.procedimientos.length +
    p.estatus.length +
    p.ordenesGobierno.length +
    p.caracteres.length +
    (p.importeMin != null ? 1 : 0) +
    (p.importeMax != null ? 1 : 0) +
    (p.fundacionMin != null ? 1 : 0) +
    (p.fundacionMax != null ? 1 : 0) +
    (p.mesAlta != null ? 1 : 0);

  return (
    <Form
      action={action}
      className="rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
    >
      {/* Barra principal: edita la condición del campo elegido y conserva las demás */}
      <BarraBusqueda key={hrefCon(p, {}, action)} ambito={p.ambito} q={p.q} otras={p.otras} />

      {/* Condiciones y filtros activos, cada uno con su ✕ */}
      <Etiquetas p={p} base={action} />

      {/* Cómo buscar (operadores booleanos) */}
      <details className="group/ops mt-1">
        <summary className="flex cursor-pointer select-none items-center gap-2 rounded-xl px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60">
          <svg className="h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
          </svg>
          Cómo buscar · operadores
          <svg className="ml-auto h-4 w-4 text-slate-400 transition-transform group-open/ops:rotate-180" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <path d="M5.5 7.5 10 12l4.5-4.5" strokeLinecap="round" />
          </svg>
        </summary>
        <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/20">
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Por defecto, varias palabras se buscan <span className="font-semibold">todas juntas</span>. Puedes combinar:
          </p>
          <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
            <Operador ej="vacunas jeringas" desc="contiene ambas palabras (Y)" />
            <Operador ej="vacunas OR jeringas" desc="cualquiera de las dos (O)" />
            <Operador ej="medicamentos -covid" desc="excluye lo que lleva el signo −" />
            <Operador ej={'"servicios de limpieza"'} desc="frase exacta, en ese orden" />
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Se combinan entre sí, p. ej.{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-indigo-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-indigo-300 dark:ring-slate-700">
              &quot;equipo médico&quot; OR insumos -reactivos
            </code>
          </p>
          <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="font-semibold">Para combinar campos</span>, busca uno y luego cambia el campo y busca
            el otro: se suman. P. ej. «hacienda» en Institución y después «limpieza» en Título. Cada condición
            queda como etiqueta y se quita con su ✕. Un clic en un proveedor o una institución de los resultados
            también se suma.
          </p>
        </div>
      </details>

      {/* Filtros avanzados (arranca cerrado; el badge indica cuántos están activos) */}
      <details className="group mt-1">
        <summary className="flex cursor-pointer select-none items-center gap-2 rounded-xl px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60">
          <svg className="h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M3 6h18M7 12h10M11 18h2" strokeLinecap="round" />
          </svg>
          Filtros
          {nFiltros > 0 && (
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {nFiltros}
            </span>
          )}
          <svg className="ml-auto h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <path d="M5.5 7.5 10 12l4.5-4.5" strokeLinecap="round" />
          </svg>
        </summary>

        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl border border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-3 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800/20">
          <Facet titulo="Año" name="anio" opciones={ANIOS.map((v) => ({ value: v, label: v }))} seleccion={p.anios} columnas />
          <Facet titulo="Tipo" name="tipo" opciones={titulizar(TIPOS_CONTRATACION)} seleccion={p.tiposContratacion} />
          <Facet
            titulo="Procedimiento"
            name="proc"
            opciones={PROCEDIMIENTOS.map((x) => ({ value: x.value, label: x.label }))}
            seleccion={p.procedimientos}
          />
          <Facet titulo="Estatus" name="estatus" opciones={titulizar(ESTATUS)} seleccion={p.estatus} />
          <Facet titulo="Orden de gobierno" name="orden_gob" opciones={ORDENES_GOBIERNO} seleccion={p.ordenesGobierno} />
          <Facet titulo="Carácter" name="caracter" opciones={titulizar(CARACTERES)} seleccion={p.caracteres} />
          <fieldset className="col-span-2 min-w-0 sm:col-span-1">
            <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Importe (MXN)
            </legend>
            <div className="flex items-center gap-2">
              <input
                type="number"
                name="min"
                min={0}
                defaultValue={p.importeMin ?? ""}
                placeholder="mín"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                name="max"
                min={0}
                defaultValue={p.importeMax ?? ""}
                placeholder="máx"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </fieldset>
          <fieldset className="col-span-2 min-w-0 sm:col-span-1">
            <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Año de fundación de la empresa
            </legend>
            <div className="flex items-center gap-2">
              <input
                type="number"
                name="fmin"
                min={1900}
                max={2100}
                defaultValue={p.fundacionMin ?? ""}
                placeholder="desde"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                name="fmax"
                min={1900}
                max={2100}
                defaultValue={p.fundacionMax ?? ""}
                placeholder="hasta"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </fieldset>
          {meses.length > 0 && (
            <fieldset className="col-span-2 min-w-0 sm:col-span-1">
              <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Mes de alta en la plataforma
              </legend>
              <div className="relative">
                <select
                  name="mes"
                  defaultValue={p.mesAlta ?? ""}
                  className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white px-2.5 pr-8 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Cualquiera</option>
                  {meses.map((m) => (
                    <option key={m.mes} value={m.mes}>
                      {etiquetaMes(m.mes)} ({m.n.toLocaleString("es-MX")})
                    </option>
                  ))}
                </select>
                <svg
                  className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden
                >
                  <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>
            </fieldset>
          )}
        </div>

        <div className="mt-3 flex items-center gap-3 px-2">
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Aplicar filtros
          </button>
          <Link href={action} className="text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            Limpiar todo
          </Link>
        </div>
      </details>
    </Form>
  );
}
