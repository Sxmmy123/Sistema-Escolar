import { alLimpiarCachePrivada } from "./cachePrivada.js";

export function crearCacheRecursosDocente({ scope, now = Date.now, maxAge = 60000, capacity = 64 } = {}) {
  const entries = new Map(), pending = new Map(), versions = new Map();
  let activeScope = "", generation = 0;
  const clear = () => { entries.clear(); pending.clear(); versions.clear(); activeScope = ""; generation++; };
  alLimpiarCachePrivada(clear);
  const currentScope = () => JSON.stringify(scope());
  const keyFor = (type, courseId, termId) => {
    const next = currentScope();
    if (next !== activeScope) { clear(); activeScope = next; }
    return JSON.stringify([next, type, courseId, termId]);
  };
  const peek = (type, courseId, termId = "") => {
    const entry = entries.get(keyFor(type, courseId, termId));
    return entry && now() >= entry.updatedAt && now() - entry.updatedAt < maxAge ? entry.data : null;
  };
  return {
    peek,
    async read(type, courseId, termId, load, { forceRemote = false } = {}) {
      const key = keyFor(type, courseId, termId), scopeAtStart = activeScope, generationAtStart = generation;
      const cached = forceRemote ? null : peek(type, courseId, termId);
      if (cached !== null) return cached;
      if (pending.has(key)) return pending.get(key);
      const version = versions.get(key) || 0;
      const request = Promise.resolve().then(load).then((data) => {
        if (currentScope() !== scopeAtStart || generation !== generationAtStart) throw new Error("La sesion o la gestion cambio.");
        // A write during a read must not resurrect the older response.
        if ((versions.get(key) || 0) !== version) {
          const updated = peek(type, courseId, termId);
          if (updated !== null) return updated;
          return this.read(type, courseId, termId, load, { forceRemote: true });
        }
        entries.set(key, { data, updatedAt: now() });
        if (entries.size > capacity) entries.delete(entries.keys().next().value);
        return data;
      }).finally(() => { if (pending.get(key) === request) pending.delete(key); });
      pending.set(key, request);
      return request;
    },
    update(type, courseId, termId, change) {
      for (const term of new Set([termId, ""])) {
        const key = keyFor(type, courseId, term);
        versions.set(key, (versions.get(key) || 0) + 1);
        pending.delete(key);
        const entry = entries.get(key);
        if (entry) entries.set(key, { ...entry, data: change(entry.data) });
      }
    },
    clear
  };
}
