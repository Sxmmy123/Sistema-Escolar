import { DirectorShell } from "./DirectorShell.js";
import { escapeDirectorHtml as e, refreshDirectorIcons } from "./DirectorUtils.js";
import { icon } from "../../ui/dom.js";
import { findSubject } from "../../data/catalog.js";
import { cargarSeguimientoDirectorInicial, categoriasDirectorInicial } from "../../services/directorInicial.js";

const names = { ser: "SER", saber: "SABER", hacer: "HACER", bitacora: "Bitacora", informe: "Informe aprobado" };
const levels = { logrado: "Logrado", en_proceso: "En proceso", requiere_apoyo: "Requiere apoyo", no_observado: "Sin evidencia" };
const tones = { logrado: "bg-green-50 text-green-800", en_proceso: "bg-amber-50 text-amber-800", requiere_apoyo: "bg-red-50 text-red-800", no_observado: "bg-slate-100 text-slate-600" };
let bindings = null;

export function contenidoDirectorInicial(rows, { selectedId = "", category = "ser", search = "" } = {}) {
  const text = search.trim().toLocaleLowerCase("es");
  const visible = rows.filter(({ student }) => String(student.nombre || "").toLocaleLowerCase("es").includes(text));
  const selected = rows.find(({ student }) => student.id === selectedId);
  const roster = `<div class="max-h-64 divide-y divide-slate-100 overflow-y-auto lg:max-h-[calc(100dvh-220px)]">${visible.map(({ student, groups, total }) => `<button type="button" data-director-initial-student="${e(student.id)}" aria-pressed="${selectedId === student.id}" class="flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left ${selectedId === student.id ? "bg-green-50 ring-2 ring-inset ring-school-green" : "hover:bg-slate-50"}"><span class="min-w-0 flex-1 break-words text-sm font-semibold text-slate-900">${e(student.nombre)}</span><span class="shrink-0 text-xs text-slate-500">${total}${groups.informe.length ? icon("file-check-2", "ml-1 inline h-4 w-4 text-school-green") : ""}</span></button>`).join("") || '<p class="p-4 text-sm text-slate-500">No hay estudiantes para esta busqueda.</p>'}</div>`;
  const detail = !selected ? '<p class="p-5 text-sm text-slate-500">Seleccionar estudiante</p>' : `<header class="border-b border-slate-200 px-4 py-3"><h2 class="break-words text-base font-semibold text-slate-950">${e(selected.student.nombre)}</h2></header><div class="flex flex-wrap gap-1 border-b border-slate-200 p-2" role="group" aria-label="Registros del estudiante">${categoriasDirectorInicial.map((key) => `<button type="button" data-director-initial-category="${key}" aria-pressed="${key === category}" class="rounded-md px-2.5 py-2 text-xs font-semibold ${key === category ? "bg-school-green text-white" : "text-slate-600 hover:bg-slate-100"}">${names[key]} <span>${selected.groups[key].length}</span></button>`).join("")}</div><div class="grid gap-3 p-3 sm:p-4">${selected.groups[category].map((record) => {
    const subject = findSubject(record.materiaId);
    return `<article class="min-w-0 rounded-lg border border-slate-200 p-3"><header class="flex flex-wrap items-center gap-2">${subject ? `<span class="tinted-surface rounded-md border px-2 py-1 text-xs font-medium" style="--surface-color:${subject.color}">${e(subject.nombre)}</span>` : ""}${levels[record.valoracion] ? `<span class="rounded-md px-2 py-1 text-xs font-semibold ${tones[record.valoracion]}">${levels[record.valoracion]}</span>` : ""}${category === "informe" ? '<span class="rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-800">Aprobado</span>' : ""}</header>${record.actividadTitulo ? `<h3 class="mt-2 break-words text-sm font-semibold text-slate-900">${e(record.actividadTitulo)}</h3>` : ""}${record.criterio ? `<p class="mt-2 break-words text-xs text-slate-500">${e(record.criterio)}</p>` : ""}${record.opinion ? `<p class="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">${e(record.opinion)}</p>` : ""}${record.descripcion ? `<p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">${e(record.descripcion)}</p>` : ""}</article>`;
  }).join("") || '<p class="py-5 text-center text-sm text-slate-500">Sin registros en esta seccion.</p>'}</div>`;
  return `<div class="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(220px,1fr)_minmax(0,2fr)]"><section class="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white" aria-label="Estudiantes">${roster}</section><section class="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white" aria-label="Seguimiento cualitativo">${detail}</section></div>`;
}

export function DirectorInicial() {
  return DirectorShell("/director/inicial", `<section class="mb-4 grid grid-cols-2 items-end gap-3 border-b border-slate-200 pb-4 md:grid-cols-[160px_170px_minmax(0,1fr)]">
    <label class="min-w-0 text-xs font-medium text-slate-600">Curso<select data-director-initial-course class="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"><option value="preinicial">Preinicial</option><option value="inicial">Inicial</option></select></label>
    <label class="min-w-0 text-xs font-medium text-slate-600">Trimestre<select data-director-initial-term class="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"><option value="t1">1er trimestre</option><option value="t2">2do trimestre</option><option value="t3">3er trimestre</option></select></label>
    <div class="col-span-2 flex min-w-0 items-end gap-3 md:col-span-1"><label class="min-w-0 flex-1 text-xs font-medium text-slate-600">Estudiante<input type="search" data-director-initial-search class="mt-1 block w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" placeholder="Buscar por nombre"></label><button type="button" data-director-initial-refresh class="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-slate-300 bg-white text-school-green" title="Actualizar registros" aria-label="Actualizar registros">${icon("refresh-cw", "h-4 w-4")}</button></div>
    </section><div data-director-initial-content>Cargando registros...</div>`, { title: "Inicial y Preinicial", subtitle: "Seguimiento e informes cualitativos" });
}

export function bindDirectorInicial(route, { load = cargarSeguimientoDirectorInicial } = {}) {
  bindings?.abort();
  if (route !== "/director/inicial") return;
  bindings = new AbortController();
  const { signal } = bindings, root = document.querySelector("[data-director-initial-content]");
  if (!root) return;
  const course = document.querySelector("[data-director-initial-course]"), term = document.querySelector("[data-director-initial-term]"), search = document.querySelector("[data-director-initial-search]");
  let request = 0, rows = [], selectedId = "", category = "ser";
  const draw = () => { root.innerHTML = contenidoDirectorInicial(rows, { selectedId, category, search: search.value }); refreshDirectorIcons(); };
  const refresh = async () => {
    const ticket = ++request;
    rows = []; selectedId = ""; category = "ser"; search.disabled = true;
    root.innerHTML = '<p class="p-4 text-sm text-slate-500" role="status">Cargando registros...</p>';
    try {
      const result = await load(course.value, term.value);
      if (signal.aborted || request !== ticket) return;
      rows = result; selectedId = ""; category = "ser"; draw();
    } catch {
      if (signal.aborted || request !== ticket) return;
      root.innerHTML = '<div class="rounded-lg border border-red-200 bg-white p-4" role="alert"><p class="text-sm text-red-700">No se pudieron consultar los registros. Revisa tu conexion y los permisos.</p><button type="button" data-director-initial-retry class="mt-3 rounded-md bg-school-green px-3 py-2 text-sm text-white">Reintentar</button></div>';
    } finally { if (!signal.aborted && request === ticket) search.disabled = false; }
  };
  course.addEventListener("change", refresh, { signal }); term.addEventListener("change", refresh, { signal });
  search.addEventListener("input", draw, { signal });
  document.querySelector("[data-director-initial-refresh]")?.addEventListener("click", refresh, { signal });
  root.addEventListener("click", (event) => {
    const button = event.target.closest("button"); if (!button) return;
    if (button.hasAttribute("data-director-initial-retry")) { refresh(); return; }
    if (button.dataset.directorInitialStudent && rows.some(({ student }) => student.id === button.dataset.directorInitialStudent)) selectedId = button.dataset.directorInitialStudent;
    if (categoriasDirectorInicial.includes(button.dataset.directorInitialCategory)) category = button.dataset.directorInitialCategory;
    draw();
  }, { signal });
  refresh();
}
