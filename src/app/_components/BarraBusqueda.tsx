"use client";

import { useState } from "react";
import { AMBITOS, type Ambito } from "@/lib/fields";
import type { Condicion } from "@/lib/contratos";

/**
 * Selector de campo + caja de texto + botón. La barra edita la condición del campo
 * elegido; las condiciones de los otros campos viajan en campos ocultos (uno por
 * campo: ?institucion=hacienda&titulo=limpieza), así que buscar en otro campo
 * acota en vez de borrar lo anterior.
 *
 * Al cambiar de campo:
 * - si el texto es el mismo que ya tenía el campo anterior, se carga lo que tenga el
 *   campo nuevo (vacío si nada), para agregarle una condición;
 * - si la persona ya escribió algo nuevo, el texto se queda: está eligiendo dónde
 *   buscar lo que acaba de escribir.
 *
 * Va con `key` desde SearchForm: <Form> navega del lado del cliente y conserva el
 * estado, así que sin key la barra no se enteraría de la búsqueda nueva.
 */
export function BarraBusqueda({
  ambito,
  q,
  otras,
}: {
  ambito: Ambito;
  q: string;
  otras: Condicion[];
}) {
  const guardadas = new Map<Ambito, string>(otras.map((c) => [c.ambito, c.q]));
  guardadas.set(ambito, q);

  const [campo, setCampo] = useState<Ambito>(ambito);
  const [texto, setTexto] = useState(q);

  const cambiarCampo = (nuevo: Ambito) => {
    if (texto.trim() === (guardadas.get(campo) ?? "").trim()) setTexto(guardadas.get(nuevo) ?? "");
    setCampo(nuevo);
  };

  // Lo que se conserva de los demás campos. El campo elegido no va aquí: lo lleva q.
  const ocultas = [...guardadas].filter(([a, v]) => a !== campo && v.trim());
  const hint = AMBITOS.find((a) => a.value === campo)?.hint;

  return (
    <>
      {ocultas.map(([a, v]) => (
        <input key={a} type="hidden" name={a} value={v} />
      ))}

      <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
        <div className="relative md:w-48">
          <select
            name="ambito"
            value={campo}
            onChange={(e) => cambiarCampo(e.target.value as Ambito)}
            aria-label="Buscar en"
            className="h-12 w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-4 pr-9 text-sm font-medium text-slate-700 outline-none transition-colors focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {AMBITOS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
          <svg
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden
          >
            <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </svg>
        </div>

        <div className="relative flex-1">
          <svg
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" strokeLinecap="round" />
          </svg>
          <input
            name="q"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            autoFocus
            placeholder={
              ocultas.length
                ? "Buscar dentro de estos resultados…"
                : 'Buscar…  usa  OR · -excluir · "frase exacta"'
            }
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-4 text-base outline-none transition-colors focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <button
          type="submit"
          className="h-12 shrink-0 rounded-xl bg-indigo-600 px-7 font-semibold text-white shadow-sm shadow-indigo-600/30 transition-colors hover:bg-indigo-500"
        >
          Buscar
        </button>
      </div>

      <p className="px-2 pt-2 text-xs text-slate-400">
        Indiferente a acentos · buscando en <span className="font-medium text-slate-500">{hint}</span>
        {ocultas.length > 0 && <> · se suma a las condiciones de abajo</>}
      </p>
    </>
  );
}
