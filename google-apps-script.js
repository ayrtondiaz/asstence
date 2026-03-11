// ============================================================
// INSTRUCCIONES DE CONFIGURACION:
// ============================================================
// 1. Crea una hoja de calculo en Google Sheets
// 2. Crea 3 hojas (pestanas) con estos nombres exactos:
//    - "students"
//    - "attendance"
//    - "grades"
// 3. En la hoja "students", agrega encabezados en fila 1:
//    id | name | dni | createdAt
// 4. En la hoja "attendance", agrega encabezados en fila 1:
//    date | dnis
// 5. En la hoja "grades", agrega encabezados en fila 1:
//    dni | field | value
// 6. Ve a Extensiones > Apps Script
// 7. Pega TODO este codigo y guardaD
// 8. Click en "Implementar" > "Nueva implementacion"
// 9. Tipo: "App web"
// 10. Ejecutar como: "Yo" (tu cuenta)
// 11. Acceso: "Cualquier persona"
// 12. Copia la URL generada y pegala en el archivo .env
//     como VITE_SHEETS_API_URL=https://script.google.com/macros/s/xxxxx/exec
// ============================================================

function doGet(e) {
  var action = e.parameter.action;
  var data = e.parameter.data ? JSON.parse(e.parameter.data) : null;
  var result;

  try {
    switch (action) {
      case "getStudents":
        result = getStudents();
        break;
      case "saveStudents":
        result = saveStudents(data);
        break;
      case "getAttendance":
        result = getAttendance();
        break;
      case "saveAttendance":
        result = saveAttendance(data);
        break;
      case "getGrades":
        result = getGrades();
        break;
      case "saveGrades":
        result = saveGrades(data);
        break;
      default:
        result = { error: "Accion no valida" };
    }
  } catch (err) {
    result = { error: err.toString() };
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// --- STUDENTS ---

function getStudents() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("students");
  var data = sheet.getDataRange().getValues();
  var students = [];
  for (var i = 1; i < data.length; i++) {
    if (data[i][0]) {
      students.push({
        id: data[i][0].toString(),
        name: data[i][1],
        dni: data[i][2].toString(),
        createdAt: data[i][3]
      });
    }
  }
  return { ok: true, data: students };
}

function saveStudents(students) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("students");
  // Clear all except header
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).clearContent();
  }
  // Write all students
  for (var i = 0; i < students.length; i++) {
    var s = students[i];
    sheet.getRange(i + 2, 1, 1, 4).setValues([[s.id, s.name, s.dni, s.createdAt]]);
  }
  return { ok: true };
}

// --- ATTENDANCE ---

function getAttendance() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("attendance");
  var data = sheet.getDataRange().getValues();
  var attendance = {};
  for (var i = 1; i < data.length; i++) {
    if (data[i][0]) {
      var date = data[i][0].toString();
      var dnis = data[i][1] ? data[i][1].toString().split(",") : [];
      attendance[date] = dnis;
    }
  }
  return { ok: true, data: attendance };
}

function saveAttendance(attendance) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("attendance");
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  var dates = Object.keys(attendance);
  for (var i = 0; i < dates.length; i++) {
    var date = dates[i];
    var dnis = attendance[date].join(",");
    sheet.getRange(i + 2, 1, 1, 2).setValues([[date, dnis]]);
  }
  return { ok: true };
}

// --- GRADES ---

function getGrades() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("grades");
  var data = sheet.getDataRange().getValues();
  var grades = {};
  for (var i = 1; i < data.length; i++) {
    if (data[i][0]) {
      var dni = data[i][0].toString();
      var field = data[i][1];
      var value = data[i][2];
      if (!grades[dni]) grades[dni] = {};
      grades[dni][field] = value === "" || value === null ? null : Number(value);
    }
  }
  return { ok: true, data: grades };
}

function saveGrades(grades) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("grades");
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).clearContent();
  }
  var row = 2;
  var dnis = Object.keys(grades);
  for (var i = 0; i < dnis.length; i++) {
    var dni = dnis[i];
    var fields = Object.keys(grades[dni]);
    for (var j = 0; j < fields.length; j++) {
      var val = grades[dni][fields[j]];
      sheet.getRange(row, 1, 1, 3).setValues([[dni, fields[j], val !== null ? val : ""]]);
      row++;
    }
  }
  return { ok: true };
}
