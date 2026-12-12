import { alLimpiarCachePrivada, cacheVigente } from "./cachePrivada.js";

export function crearCacheSesionPrivada({ storage = () => sessionStorage } = {}) {
  const memory = new Map();
  const serialized = new Map();
  const remove = (key) => {
    memory.delete(key);
    serialized.delete(key);
    try { storage().removeItem(key); } catch { /* El almacenamiento puede estar bloqueado. */ }
  };
  alLimpiarCachePrivada(() => { memory.clear(); serialized.clear(); });
  return {
    remove,
    read(key, valid = () => true) {
      let entry = memory.get(key);
      try {
        const raw = storage().getItem(key);
        if (raw && raw !== serialized.get(key)) {
          const stored = JSON.parse(raw);
          if (!entry || (stored.updatedAt ?? stored.cachedAt) > (entry.updatedAt ?? entry.cachedAt)) entry = stored;
          serialized.set(key, raw);
        }
      } catch { /* La copia en memoria permite seguir usando los datos descargados. */ }
      if (!entry || !cacheVigente(entry.updatedAt ?? entry.cachedAt) || !valid(entry)) {
        remove(key);
        return null;
      }
      memory.set(key, entry);
      return entry;
    },
    write(key, entry) {
      memory.delete(key);
      memory.set(key, entry);
      if (memory.size > 32) {
        const oldest = memory.keys().next().value;
        memory.delete(oldest); serialized.delete(oldest);
      }
      try {
        const raw = JSON.stringify(entry);
        storage().setItem(key, raw);
        serialized.set(key, raw);
      } catch { /* Memoria con la misma caducidad y limpieza de sesion. */ }
    }
  };
}
