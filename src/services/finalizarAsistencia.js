export async function completarListaAsistencia({ students, read, save, isCurrent = () => true }) {
  if (!Array.isArray(students) || !students.length) throw new Error("No hay alumnos activos para finalizar la lista.");
  const check = () => { if (!isCurrent()) throw new Error("La sesion o la fecha cambio. Se detuvo la finalizacion; las marcas guardadas se conservan."); };
  check();
  const records = await read();
  check();
  const pending = students.filter((student) => !records[student.id]?.estado);
  const results = [];
  for (const student of pending) {
    check();
    results.push(await save(student));
  }
  check();
  return results;
}
