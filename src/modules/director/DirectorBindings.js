import { bindDirectorAlerts } from "./DirectorAlerts.js";
import { bindDirectorConfig } from "./DirectorConfig.js";
import { bindDirectorAttendance } from "./DirectorAttendance.js";
import { bindDirectorCoursesSchedules } from "./DirectorCoursesSchedules.js";
import { bindDirectorDashboard } from "./DirectorDashboard.js";
import { bindDirectorNotes } from "./DirectorNotes.js";
import { bindDirectorStudents } from "./DirectorStudents.js";
import { bindDirectorTeachers } from "./DirectorTeachers.js";
import { bindDirectorInicial } from "./DirectorInicial.js";

export function bindDirectorPages(route) {
  bindDirectorConfig(route);
  bindDirectorAlerts(route);
  bindDirectorDashboard(route);
  bindDirectorStudents(route);
  bindDirectorTeachers(route);
  bindDirectorCoursesSchedules(route);
  bindDirectorAttendance(route);
  bindDirectorNotes(route);
  bindDirectorInicial(route);
}
