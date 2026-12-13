import { SUBJECTS } from "../../data/catalog.js";
import { icon } from "../../ui/dom.js";
import { TRIMESTERS } from "../../services/teacherData.js";
import { gestionActual } from "../../services/rutasFirestore.js";
import { formatoCarta } from "../../ui/impresion.js";
import {
  activityHasGrades,
  calculateStudentTerm,
  gradeByActivityAndStudent,
  studentActivityGrade
} from "./AcademicoDocente.js";
import { escapeHtml } from "./UtilidadesDocente.js";

const SCHOOL_NAME = "ECOLOGICA NUEVA BOLIVIA";
const SCHOOL_LEVEL = "PRIMARIA COMUNITARIA VOCACIONAL";
const DIRECTOR_NAME = "MSC. SAMUEL RONAL MENDOZA CALLE";

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function average(values = []) {
  const valid = values.filter((value) => Number.isFinite(Number(value)) && Number(value) > 0);
  if (!valid.length) return "";
  return Math.round(valid.reduce((total, value) => total + Number(value), 0) / valid.length);
}

function sortStudentsByName(students = []) {
  return [...students].sort((a, b) =>
    String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }) ||
    Number(a.numeroLista || 9999) - Number(b.numeroLista || 9999)
  );
}

function courseInfo(course = {}) {
  const name = String(course.nombre || "").trim();
  if (!name) return { grade: "CURSO", parallel: "A" };
  if (name.toLowerCase().includes("inicial")) return { grade: normalizeText(name), parallel: "A" };
  const parts = name.split(/\s+/);
  return {
    grade: normalizeText(parts.slice(0, -1).join(" ") || name),
    parallel: normalizeText(parts.at(-1) || "A")
  };
}

function subjectFinal(student, subjectId, snapshot) {
  if (!snapshot) return "";
  const { activities = [], gradesList = [], attendanceRows = [] } = snapshot;
  const gradesMap = gradeByActivityAndStudent(gradesList);
  const subjectActivitiesAll = activities.filter((item) => item.materiaId === subjectId);
  const subjectActivities = subjectActivitiesAll
    .filter((item) => !item.interno && !["ser", "auto"].includes(item.tipo))
    .filter((item) => activityHasGrades(item, gradesMap));
  const serCriteria = subjectActivitiesAll
    .filter((item) => item.tipo === "ser")
    .filter((item) => gradesMap[item.id]?.[student.id]);
  const autoActivity = subjectActivitiesAll.find((item) => item.tipo === "auto") || null;
  const autoGrade = autoActivity ? gradesMap[autoActivity.id]?.[student.id]?.nota : null;
  if (!subjectActivities.length && !serCriteria.length && autoGrade == null) return "";
  const serExtraValues = serCriteria.map((item) => studentActivityGrade(item, student.id, gradesMap));
  return calculateStudentTerm(student, subjectActivities, gradesMap, attendanceRows, serExtraValues, autoGrade).final;
}

function gradeCell(value, extraClass = "", rowSpan = 1) {
  const span = rowSpan > 1 ? ` rowspan="${rowSpan}"` : "";
  if (value === "" || value == null) return `<td class="${extraClass}"${span}></td>`;
  const grade = Math.round(Number(value));
  const classes = [extraClass, grade <= 50 ? "low-grade" : "", grade === 100 ? "three-digit" : ""].filter(Boolean).join(" ");
  return `<td class="${classes}"${span}>${grade}</td>`;
}

function summaryLabel(trimesterIds) {
  if (trimesterIds.length === 3) return "PROMEDIO ANUAL";
  return "PROMEDIO ACUMULADO";
}

function bulletinSheet(payload, trimesterIds, { students, offset = 0, pageNumber = 1, pageCount = 1 }) {
  const subjects = SUBJECTS;
  const info = courseInfo(payload.course);
  const baseUrl = import.meta.env.BASE_URL || "/";
  const logoUrl = new URL(`${baseUrl}images/logo-nueva-bolivia.png`, window.location.href).href;
  const year = gestionActual();
  const termCount = trimesterIds.length;
  const stackedTerms = termCount > 1;
  const fullSpan = 2 + subjects.length + 1 + (stackedTerms ? 2 : 0);
  const selectedTerm = TRIMESTERS.find((item) => item.id === trimesterIds[0]);

  return `
    <section class="bulletin-print-page terms-${termCount}">
      <table class="bulletin-table">
        <colgroup>
          <col class="number-column"><col class="name-column">
          ${stackedTerms ? '<col class="trimester-column">' : ""}
          <col span="${subjects.length}" class="note-column"><col class="average-column">
          ${stackedTerms ? '<col class="summary-column">' : ""}
        </colgroup>
        <thead>
          <tr>
            <th colspan="${fullSpan}" class="record-heading">
              <div class="brand-top"><span>BOLETIN CENTRALIZADOR</span><span data-bulletin-pagination>GESTION: ${year} · HOJA ${pageNumber} DE ${pageCount}</span></div>
              <div class="record-meta">
                <div class="wide-field"><strong>NIVEL:</strong><span>${SCHOOL_LEVEL}</span></div>
                <div><strong>CURSO:</strong><span>${escapeHtml(info.grade)}</span></div>
                <div class="wide-field"><strong>MAESTRA/O:</strong><span>${escapeHtml(normalizeText(payload.teacherName || "DOCENTE"))}</span></div>
                <div><strong>PARALELO:</strong><span>${escapeHtml(info.parallel)}</span></div>
              </div>
            </th>
          </tr>
          <tr>
            <th colspan="2" rowspan="2" class="school-block">
              <span>UNIDAD EDUCATIVA</span>
              <img src="${escapeHtml(logoUrl)}" alt="Escudo de la Unidad Educativa Ecologica Nueva Bolivia">
              <strong>${SCHOOL_NAME}</strong>
            </th>
            ${stackedTerms ? '<th rowspan="2" class="trimester-label-head"><span>TRIMESTRE</span></th>' : ""}
            <th colspan="${subjects.length}" class="grade-group">${stackedTerms ? "CALIFICACIONES POR AREA /100" : escapeHtml(normalizeText(selectedTerm?.label || trimesterIds[0])) + " · CALIFICACIONES /100"}</th>
            <th rowspan="2" class="term-average-head"><span>PROMEDIO TRIMESTRAL</span></th>
            ${stackedTerms ? `<th rowspan="2" class="summary-head"><span>${summaryLabel(trimesterIds)}</span></th>` : ""}
          </tr>
          <tr>
            ${subjects.map((subject) => `<th class="subject-head"><span>${escapeHtml(normalizeText(subject.nombre))}</span></th>`).join("")}
          </tr>
          <tr>
            <th class="number-head">N°</th><th class="name-head">APELLIDOS Y NOMBRES</th>
            <th colspan="${fullSpan - 2}" class="thin-header"></th>
          </tr>
        </thead>
          ${students.map((student, rowIndex) => {
            const termAverages = [];
            const termRows = [];
            const termCells = trimesterIds.map((trimesterId) => {
              const snapshot = payload.snapshotsByTerm?.[trimesterId];
              const grades = subjects.map((subject) => subjectFinal(student, subject.id, snapshot));
              const termAverage = average(grades);
              if (termAverage !== "") termAverages.push(termAverage);
              termRows.push({ trimesterId, grades, termAverage });
              return `${grades.map((grade, subjectIndex) => gradeCell(grade, `${subjectIndex === 0 ? "term-start " : ""}term-${trimesterId}`)).join("")}${gradeCell(termAverage, `term-average term-${trimesterId}`)}`;
            }).join("");
            if (stackedTerms) return `<tbody class="student-group">${termRows.map(({ trimesterId, grades, termAverage }, termIndex) => `<tr>
              ${termIndex === 0 ? `<td rowspan="${termCount}">${offset + rowIndex + 1}</td><td class="student-name" rowspan="${termCount}">${escapeHtml(normalizeText(student.nombre))}</td>` : ""}
              <th scope="row" class="trimester-label term-${trimesterId}">${TRIMESTERS.findIndex((item) => item.id === trimesterId) + 1}°</th>
              ${grades.map((grade, subjectIndex) => gradeCell(grade, `${subjectIndex === 0 ? "term-start " : ""}term-${trimesterId}`)).join("")}
              ${gradeCell(termAverage, `term-average term-${trimesterId}`)}
              ${termIndex === 0 ? gradeCell(average(termAverages), "summary-cell", termCount) : ""}
            </tr>`).join("")}</tbody>`;
            return `<tbody class="student-group"><tr><td>${offset + rowIndex + 1}</td><td class="student-name">${escapeHtml(normalizeText(student.nombre))}</td>${termCells}</tr></tbody>`;
          }).join("")}
      </table>

      ${stackedTerms ? `<p class="period-key">${trimesterIds.map((id) => `${TRIMESTERS.findIndex((item) => item.id === id) + 1}°: ${escapeHtml(TRIMESTERS.find((item) => item.id === id)?.label || id)}`).join(" &nbsp; · &nbsp; ")}</p>` : ""}
      <footer class="signatures">
        <div><span></span><strong>${escapeHtml(normalizeText(payload.teacherName || "MAESTRA/O"))}</strong><small>MAESTRA/O RESPONSABLE DEL CURSO</small></div>
        <div><span></span><strong>${DIRECTOR_NAME}</strong><small>DIRECTOR UNIDAD EDUCATIVA ECOLOGICA NUEVA BOLIVIA</small></div>
      </footer>
    </section>
  `;
}

function printDocument(payload, trimesterIds) {
  const page = formatoCarta();
  const students = sortStudentsByName(payload.students || []);
  const studentsPerPage = trimesterIds.length === 3 ? 14 : 20;
  const pageCount = Math.max(1, Math.ceil(students.length / studentsPerPage));
  const sheets = Array.from({ length: pageCount }, (_, index) => bulletinSheet(payload, trimesterIds, {
    students: students.slice(index * studentsPerPage, (index + 1) * studentsPerPage),
    offset: index * studentsPerPage,
    pageNumber: index + 1,
    pageCount
  })).join("");
  const html = `<!doctype html><html lang="es"><head><meta charset="UTF-8"><title>Boletín centralizador - ${escapeHtml(payload.course?.nombre || "Curso")}</title>
    <style>
      ${page.pagina}
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: #fff; color: #111; font-family: Arial, sans-serif; }
      .bulletin-print-page { width: ${page.ancho}mm; max-width: 100%; height: calc(${page.alto}mm - 1mm); display: flex; flex-direction: column; break-after: page; page-break-after: always; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .bulletin-table { width: 100%; border-collapse: collapse; table-layout: fixed; flex-shrink: 0; }
      .bulletin-table th, .bulletin-table td { border: 1px solid #202020; height: 5.7mm; padding: .15mm .3mm; text-align: center; vertical-align: middle; font-size: 9.5pt; font-weight: 400; line-height: 1; }
      .bulletin-table th { font-weight: 700; }
      .bulletin-table thead { display: table-header-group; }
      .bulletin-table tr { break-inside: avoid; page-break-inside: avoid; }
      .student-group { break-inside: avoid; page-break-inside: avoid; }
      .number-column { width: 3%; }
      .name-column { width: 35%; }
      .average-column, .summary-column { width: 7%; }
      .note-column { width: calc(55% / ${SUBJECTS.length}); }
      .bulletin-table .record-heading { padding: 0; height: auto; }
      .brand-top { display: flex; align-items: center; justify-content: space-between; gap: 3mm; background: #087B2B; color: #fff; padding: 1.4mm 1.6mm; font-size: 10pt; font-weight: 700; text-align: left; }
      .brand-top span { white-space: nowrap; }
      .brand-top span:last-child { font-size: 8pt; }
      .record-meta { display: grid; grid-template-columns: 1.4fr 1.3fr .8fr; font-size: 7.5pt; text-align: left; }
      .record-meta > div { display: flex; align-items: baseline; gap: 1mm; min-width: 0; padding: 1.1mm 1.4mm; border-top: 1px solid #202020; }
      .record-meta .wide-field { grid-column: span 2; border-right: 1px solid #202020; }
      .record-meta strong { flex-shrink: 0; }
      .record-meta span { min-width: 0; overflow-wrap: anywhere; font-weight: 400; }
      .bulletin-table .school-block { padding: 1mm; background: #fff; }
      .school-block span, .school-block strong { display: block; font-size: 8pt; line-height: 1.15; }
      .school-block strong { font-size: 9pt; }
      .school-block img { display: block; width: 26mm; height: 26mm; object-fit: contain; margin: .7mm auto; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .bulletin-table .grade-group { height: 6mm; background: #f8dfc2; font-size: 8pt; }
      .bulletin-table .subject-head { height: 34mm; padding: 1mm 0; background: #fff7ed; }
      .subject-head span, .term-average-head span, .summary-head span, .trimester-label-head span { display: inline-block; writing-mode: vertical-rl; transform: rotate(180deg); font-size: 8pt; font-weight: 700; white-space: nowrap; line-height: 1; }
      .term-average-head { background: #fde7a8; }
      .summary-head { background: #dff2c6; }
      .trimester-label-head { background: #f5f5f5; }
      .bulletin-table .number-head, .bulletin-table .name-head { height: 4.2mm; background: #fff; font-size: 8pt; }
      .bulletin-table .name-head { text-align: left; padding-left: 1mm; }
      .bulletin-table .thin-header { height: 4.2mm; background: #f8f8f8; }
      .term-t1 { background: #fff; }
      .term-t2 { background: #f6f6f6; }
      .term-t3 { background: #edf5ed; }
      .bulletin-table .term-average { background: #fff3cd; font-weight: 700; }
      .term-start { border-left-width: 1.6px !important; }
      .bulletin-table .summary-cell { background: #e7f7df; font-weight: 700; }
      .bulletin-table .student-name { padding: .6mm 1mm; text-align: left; white-space: normal; overflow-wrap: anywhere; font-size: 9pt; line-height: 1.1; }
      .bulletin-table td.three-digit { padding-left: 0; padding-right: 0; }
      :is(.terms-2, .terms-3) .name-column { width: 30%; }
      :is(.terms-2, .terms-3) .trimester-column { width: 5%; }
      :is(.terms-2, .terms-3) .note-column { width: calc(48% / ${SUBJECTS.length}); }
      :is(.terms-2, .terms-3) .bulletin-table td, .bulletin-table .trimester-label { height: 3.8mm; }
      .student-group + .student-group { border-top: 1.6px solid #111; }
      .low-grade { color: #d71920; }
      .period-key { margin: 1.5mm 0 0; font-size: 7.5pt; line-height: 1; flex-shrink: 0; }
      .signatures { margin-top: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 9mm; padding: 7mm 6mm 0; text-align: center; break-inside: avoid; page-break-inside: avoid; flex-shrink: 0; }
      .signatures span { display: block; width: 48mm; max-width: 100%; margin: 0 auto 1mm; border-top: 1px solid #111; }
      .signatures strong { display: block; font-size: 7.5pt; }
      .signatures small { display: block; margin-top: .5mm; font-size: 7pt; }
      @media print { body { width: ${page.ancho}mm; } .bulletin-print-page:last-child { break-after: auto; page-break-after: auto; } }
    </style></head><body>${sheets}<script>
      function fitBulletinPages() {
        const sheets = Array.from(document.querySelectorAll(".bulletin-print-page"));
        for (let index = 0; index < sheets.length; index += 1) {
          const sheet = sheets[index];
          const table = sheet.querySelector(".bulletin-table");
          const footer = sheet.querySelector(".signatures");
          while (footer.getBoundingClientRect().bottom > sheet.getBoundingClientRect().bottom + 0.5 && table.tBodies.length > 1) {
            let next = sheets[index + 1];
            if (!next) {
              next = sheet.cloneNode(true);
              next.querySelectorAll("tbody").forEach((body) => body.remove());
              sheet.after(next);
              sheets.push(next);
            }
            const nextTable = next.querySelector(".bulletin-table");
            nextTable.insertBefore(table.tBodies[table.tBodies.length - 1], nextTable.tBodies[0] || null);
          }
        }
        sheets.forEach((sheet, index) => {
          sheet.querySelector("[data-bulletin-pagination]").textContent = "GESTION: ${gestionActual()} · HOJA " + (index + 1) + " DE " + sheets.length;
        });
      }
      window.addEventListener("beforeprint", fitBulletinPages);
      window.addEventListener("load", async () => {
        if (document.fonts?.ready) await document.fonts.ready;
        fitBulletinPages();
        document.documentElement.dataset.printReady = "true";
        setTimeout(() => { window.focus(); window.print(); }, 250);
      });
    </script></body></html>`;
  const printWindow = window.open("", "_blank", "width=900,height=1200");
  if (!printWindow) {
    alert("El navegador bloqueó la ventana de impresión. Permite ventanas emergentes e intenta nuevamente.");
    return;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

export function openTeacherBulletinPrintModal(payload) {
  document.querySelector("[data-bulletin-print-modal]")?.remove();
  const termAvailable = (trimesterId) => Boolean(payload.snapshotsByTerm?.[trimesterId]);
  const defaultTermId = termAvailable(payload.activeTrimesterId)
    ? payload.activeTrimesterId
    : TRIMESTERS.find((trimester) => termAvailable(trimester.id))?.id || "";
  const hasAvailableTerm = TRIMESTERS.some((trimester) => termAvailable(trimester.id));
  const modal = document.createElement("div");
  modal.dataset.bulletinPrintModal = "true";
  modal.className = "fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-slate-950/45 p-3 sm:p-5";
  modal.innerHTML = `
    <div role="dialog" aria-modal="true" aria-labelledby="bulletin-print-title" class="w-full max-w-lg rounded-2xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[10px] font-semibold uppercase tracking-[.16em] text-school-green">Boletín centralizador</p>
          <h3 id="bulletin-print-title" class="mt-1 text-lg font-semibold text-slate-900 sm:text-xl">Seleccione trimestre a imprimir</h3>
          <p class="mt-1 text-xs text-slate-500">${escapeHtml(payload.course?.nombre || "Curso")} · <span data-bulletin-print-layout>carta vertical</span></p>
        </div>
        <button type="button" data-close-bulletin-print title="Cerrar" class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-50">${icon("x", "h-4 w-4")}</button>
      </div>
      <div class="mt-4 grid gap-2">
        ${TRIMESTERS.map((trimester) => {
          const available = termAvailable(trimester.id);
          return `<label class="flex min-h-[54px] items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 transition has-[:checked]:border-school-green has-[:checked]:bg-green-50 ${available ? "cursor-pointer" : "cursor-not-allowed bg-slate-50 opacity-55"}">
            <input type="checkbox" data-bulletin-print-term="${trimester.id}" class="h-4 w-4 shrink-0 rounded accent-[#087B2B]" ${trimester.id === defaultTermId ? "checked" : ""} ${available ? "" : "disabled"}>
            <span class="min-w-0"><strong class="block text-sm font-semibold text-slate-800">${escapeHtml(trimester.label)}</strong><small class="mt-0.5 block text-[11px] leading-4 text-slate-500">${available ? "Incluir este trimestre en la hoja." : "Actualiza el boletín de este trimestre para poder imprimirlo."}</small></span>
          </label>`;
        }).join("")}
      </div>
      <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" data-close-bulletin-print class="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">Cancelar</button>
        <button type="button" data-print-bulletin-confirm class="inline-flex items-center justify-center gap-2 rounded-xl bg-school-green px-4 py-2.5 text-sm font-semibold text-white shadow-soft transition hover:bg-school-navy disabled:cursor-not-allowed disabled:opacity-50" ${hasAvailableTerm ? "" : "disabled"}>${icon("printer", "h-4 w-4")} Imprimir boletín</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const close = () => {
    document.removeEventListener("keydown", handleKeydown);
    modal.remove();
  };
  const handleKeydown = (event) => {
    if (event.key === "Escape") close();
  };
  document.addEventListener("keydown", handleKeydown);
  modal.querySelectorAll("[data-close-bulletin-print]").forEach((button) => button.addEventListener("click", close));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) close();
  });
  const printButton = modal.querySelector("[data-print-bulletin-confirm]");
  const selectedTrimesterIds = () => TRIMESTERS
    .filter((trimester) => modal.querySelector(`[data-bulletin-print-term="${trimester.id}"]`)?.checked)
    .map((trimester) => trimester.id);
  const syncPrintButton = () => {
    const count = selectedTrimesterIds().length;
    if (printButton) printButton.disabled = count === 0;
  };
  modal.querySelectorAll("[data-bulletin-print-term]").forEach((input) => input.addEventListener("change", syncPrintButton));
  syncPrintButton();
  printButton?.addEventListener("click", () => {
    const trimesterIds = selectedTrimesterIds();
    if (!trimesterIds.length) {
      alert("Selecciona al menos un trimestre para imprimir.");
      return;
    }
    close();
    printDocument(payload, trimesterIds);
  });
}
