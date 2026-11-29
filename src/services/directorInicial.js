import { getDocs, query, where } from "firebase/firestore";
import { auth, firestore } from "../firebase/client.js";
import { coleccionGestion, gestionActual } from "./rutasFirestore.js";
import { listDirectorStudents } from "./directorData.js";

export const categoriasDirectorInicial = ["ser", "saber", "hacer", "bitacora", "informe"];
export function categoriaRegistroDirector(record) {
  if (record.tipo === "informe") return record.aprobado === true ? "informe" : "";
  if (["bitacora", "diario", "semanal"].includes(record.tipo)) return "bitacora";
  return ["ser", "saber", "hacer"].includes(record.dimension) ? record.dimension : "";
}

export function organizarSeguimientoDirector({ students = [], records = [], courseId, termId }) {
  const roster = students.filter((student) => student.cursoId === courseId && student.activo !== false)
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
  const byStudent = new Map(roster.map((student) => [student.id, Object.fromEntries(categoriasDirectorInicial.map((key) => [key, []]))]));
  for (const record of records) {
    if (record.cursoId !== courseId || record.trimestreId !== termId) continue;
    const category = categoriaRegistroDirector(record), groups = byStudent.get(record.alumnoId);
    if (category && groups) groups[category].push(record);
  }
  const time = (record) => record.updatedAt?.toMillis?.() || Number(record.updatedAt?.seconds || record.createdAt?.seconds || 0) * 1000;
  return roster.map((student) => {
    const groups = byStudent.get(student.id);
    Object.values(groups).forEach((items) => items.sort((a, b) => time(b) - time(a) || String(a.id).localeCompare(String(b.id))));
    return { student, groups, total: Object.values(groups).reduce((sum, items) => sum + items.length, 0) };
  });
}

export async function cargarSeguimientoDirectorInicial(courseId, termId, { db = firestore, authClient = auth, read = getDocs, students = listDirectorStudents } = {}) {
  if (!["inicial", "preinicial"].includes(courseId) || !["t1", "t2", "t3"].includes(termId)) throw new Error("Selecciona curso y trimestre validos.");
  const uid = authClient.currentUser?.uid, year = gestionActual();
  if (!uid) throw new Error("Inicia sesion para consultar los registros.");
  const [roster, snapshot] = await Promise.all([
    students(courseId),
    read(query(coleccionGestion(db, "registros_inicial", year), where("cursoId", "==", courseId), where("trimestreId", "==", termId)))
  ]);
  if (uid !== authClient.currentUser?.uid || year !== gestionActual()) throw new Error("La sesion o la gestion cambio. Vuelve a abrir el modulo.");
  return organizarSeguimientoDirector({ students: roster, records: snapshot.docs.map((item) => ({ ...item.data(), id: item.id })), courseId, termId });
}
