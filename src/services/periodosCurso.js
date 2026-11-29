import { collection, runTransaction, serverTimestamp, setDoc } from "firebase/firestore";
import { documentoGestion } from "./rutasFirestore.js";

export function periodosCurso(db, courseId, year) {
  return collection(documentoGestion(db, "cursos", courseId, year), "trimestres");
}

export function crearGuardadoConPeriodo({ transaction = runTransaction, save = setDoc, timestamp = serverTimestamp } = {}) {
  const known = new Map();
  return async function guardar({ db, uid, year, courseId, termId, kind, sourceRef, periodRef, payload, merge = false, onlyIfMissing = false }) {
    if (!["actividad", "asistencia"].includes(kind) || !["t1", "t2", "t3"].includes(termId)) throw new Error("Periodo del curso no valido.");
    const key = [uid, year, courseId, termId, kind].join("/");
    const dateKey = `${kind}Fecha`, idKey = `${kind}Id`;
    const knownDate = known.get(key);
    if (!onlyIfMissing && knownDate && knownDate <= payload.fecha) return save(sourceRef, payload, { merge });
    let firstDate;
    let result;
    try {
      firstDate = await transaction(db, async (tx) => {
        const existing = onlyIfMissing ? await tx.get(sourceRef) : null;
        if (existing?.exists()) {
          const data = existing.data();
          if (data.trimestreId !== termId) throw new Error("Esta fecha ya tiene asistencia en otro trimestre. Revisa el registro antes de finalizar.");
          result = { created: false, data };
          return knownDate;
        }
        const snapshot = await tx.get(periodRef);
        const previous = snapshot.exists() ? snapshot.data()[dateKey] : "";
        tx.set(sourceRef, payload, { merge });
        if (!previous || payload.fecha < previous) tx.set(periodRef, { [dateKey]: payload.fecha, [idKey]: sourceRef.id, updatedAt: timestamp() }, { merge: true });
        result = { created: true, data: payload };
        return previous && previous <= payload.fecha ? previous : payload.fecha;
      });
    } catch (error) {
      // Un despliegue de reglas pendiente no debe impedir registrar asistencia o actividades.
      if (onlyIfMissing || error.code !== "permission-denied") throw error;
      return save(sourceRef, payload, { merge });
    }
    if (known.size > 200) known.clear();
    if (firstDate) known.set(key, firstDate);
    return result;
  };
}

export const guardarConPeriodoCurso = crearGuardadoConPeriodo();
