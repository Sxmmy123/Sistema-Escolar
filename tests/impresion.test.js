import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { formatoCarta } from "../src/ui/impresion.js";
import { documentosImpresionPrueba } from "./fixturesImpresion.js";

test("carta reserva 25mm a la izquierda sin exceder el area imprimible", () => {
  assert.deepEqual(formatoCarta(), { ancho: 180.9, alto: 259.4, margen: "10mm 10mm 10mm 25mm", pagina: "@page { size: letter portrait; margin: 10mm 10mm 10mm 25mm; }" });
  assert.equal(formatoCarta({ superior: 0, derecho: 20, inferior: 0 }).ancho, 170.9);
  assert.equal(formatoCarta({ superior: 14, derecho: 14, inferior: 14 }).ancho, 176.9);
});

test("los cinco formatos incluyen el margen de anillado en todas las paginas", async () => {
  const documents = await documentosImpresionPrueba({ cantidad: 40 });
  assert.equal(Object.keys(documents).length, 5);
  for (const [format, html] of Object.entries(documents)) {
    assert.match(html, /@page\s*\{\s*size: letter portrait; margin: \d+mm \d+mm \d+mm 25mm;\s*\}/, format);
    assert.doesNotMatch(html, /207\.9mm|271\.4mm|8\.14in|10\.62in/, format);
    assert.match(html, /ESTUDIANTE 01 FLORES VARGAS/, format);
    if (format !== "materiales") assert.match(html, /ESTUDIANTE 40 FLORES VARGAS/, format);
  }
  assert.match(documents.asistencia, /grid-template-columns: minmax\(0, 2\.85fr\)/);
  assert.match(documents.notas, /width: 180\.9mm/);
  assert.match(documents.boletin, /width: 180\.9mm/);
  assert.match(documents.boletin, /\.bulletin-table \.subject-head \{ height: 34mm/);
  assert.doesNotMatch(documents.boletin, /\.subject-head, \.term-average \{ height:/);
  assert.match(documents.informes, /margin: 0mm 20mm 0mm 25mm/);
});

test("boletin usa letra legible, nombres completos y solo las filas de alumnos existentes", async () => {
  const { boletin } = await documentosImpresionPrueba({ cantidad: 8, nombres: ["SOLIZ MORALES ALESSANDRO FABRICIO"] });
  assert.equal((boletin.match(/class="bulletin-print-page /g) || []).length, 1);
  assert.equal((boletin.match(/class="student-name"/g) || []).length, 8);
  assert.match(boletin, /font-size: 9\.5pt/);
  assert.match(boletin, /\.bulletin-table \.student-name \{[^}]*font-size: 9pt/);
  assert.match(boletin, /font-family: Arial, sans-serif/);
  assert.doesNotMatch(boletin, /Arial Narrow/);
  assert.doesNotMatch(boletin, /td\.three-digit\s*\{[^}]*font-size/);
  assert.match(boletin, /white-space: normal; overflow-wrap: anywhere/);
  assert.match(boletin, /SOLIZ MORALES ALESSANDRO FABRICIO/);
  assert.doesNotMatch(boletin, /\.bulletin-print-page\s*\{[^}]*overflow: hidden/);
  assert.doesNotMatch(boletin, /font-size: (?:[3-6](?:\.\d+)?)pt/);
  assert.match(boletin, /class="term-start term-t1 low-grade">48/);
  assert.match(boletin, /class="term-start term-t1 three-digit">100/);
});

test("boletin divide cursos grandes en hojas carta sin reducir la letra ni reiniciar la lista", async () => {
  const { boletin } = await documentosImpresionPrueba({ cantidad: 40 });
  assert.equal((boletin.match(/class="bulletin-print-page /g) || []).length, 3);
  assert.equal((boletin.match(/class="student-name"/g) || []).length, 40);
  assert.match(boletin, /HOJA 3 DE 3/);
  assert.match(boletin, /<td rowspan="3">15<\/td><td class="student-name" rowspan="3">ESTUDIANTE 15/);
  assert.match(boletin, /<td rowspan="3">40<\/td><td class="student-name" rowspan="3">ESTUDIANTE 40/);
});

test("tres trimestres se distribuyen por alumno sin mezclar notas ni salir de carta vertical", async () => {
  const { boletin } = await documentosImpresionPrueba({ cantidad: 16, notasPorTrimestre: { t1: 50, t2: 70, t3: 90 } });
  assert.match(boletin, /size: letter portrait/);
  assert.doesNotMatch(boletin, /landscape|carta horizontal/);
  assert.equal((boletin.match(/class="bulletin-print-page /g) || []).length, 2);
  assert.equal((boletin.match(/class="trimester-label term-t[123]"/g) || []).length, 48);
  const student = boletin.match(/<tbody class="student-group">([\s\S]*?)<\/tbody>/)[1];
  assert.equal((student.match(/<tr>/g) || []).length, 3);
  assert.match(student, /term-start term-t1 low-grade">50/);
  assert.match(student, /term-start term-t2">70/);
  assert.match(student, /term-start term-t3">90/);
  assert.match(student, /class="summary-cell" rowspan="3">70/);
  assert.match(boletin, /\.student-group \{ break-inside: avoid; page-break-inside: avoid; \}/);
});

test("uno o dos trimestres conservan carta vertical sin comprimir la tipografia", async () => {
  for (const trimestres of [["t2"], ["t1", "t3"]]) {
    const { boletin } = await documentosImpresionPrueba({ cantidad: 23, trimestres });
    assert.match(boletin, /size: letter portrait/);
    assert.match(boletin, /width: 180\.9mm/);
    const pages = 2;
    assert.equal((boletin.match(/class="bulletin-print-page /g) || []).length, pages);
    assert.equal((boletin.match(/class="student-name"/g) || []).length, 23);
    assert.ok(boletin.includes(`HOJA ${pages} DE ${pages}`));
    assert.match(boletin, /class="student-name"(?: rowspan="2")?>ESTUDIANTE 23/);
  }
});

test("dos trimestres mantienen sus etiquetas reales y el promedio acumulado", async () => {
  const { boletin } = await documentosImpresionPrueba({ cantidad: 1, trimestres: ["t1", "t3"], notasPorTrimestre: { t1: 50, t3: 90 } });
  const student = boletin.match(/<tbody class="student-group">([\s\S]*?)<\/tbody>/)[1];
  assert.equal((student.match(/<tr>/g) || []).length, 2);
  assert.match(student, /term-t1">1°/);
  assert.match(student, /term-t3">3°/);
  assert.doesNotMatch(student, /term-t2/);
  assert.match(student, /class="summary-cell" rowspan="2">70/);
  assert.match(boletin, /PROMEDIO ACUMULADO/);
});

test("boletin comparte el encabezado institucional, materias completas y firmas al pie del registro", async () => {
  const { boletin } = await documentosImpresionPrueba({ cantidad: 16 });
  assert.match(boletin, /class="record-heading"/);
  assert.match(boletin, /class="brand-top"><span>BOLETIN CENTRALIZADOR/);
  assert.match(boletin, /class="record-meta"/);
  assert.match(boletin, /<strong>NIVEL:<\/strong>/);
  assert.match(boletin, /<strong>MAESTRA\/O:<\/strong>/);
  assert.match(boletin, /class="school-block"/);
  assert.match(boletin, /width: 26mm; height: 26mm/);
  for (const name of ["MATEMATICA", "CIENCIAS NATURALES", "EDUCACION FISICA", "TECNICA TECNOLOGICA"]) {
    assert.ok(boletin.includes(`<th class="subject-head"><span>${name}</span></th>`));
  }
  assert.doesNotMatch(boletin, /<span>(?:MAT|CNA|EFD|TT)<\/span>/);
  assert.match(boletin, /height: calc\(259\.4mm - 1mm\)/);
  assert.match(boletin, /\.signatures \{ margin-top: auto;/);
  assert.match(boletin, /document\.fonts\?\.ready/);
  assert.match(boletin, /dataset\.printReady = "true"/);
  assert.match(boletin, /beforeprint", fitBulletinPages/);
  assert.match(boletin, /table\.tBodies\.length > 1/);
});

test("boletin resuelve el escudo con la base relativa de GitHub Pages", async () => {
  const { boletin } = await documentosImpresionPrueba({
    cantidad: 1, baseUrl: "./", ubicacion: "https://sxmmy123.github.io/Sistema-Escolar/#/docente/boletin"
  });
  assert.match(boletin, /src="https:\/\/sxmmy123\.github\.io\/Sistema-Escolar\/images\/logo-nueva-bolivia\.png"/);
  assert.doesNotMatch(boletin, /github\.io\.\/images/);
});

test("un trimestre imprime solo su promedio sin duplicarlo en otra columna", async () => {
  const { boletin } = await documentosImpresionPrueba({ cantidad: 1, trimestres: ["t2"], notasPorTrimestre: { t2: 87 } });
  const student = boletin.match(/<tbody class="student-group">([\s\S]*?)<\/tbody>/)[1];
  assert.equal((student.match(/<td[ >]/g) || []).length, 12);
  assert.match(student, /class="term-average term-t2">87/);
  assert.doesNotMatch(student, /summary-cell|trimester-label|rowspan/);
  assert.match(boletin, /<th colspan="12" class="record-heading">/);
  assert.match(boletin, /2DO TRIMESTRE · CALIFICACIONES \/100/);
});

test("boletin pagina uno y dos trimestres sin perder alumnos ni reiniciar numeros", async () => {
  for (const [trimestres, inicioSegundaHoja] of [[["t2"], 21], [["t1", "t3"], 21]]) {
    const { boletin } = await documentosImpresionPrueba({ cantidad: 41, trimestres });
    const pages = [...boletin.matchAll(/<section class="bulletin-print-page [\s\S]*?<\/section>/g)].map((match) => match[0]);
    assert.equal(pages.length, 3);
    assert.equal((boletin.match(/class="student-name"/g) || []).length, 41);
    assert.ok(pages[1].includes(`>${inicioSegundaHoja}</td><td class="student-name"`));
    assert.ok(pages[2].includes('>41</td><td class="student-name"'));
  }
});

test("registro conserva su tabla en carta vertical y aprovecha parte del ancho de nombres para las notas", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 16 });
  assert.equal((notas.match(/class="print-page /g) || []).length, 1);
  assert.match(notas, /size: letter portrait/);
  assert.match(notas, /html \{ --print-font-increase: 1\.5pt; \}/);
  assert.match(notas, /\.student-name \{ --print-font-increase: 1pt;/);
  assert.match(notas, /font-size: calc\(8\.4px \+ var\(--print-font-increase\)\)/);
  assert.match(notas, /font-size: calc\(7\.4px \+ var\(--print-font-increase\)\)/);
  assert.match(notas, /font-size: calc\(6\.6px \+ var\(--print-font-increase\)\)/);
  assert.match(notas, /\.col-name \{ width: 24\.5%; \}/);
  assert.match(notas, /\.col-note \{ width: calc\(\(100% - 2\.6% - 24\.5% - 3% - 3% - 8%\) \/ var\(--regular-note-count\)\); \}/);
  assert.match(notas, /SER\/10/);
  assert.match(notas, /SABER\/45/);
  assert.match(notas, /HACER\/40/);
  assert.match(notas, /Autoevaluacion/);
  assert.match(notas, /<span>CALIFICACION<\/span><span>TRIMESTRAL<\/span>/);
  assert.match(notas, /writing-mode: vertical-rl/);
  assert.doesNotMatch(notas, /scaleX|data-part=|PARTE \d+ DE/);
  assert.doesNotMatch(notas, /overflow: hidden|max-height:/);
  assert.match(notas, /cell\.style\.fontSize =/);
});

test("registro omite columnas de relleno en SABER sin eliminar actividades calificadas", async () => {
  for (const count of [0, 1, 2, 3]) {
    const activities = Array.from({ length: count }, (_, index) => ({ id: `s${index}`, materiaId: "matematica", tipo: "examen", titulo: `Saber ${index + 1}` }));
    const gradesList = activities.map((activity) => ({ actividadId: activity.id, alumnoId: "alumno_1", nota: 80 }));
    const { notas } = await documentosImpresionPrueba({ cantidad: 1, registro: { activities, gradesList } });
    assert.equal((notas.match(/<th class="vertical activity-head saber-col/g) || []).length, count);
    assert.ok(notas.includes(`<th colspan="${count + 2}" class="group saber-group">SABER/45</th>`));
    for (const activity of activities) assert.ok(notas.includes(activity.titulo));
    const firstRow = notas.match(/<tbody>\s*<tr>([\s\S]*?)<\/tr>/)[1];
    assert.equal((firstRow.match(/<td[^>]*>80<\/td>/g) || []).length, count);
  }
});

test("registro muestra el escudo completo y mas visible dentro de su recuadro original", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 16 });
  assert.match(notas, /rowspan="2" class="school-block"/);
  assert.match(notas, /images\/logo-nueva-bolivia\.png/);
  assert.match(notas, /width: 104px; height: 104px; object-fit: contain/);
  assert.match(notas, /\.print-dense \.school-block img \{ width: 96px; height: 96px; \}/);
  assert.match(notas, /\.print-ultra \.school-block img \{ width: 88px; height: 88px; \}/);
  assert.match(notas, /print-color-adjust: exact; -webkit-print-color-adjust: exact/);
});

test("el escudo del registro usa la carpeta publicada de GitHub Pages y no la raiz del dominio", async () => {
  const { notas } = await documentosImpresionPrueba({
    cantidad: 1, baseUrl: "./", ubicacion: "https://sxmmy123.github.io/Sistema-Escolar/#/docente/notas"
  });
  assert.match(notas, /src="https:\/\/sxmmy123\.github\.io\/Sistema-Escolar\/images\/logo-nueva-bolivia\.png"/);
  assert.doesNotMatch(notas, /github\.io\.\/images|src="https:\/\/sxmmy123\.github\.io\/images/);
});

test("registro mantiene actividades y puntajes en su posicion original sin dividir columnas", async () => {
  const activities = [
    { id: "ser", materiaId: "matematica", tipo: "ser", titulo: "Respeta y colabora" },
    ...Array.from({ length: 11 }, (_, i) => ({ id: `s${i}`, materiaId: "matematica", tipo: "examen", titulo: `Actividad Saber ${i + 1}` })),
    ...Array.from({ length: 10 }, (_, i) => ({ id: `h${i}`, materiaId: "matematica", tipo: "tarea", titulo: `Actividad Hacer ${i + 1}` })),
    { id: "auto", materiaId: "matematica", tipo: "auto" }
  ];
  const gradesList = activities.map((activity) => ({ actividadId: activity.id, alumnoId: "alumno_1", nota: activity.id === "h9" ? 48 : 100 }));
  const { notas } = await documentosImpresionPrueba({ cantidad: 1, registro: { activities, gradesList, values: { ser10: 8, saber45: 21, hacer40: 16, auto5: 4, final: 49 } } });
  assert.equal((notas.match(/class="print-page /g) || []).length, 1);
  for (const activity of activities.filter((item) => item.titulo)) assert.ok(notas.includes(activity.titulo));
  const firstRow = notas.match(/<tbody>\s*<tr>([\s\S]*?)<\/tr>/)[1];
  const values = [...firstRow.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1].trim());
  assert.deepEqual(values, ["1", "ESTUDIANTE 01 FLORES VARGAS", "100", "100", "100", "100", "100", "8", ...Array(11).fill("100"), "75", "21", ...Array(9).fill("100"), "48", "75", "16", "100", "4", "45", "49", "REPROBADO"]);
});

test("registro conserva 40 renglones por hoja y continua la numeracion sin omitir alumnos", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 41, nombres: ["NOMBRE <ALUMNO> & FAMILIA"] });
  const sheets = [...notas.matchAll(/<section class="print-page [\s\S]*?<\/section>/g)].map((match) => match[0]);
  assert.equal(sheets.length, 2);
  assert.equal((sheets[0].match(/class="student-name"/g) || []).length, 40);
  assert.equal((sheets[1].match(/class="student-name"/g) || []).length, 40);
  assert.equal((sheets[1].match(/class="empty-student-row"/g) || []).length, 39);
  assert.doesNotMatch(notas, /&nbsp;/);
  assert.match(notas, /NOMBRE &lt;ALUMNO&gt; &amp; FAMILIA/);
  assert.doesNotMatch(notas, /<ALUMNO>/);
  assert.match(sheets[1], /<td>41<\/td>/);
  assert.match(sheets[1], /<td>80<\/td>/);
});

test("registro completa la lista hasta 40 con nombres y notas en blanco, sin inventar alumnos", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 16 });
  const body = notas.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((body.match(/<tr[ >]/g) || []).length, 40);
  const blanks = [...body.matchAll(/<tr class="empty-student-row">([\s\S]*?)<\/tr>/g)].map((match) => match[1]);
  assert.equal(blanks.length, 24);
  assert.match(blanks[0], /^<td>17<\/td><td class="student-name"><\/td>/);
  assert.match(blanks.at(-1), /^<td>40<\/td>/);
  for (const row of blanks) {
    assert.equal((row.match(/<td[^>]*>[^<]+<\/td>/g) || []).length, 1);
    assert.doesNotMatch(row, /score|APROBADO|REPROBADO/);
  }
});

test("registro no inventa columnas vacias en SER ni HACER", async () => {
  for (const count of [0, 1, 2, 4]) {
    const activities = Array.from({ length: count }, (_, index) => ({ id: `h${index}`, materiaId: "matematica", tipo: "tarea", titulo: `Hacer ${index + 1}` }));
    const gradesList = activities.map((activity) => ({ actividadId: activity.id, alumnoId: "alumno_1", nota: 85 }));
    const { notas } = await documentosImpresionPrueba({ cantidad: 1, registro: { activities, gradesList } });
    assert.equal((notas.match(/<th class="vertical activity-head hacer-col/g) || []).length, count);
    assert.doesNotMatch(notas, /<th class="vertical activity-head ser-col/);
    assert.ok(notas.includes(`<th colspan="${count + 2}" class="group hacer-group">HACER/40</th>`));
    assert.match(notas, /<th colspan="5" class="group ser-group">SER\/10<\/th>/);
  }
});

test("registro muestra cada titulo completo dentro de su propia columna y sin claves ni referencias", async () => {
  const title = `${"Actividad extensa de lectura y analisis. ".repeat(12)}<texto> & material`;
  const activities = [{ id: "s1", materiaId: "matematica", tipo: "examen", titulo: title }];
  const gradesList = [{ actividadId: "s1", alumnoId: "alumno_1", nota: 92 }];
  const { notas } = await documentosImpresionPrueba({ cantidad: 1, registro: { activities, gradesList } });
  assert.match(notas, /<th class="vertical activity-head saber-col section-start"><span class="vertical-text activity-title">Actividad extensa/);
  assert.ok(notas.includes(title.replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("& material", "&amp; material")));
  assert.doesNotMatch(notas, /<texto>/);
  assert.doesNotMatch(notas, /activity-reference-page|activity-key|data-activity-code|data-key-code|ACTIVIDADES EVALUADAS/);
  assert.match(notas, /--activity-header-height/);
});

test("registro ordena los metadatos y distingue subtotal de nota final sin cambiar sus valores", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 1, registro: { values: { ser10: 10, saber45: 40, hacer40: 35, auto5: 4, final: 89 } } });
  assert.match(notas, /class="record-meta"/);
  assert.match(notas, /<strong>NIVEL:<\/strong>/);
  assert.match(notas, /<strong>AREA:<\/strong>/);
  assert.match(notas, /Subtotal \/95/);
  assert.match(notas, /Nota final \/100/);
  assert.match(notas, /Subtotal \/95 \+ Autoevaluacion \/5 = Nota final \/100/);
  assert.match(notas, /class="total-score">85<\/td>/);
  assert.match(notas, /class="final-ok">89<\/td>/);
  assert.match(notas, /min-height: calc\(259\.4mm - 1px\)/);
  assert.match(notas, /\.signatures \{ margin-top: auto;/);
  assert.match(notas, /padding: 24px 34px 0/);
});

test("registro aumenta un punto el alto de las filas sin modificar los encabezados ni la letra", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 40 });
  assert.match(notas, /tbody td \{ height: calc\(12px \+ 1pt\); \}/);
  assert.match(notas, /\.print-dense tbody td \{ height: calc\(11px \+ 1pt\); \}/);
  assert.match(notas, /\.print-ultra tbody td \{ height: calc\(10px \+ 1pt\); \}/);
  assert.match(notas, /th, td \{[^}]*height: 12px;/);
  assert.match(notas, /html \{ --print-font-increase: 1\.5pt; \}/);
  assert.equal((notas.match(/class="student-name"/g) || []).length, 40);
});

test("registro imprime el trimestre seleccionado que envia el modulo de notas", async () => {
  const { notas } = await documentosImpresionPrueba({ cantidad: 1, registro: { trimesterLabel: undefined, selectedTrimesterLabel: "2do trimestre" } });
  assert.match(notas, /2026 &middot; 2DO TRIMESTRE/);
});

test("asistencia conserva carta vertical, margen de anillado, letra legible y firmas al pie", async () => {
  const { asistencia } = await documentosImpresionPrueba({ cantidad: 16 });
  assert.match(asistencia, /size: letter portrait; margin: 10mm 10mm 10mm 25mm/);
  assert.match(asistencia, /height: calc\(259\.4mm - 4mm\)/);
  assert.match(asistencia, /font-size: 8\.5pt/);
  assert.match(asistencia, /font-size: 8\.2pt/);
  assert.match(asistencia, /margin-top: auto;/);
  assert.match(asistencia, /width: 96px;\s*height: 96px/);
  assert.match(asistencia, /document\.fonts\?\.ready/);
  assert.match(asistencia, /dataset\.printReady = "true"/);
  assert.doesNotMatch(asistencia, /Arial Narrow|overflow: hidden|class="activity-cell"|class="bottom-table"/);
});

test("asistencia reajusta las filas antes de imprimir para incluir las firmas sin reducir la letra", async () => {
  const { asistencia } = await documentosImpresionPrueba({ cantidad: 40 });
  const script = asistencia.match(/<script>([\s\S]*?)<\/script>/)[1];
  const events = {};
  const rowHeights = new Map();
  const sheets = [0, 1].map((id) => ({
    style: { setProperty(name, value) { assert.equal(name, "--attendance-row-height"); rowHeights.set(id, Number(value.replace("px", ""))); } },
    getBoundingClientRect: () => ({ bottom: 965 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: Math.max(965, id === 0 ? 950 : 978 - 40 * (15 - rowHeights.get(id))) }) })
  }));
  const document = { fonts: { ready: Promise.resolve() }, documentElement: { dataset: {} }, querySelectorAll: (selector) => selector === ".sheet" ? sheets : [] };
  vm.runInNewContext(script, { document, window: { addEventListener(name, handler) { events[name] = handler; }, focus() {}, print() {} }, setTimeout: (callback) => callback() });
  await events.load();
  assert.equal(rowHeights.get(0), 15);
  assert.equal(rowHeights.get(1), 14.5);
  assert.equal(document.documentElement.dataset.printReady, "true");
  rowHeights.set(1, 15);
  events.beforeprint();
  assert.equal(rowHeights.get(1), 14.5);
  assert.match(asistencia, /font-size: 8\.5pt/);
  assert.match(asistencia, /\.sheet \{ margin: 0; max-width: none;/);
});

test("asistencia resuelve el escudo dentro de la carpeta de GitHub Pages", async () => {
  const { asistencia } = await documentosImpresionPrueba({
    cantidad: 1, baseUrl: "./", ubicacion: "https://sxmmy123.github.io/Sistema-Escolar/#/docente/resumen"
  });
  assert.match(asistencia, /src="https:\/\/sxmmy123\.github\.io\/Sistema-Escolar\/images\/logo-nueva-bolivia\.png"/);
});

test("asistencia alinea los totales diarios con las fechas dentro de la misma tabla", async () => {
  const { asistencia } = await documentosImpresionPrueba({ cantidad: 2, asistencia: { records: [
    { fecha: "2026-03-02", alumnoId: "alumno_1", estado: "presente" },
    { fecha: "2026-03-02", alumnoId: "alumno_2", estado: "falta" },
    { fecha: "2026-03-03", alumnoId: "alumno_1", estado: "atraso" },
    { fecha: "2026-03-03", alumnoId: "alumno_2", estado: "permiso" }
  ] } });
  const table = asistencia.match(/<table class="attendance-table">([\s\S]*?)<\/table>/)[1];
  const body = table.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  const firstRow = body.match(/<tr>([\s\S]*?)<\/tr>/)[1];
  assert.deepEqual([...firstRow.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((match) => match[1]), ["1", "ESTUDIANTE 01 FLORES VARGAS", "P", "A", "1", "0", "1", "0", "2"]);
  const footer = table.match(/<tfoot>([\s\S]*?)<\/tfoot>/)[1];
  assert.equal((footer.match(/<tr>/g) || []).length, 4);
  assert.equal((footer.match(/TOTAL MES: 1/g) || []).length, 4);
  assert.equal((footer.match(/colspan="2"/g) || []).length, 4);
  assert.equal((footer.match(/class="attendance-cell"/g) || []).length, 8);
  assert.equal((body.match(/class="empty-student-row"/g) || []).length, 38);
});

test("asistencia conserva fechas y estados sin convertir espacios vacios en faltas", async () => {
  const { asistencia } = await documentosImpresionPrueba({ cantidad: 2, asistencia: { records: [
    { fecha: "2026-03-03", alumnoId: "alumno_2", estado: "permiso" },
    { fecha: "2026-02-02", alumnoId: "alumno_1", estado: "presente" }
  ] } });
  const sheets = [...asistencia.matchAll(/<section class="sheet[^>]*>([\s\S]*?)<\/section>/g)].map((match) => match[1]);
  assert.equal(sheets.length, 2);
  assert.match(sheets[0], /ASISTENCIA&nbsp;&nbsp; FEBRERO/);
  assert.match(sheets[1], /ASISTENCIA&nbsp;&nbsp; MARZO/);
  const row = sheets[1].match(/<tbody>\s*<tr>([\s\S]*?)<\/tr>/)[1];
  assert.match(row, /<td class="attendance-cell"><\/td>/);
  assert.doesNotMatch(row, />F<\/td>/);
});

test("asistencia divide cursos grandes en hojas de 40 sin perder alumnos ni duplicar totales", async () => {
  const { asistencia } = await documentosImpresionPrueba({ cantidad: 41 });
  const sheets = [...asistencia.matchAll(/<section class="sheet[^>]*>([\s\S]*?)<\/section>/g)].map((match) => match[1]);
  assert.equal(sheets.length, 2);
  for (const sheet of sheets) assert.equal((sheet.match(/<td class="number-cell">/g) || []).length, 40);
  assert.match(sheets[1], /<td class="number-cell">41<\/td>/);
  assert.match(sheets[1], /<td class="number-cell">80<\/td>/);
  assert.match(sheets[1], /HOJA 2 DE 2/);
  assert.match(sheets[0], /TOTAL HOJA: 920/);
  assert.match(sheets[1], /TOTAL HOJA: 23/);
  assert.equal((sheets[1].match(/class="empty-student-row"/g) || []).length, 39);
});

test("asistencia mantiene los 31 dias de un mes y ajusta solo las columnas de fechas", async () => {
  const records = Array.from({ length: 31 }, (_, index) => ({ fecha: `2026-03-${String(index + 1).padStart(2, "0")}`, alumnoId: "alumno_1", estado: "presente" }));
  const { asistencia } = await documentosImpresionPrueba({ cantidad: 1, asistencia: { records } });
  assert.match(asistencia, /class="sheet sheet-dense" style="--date-count: 31"/);
  assert.equal((asistencia.match(/class="date-number"/g) || []).length, 31);
  assert.match(asistencia, /<th class="date-number">31<\/th>/);
  assert.match(asistencia, /TOTAL MES: 31/);
  assert.doesNotMatch(asistencia, /ASISTENCIA&nbsp;&nbsp; MARZO DE/);
});
