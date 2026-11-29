import assert from "node:assert/strict";
import test from "node:test";
import { attendancePercent, attendanceTotals } from "../src/services/directorData.js";
import { isAttendanceValue, isPunctualValue, normalizarEstadoAsistencia } from "../src/services/calculoAcademico.js";
import { attendanceLabel, attendanceShort, attendanceTone } from "../src/modules/docente/AcademicoDocente.js";
import { completarListaAsistencia } from "../src/services/finalizarAsistencia.js";
import { attendanceScore } from "../src/services/calculoAcademico.js";
import { crearGuardadoConPeriodo } from "../src/services/periodosCurso.js";

test("Licencia y Permiso tienen el mismo porcentaje, total e identificacion visual", () => {
  const estados = ["presente", "atraso", "permiso", "licencia", " LICENCIA ", "falta"];
  const records = estados.map((estado) => ({ estado }));
  assert.equal(attendancePercent(records), Math.round(5 / 6 * 100));
  assert.deepEqual(attendanceTotals(records), { presente: 1, atraso: 1, permiso: 3, falta: 1 });
  for (const state of estados.slice(2, 5)) {
    assert.equal(normalizarEstadoAsistencia(state), "permiso");
    assert.equal(isAttendanceValue(state), true);
    assert.equal(isPunctualValue(state), true);
    assert.equal(attendanceShort(state), "L");
    assert.equal(attendanceLabel(state), attendanceLabel("permiso"));
    assert.equal(attendanceTone(state), attendanceTone("permiso"));
  }
});

test("la estadistica del director coincide con los estados validos del alumno", () => {
  const records = ["presente", "licencia", "falta", "permiso", "atraso"].map((estado) => ({ estado }));
  const alumnoPercent = Math.round(records.filter((item) => isAttendanceValue(item.estado)).length / records.length * 100);
  assert.equal(attendancePercent(records), alumnoPercent);
  assert.equal(attendancePercent([]), 0);
  assert.equal(isAttendanceValue("falta"), false);
  assert.equal(isAttendanceValue(""), false);
  assert.equal(isPunctualValue("atraso"), false);
});

test("finalizar solo agrega faltas pendientes y estas pasan al calculo comun de asistencia", async () => {
  const records = { b: { alumnoId: "b", fecha: "2026-09-02", estado: "atraso", observacion: "Llego tarde" } };
  const results = await completarListaAsistencia({ students: [{ id: "a" }, { id: "b" }], read: async () => records, save: async (student) => (records[student.id] = { alumnoId: student.id, fecha: "2026-09-02", estado: "falta" }) });
  assert.equal(results.length, 1);
  assert.equal(records.b.observacion, "Llego tarde");
  const rows = [{ alumnoId: "a", fecha: "2026-09-01", estado: "presente" }, ...Object.values(records)];
  assert.equal(attendanceScore("a", rows), 50);
  assert.equal((await completarListaAsistencia({ students: [{ id: "a" }, { id: "b" }], read: async () => records, save: () => assert.fail("No debe repetir marcas") })).length, 0);
});

test("una lista parcial no crea faltas automaticamente y los errores detienen la finalizacion", async () => {
  let calls = 0;
  await assert.rejects(completarListaAsistencia({ students: [{ id: "a" }], read: async () => { throw new Error("sin conexion"); }, save: async () => { calls++; } }), /sin conexion/);
  await assert.rejects(completarListaAsistencia({ students: [{ id: "a" }], read: async () => ({}), save: async () => { calls++; }, isCurrent: () => false }), /sesion/);
  assert.equal(calls, 0);
});

test("finalizar conserva una marca concurrente y nunca usa un guardado ciego", async () => {
  const sourceRef = { id: "asistencia" }, periodRef = { id: "periodo" }, stored = new Map();
  stored.set(sourceRef, { estado: "presente", trimestreId: "t2", observacion: "Marca de otra pestana" });
  const writes = [];
  const save = crearGuardadoConPeriodo({ transaction: async (_, callback) => callback({ get: async (ref) => ({ exists: () => stored.has(ref), data: () => stored.get(ref) }), set: (...args) => writes.push(args) }), save: () => assert.fail("No debe usar setDoc sin transaccion"), timestamp: () => "ahora" });
  const request = { db: {}, uid: "u", year: "2026", courseId: "cuarto_a", termId: "t2", kind: "asistencia", sourceRef, periodRef, payload: { fecha: "2026-09-02", estado: "falta" }, onlyIfMissing: true };
  const result = await save(request);
  assert.equal(result.created, false);
  assert.equal(result.data.estado, "presente");
  assert.equal(writes.length, 0);
  stored.clear();
  const created = await save(request);
  assert.equal(created.created, true);
  assert.equal(writes.length, 2);
  stored.set(sourceRef, { trimestreId: "t1", estado: "presente" });
  await assert.rejects(save(request), /otro trimestre/);
});
