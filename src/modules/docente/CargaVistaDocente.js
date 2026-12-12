import { revisionCachePrivada } from "../../services/cachePrivada.js";

const requests = new WeakMap();

export function mensajeErrorCarga(error) {
  if (error?.code === "permission-denied") return "No se pudo cargar. Revisa los permisos de tu cuenta.";
  if (error?.code === "unavailable" || error?.code === "deadline-exceeded") return "No se pudo conectar con el servidor. Intenta nuevamente.";
  return "No se pudo completar la carga. Intenta nuevamente.";
}

export function mostrarErrorCargaDocente(container, error, retry) {
  if (!container) return;
  container.innerHTML = `<section class="rounded-lg border border-red-200 bg-white p-5" role="alert"><h2 class="text-base font-semibold text-slate-900">No se pudo cargar esta pantalla</h2><p class="mt-2 text-sm text-slate-600">${mensajeErrorCarga(error)}</p><button type="button" data-retry-teacher-page class="mt-3 rounded-lg bg-school-green px-4 py-2 text-sm font-semibold text-white">Reintentar</button></section>`;
  container.querySelector("[data-retry-teacher-page]")?.addEventListener("click", retry);
}

export async function conLimiteCargaDocente(task, timeoutMs = 20000) {
  let timer;
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error("Carga agotada"), { code: "deadline-exceeded" })), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}

export async function cargarVistaDocente({ container, isCurrent, readCache, refresh, draw, force = false, complete = Boolean, timeoutMs = 20000 }) {
  const request = {}, revision = revisionCachePrivada();
  requests.set(container, request);
  const current = () => requests.get(container) === request && revision === revisionCachePrivada() && isCurrent();
  let cached = null;
  let timer;
  let acceptingProgress = true;
  try {
    cached = await readCache();
    if (!current()) return;
    if (!force && complete(cached)) {
      draw(cached);
      return;
    }
    draw(cached, { loading: true });
    const result = await Promise.race([
      refresh((partial) => {
        if (!acceptingProgress || !current()) return;
        cached = partial;
        draw(partial, { loading: true });
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error("Carga agotada"), { code: "deadline-exceeded" })), timeoutMs);
      })
    ]);
    if (current()) draw(result);
  } catch (error) {
    if (current()) draw(cached, { error: mensajeErrorCarga(error) });
  } finally {
    acceptingProgress = false;
    clearTimeout(timer);
  }
}
