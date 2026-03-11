import { useState, useEffect, useCallback } from "react";

// DATA HELPERS
const ADMIN_PIN = "2026";
const COURSE_NAME = "Practicas Profesionalizantes II — Programador Junior";
const YEAR = 2026;

function generateDailyCode(dateStr) {
  let hash = 0;
  const seed = dateStr + "ppjr2026salt";
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash % 9000 + 1000).toString();
}

function isClassDay(date) {
  const day = date.getDay();
  return day === 1 || day === 3;
}

function getDateStr(date) {
  return date.toISOString().split("T")[0];
}

function getTodayCode() {
  const today = new Date();
  if (!isClassDay(today)) return null;
  return generateDailyCode(getDateStr(today));
}

function getClassDates() {
  const dates = [];
  const start = new Date(YEAR, 2, 1);
  const end = new Date(YEAR, 10, 30);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (isClassDay(d)) dates.push(getDateStr(new Date(d)));
  }
  return dates;
}

const TP_LIST = ["TP1","TP2","TP3","TP4","TP5","TP6","TP7","TP8","TP9","TP10","TP11","TP12"];
const EXAM_LIST = ["Parcial 1","Parcial 2"];
const PROJECT_LIST = ["P0 Frontend","P1 Sitio Web","P2 Full Stack","P3 Optativo"];

// GOOGLE SHEETS API (via Vercel serverless proxy)
async function sheetsCall(action, data = null) {
  try {
    let url = `/api/sheets?action=${action}`;
    if (data !== null) {
      url += `&data=${encodeURIComponent(JSON.stringify(data))}`;
    }
    const r = await fetch(url);
    const json = await r.json();
    return json.ok ? (json.data ?? true) : null;
  } catch (e) {
    console.error(`Sheets ${action}:`, e);
    return null;
  }
}

// STORAGE: Google Sheets + localStorage cache
async function loadStudents() {
  const remote = await sheetsCall("getStudents");
  if (remote) { localStorage.setItem("ppjr-students", JSON.stringify(remote)); return remote; }
  try { return JSON.parse(localStorage.getItem("ppjr-students")) || []; } catch { return []; }
}

async function loadAttendance() {
  const remote = await sheetsCall("getAttendance");
  if (remote) { localStorage.setItem("ppjr-attendance", JSON.stringify(remote)); return remote; }
  try { return JSON.parse(localStorage.getItem("ppjr-attendance")) || {}; } catch { return {}; }
}

async function loadGrades() {
  const remote = await sheetsCall("getGrades");
  if (remote) { localStorage.setItem("ppjr-grades", JSON.stringify(remote)); return remote; }
  try { return JSON.parse(localStorage.getItem("ppjr-grades")) || {}; } catch { return {}; }
}

async function persistStudents(data) {
  localStorage.setItem("ppjr-students", JSON.stringify(data));
  await sheetsCall("saveStudents", data);
}

async function persistAttendance(data) {
  localStorage.setItem("ppjr-attendance", JSON.stringify(data));
  await sheetsCall("saveAttendance", data);
}

async function persistGrades(data) {
  localStorage.setItem("ppjr-grades", JSON.stringify(data));
  await sheetsCall("saveGrades", data);
}

// MAIN APP
export default function App() {
  const [view, setView] = useState("home");
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [grades, setGrades] = useState({});
  const [loading, setLoading] = useState(true);
  const [adminAuth, setAdminAuth] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    (async () => {
      const [s, a, g] = await Promise.all([loadStudents(), loadAttendance(), loadGrades()]);
      setStudents(s); setAttendance(a); setGrades(g);
      setLoading(false);
    })();
  }, []);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const saveStudents = async (s) => { setStudents(s); await persistStudents(s); };
  const saveAttendance = async (a) => { setAttendance(a); await persistAttendance(a); };
  const saveGrades = async (g) => { setGrades(g); await persistGrades(g); };

  const getRanking = useCallback(() => {
    const classDates = getClassDates();
    const pastDates = classDates.filter(d => new Date(d) <= new Date());

    return students.map(st => {
      const att = pastDates.filter(d => attendance[d]?.includes(st.dni)).length;
      const attPct = pastDates.length > 0 ? Math.round((att / pastDates.length) * 100) : 0;
      const g = grades[st.dni] || {};
      const participation = g.participation || 0;

      const tpScores = TP_LIST.map(tp => g[tp] ?? null).filter(v => v !== null);
      const tpAvg = tpScores.length > 0 ? tpScores.reduce((a, b) => a + b, 0) / tpScores.length : 0;

      const examScores = EXAM_LIST.map(e => g[e] ?? null).filter(v => v !== null);
      const examAvg = examScores.length > 0 ? examScores.reduce((a, b) => a + b, 0) / examScores.length : 0;

      const projScores = PROJECT_LIST.map(p => g[p] ?? null).filter(v => v !== null);
      const projAvg = projScores.length > 0 ? projScores.reduce((a, b) => a + b, 0) / projScores.length : 0;

      const score = (attPct / 100 * 10) * 0.15 + participation * 0.10 + tpAvg / 10 * 0.30 + examAvg / 10 * 0.25 + projAvg / 10 * 0.20;
      const finalScore = Math.round(score * 100) / 10;

      return { ...st, att, attPct, participation, tpAvg: Math.round(tpAvg), examAvg: Math.round(examAvg), projAvg: Math.round(projAvg), score: finalScore, totalClasses: pastDates.length };
    }).sort((a, b) => b.score - a.score);
  }, [students, attendance, grades]);

  if (loading) return (
    <div style={s.loadingScreen}>
      <div style={s.spinner} />
      <p style={{ color: "#999", marginTop: 16, fontFamily: "var(--font)" }}>Cargando...</p>
    </div>
  );

  const toastColors = { error: "#c0392b", warning: "#e67e22", success: "#1a1a1a" };

  return (
    <div style={s.app}>
      {toast && (
        <div style={{ ...s.toast, background: toastColors[toast.type] || toastColors.success }}>
          {toast.msg}
        </div>
      )}

      <header style={s.header}>
        <div style={s.headerInner}>
          <div>
            <h1 style={s.headerTitle}>Programador Junior</h1>
            <p style={s.headerSub}>{COURSE_NAME} &middot; {YEAR}</p>
          </div>
          <nav style={s.nav}>
            {[
              ["home","Inicio"],["register","Registro"],["checkin","Asistencia"],
              ["ranking","Ranking"],["admin","Admin"]
            ].map(([v, label]) => (
              <button key={v} onClick={() => setView(v)} style={{ ...s.navBtn, ...(view === v ? s.navBtnActive : {}) }}>
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main style={s.main}>
        {view === "home" && <HomeView setView={setView} students={students} todayCode={getTodayCode()} />}
        {view === "register" && <RegisterView students={students} saveStudents={saveStudents} showToast={showToast} />}
        {view === "checkin" && <CheckInView students={students} attendance={attendance} saveAttendance={saveAttendance} showToast={showToast} />}
        {view === "ranking" && <RankingView ranking={getRanking()} />}
        {view === "admin" && <AdminView adminAuth={adminAuth} setAdminAuth={setAdminAuth} students={students} grades={grades} saveGrades={saveGrades} attendance={attendance} saveAttendance={saveAttendance} saveStudents={saveStudents} showToast={showToast} getRanking={getRanking} />}
      </main>

      <footer style={s.footer}>
        <p>{COURSE_NAME} &middot; {YEAR} &middot; Ing. Diaz Ayrton</p>
      </footer>
    </div>
  );
}

// HOME
function HomeView({ setView, students, todayCode }) {
  const today = new Date();
  const dayNames = ["Domingo","Lunes","Martes","Miercoles","Jueves","Viernes","Sabado"];
  const isClass = isClassDay(today);

  return (
    <div>
      <div style={s.hero}>
        <p style={s.heroLabel}>Plataforma de cursada</p>
        <h2 style={s.heroTitle}>Asistencia y seguimiento academico</h2>
        <div style={s.statsRow}>
          <Stat value={students.length} label="Alumnos" />
          <Stat value={dayNames[today.getDay()]} label={today.toLocaleDateString("es-AR")} />
          <Stat value={isClass ? "Si" : "No"} label={isClass ? "Dia de clase" : "Sin clase hoy"} accent={isClass ? "var(--ok)" : "var(--err)"} />
        </div>
      </div>

      {isClass && (
        <div style={s.codeCard}>
          <p style={{ margin: 0, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: "#999" }}>Codigo del dia</p>
          <p style={s.bigCode}>{todayCode}</p>
          <p style={{ margin: 0, color: "#aaa", fontSize: 13 }}>Comparti este codigo con tus alumnos</p>
        </div>
      )}

      <div style={s.grid3}>
        {[
          ["register", "Registrarse", "Crea tu cuenta con tu DNI"],
          ["checkin", "Marcar asistencia", "Ingresa tu DNI y el codigo"],
          ["ranking", "Ver ranking", "Clasificacion general"],
        ].map(([v, title, desc]) => (
          <button key={v} onClick={() => setView(v)} style={s.actionCard}>
            <strong style={{ color: "#1a1a1a", fontSize: 15 }}>{title}</strong>
            <span style={{ color: "#999", fontSize: 13 }}>{desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({ value, label, accent }) {
  return (
    <div style={s.statCard}>
      <span style={{ ...s.statNum, color: accent || "var(--accent)" }}>{value}</span>
      <span style={s.statLabel}>{label}</span>
    </div>
  );
}

// REGISTER
function RegisterView({ students, saveStudents, showToast }) {
  const [name, setName] = useState("");
  const [dni, setDni] = useState("");

  const handleRegister = async () => {
    if (!name.trim() || !dni.trim()) return showToast("Completa nombre y DNI", "error");
    if (!/^\d{7,8}$/.test(dni)) return showToast("El DNI debe tener 7 u 8 digitos", "error");
    if (students.find(s => s.dni === dni)) return showToast("Este DNI ya esta registrado", "warning");
    const newStudent = { id: Date.now().toString(), name: name.trim(), dni, createdAt: new Date().toISOString() };
    await saveStudents([...students, newStudent]);
    setName(""); setDni("");
    showToast(`${newStudent.name} registrado/a exitosamente`);
  };

  return (
    <div style={s.card}>
      <h2 style={s.cardTitle}>Registro de alumno</h2>
      <p style={s.cardSub}>Registrate una sola vez al inicio de la cursada</p>
      <div style={s.field}>
        <label style={s.label}>Nombre completo</label>
        <input style={s.input} value={name} onChange={e => setName(e.target.value)} placeholder="Maria Garcia" />
      </div>
      <div style={s.field}>
        <label style={s.label}>DNI (sin puntos)</label>
        <input style={s.input} value={dni} onChange={e => setDni(e.target.value.replace(/\D/g, ""))} placeholder="42123456" maxLength={8} />
      </div>
      <button onClick={handleRegister} style={s.btn}>Registrarme</button>
      <p style={s.hint}>{students.length} alumnos registrados</p>
    </div>
  );
}

// CHECK-IN
function CheckInView({ students, attendance, saveAttendance, showToast }) {
  const [dni, setDni] = useState("");
  const [code, setCode] = useState("");
  const today = getDateStr(new Date());
  const todayCode = getTodayCode();
  const isClass = isClassDay(new Date());

  const handleCheckIn = async () => {
    if (!isClass) return showToast("Hoy no es dia de clase", "error");
    if (!dni.trim() || !code.trim()) return showToast("Completa DNI y codigo", "error");
    const student = students.find(s => s.dni === dni);
    if (!student) return showToast("DNI no registrado", "error");
    if (code !== todayCode) return showToast("Codigo incorrecto", "error");
    const todayList = attendance[today] || [];
    if (todayList.includes(dni)) return showToast(`${student.name}, ya registraste asistencia hoy`, "warning");
    const updated = { ...attendance, [today]: [...todayList, dni] };
    await saveAttendance(updated);
    setDni(""); setCode("");
    showToast(`Presente: ${student.name}`);
  };

  const presentToday = (attendance[today] || []).length;

  return (
    <div style={s.card}>
      <h2 style={s.cardTitle}>Registrar asistencia</h2>
      {!isClass ? (
        <div style={{ textAlign: "center", padding: "40px 0" }}>
          <p style={{ color: "#e67e22", fontSize: 15, fontWeight: 500 }}>Hoy no es dia de clase</p>
          <p style={{ color: "#999", fontSize: 13 }}>La asistencia se registra los Lunes y Miercoles</p>
        </div>
      ) : (
        <>
          <p style={s.cardSub}>Ingresa tu DNI y el codigo que te da el docente</p>
          <div style={s.field}>
            <label style={s.label}>DNI</label>
            <input style={s.input} value={dni} onChange={e => setDni(e.target.value.replace(/\D/g, ""))} placeholder="42123456" maxLength={8} />
          </div>
          <div style={s.field}>
            <label style={s.label}>Codigo del dia</label>
            <input style={s.input} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} placeholder="4 digitos" maxLength={4} />
          </div>
          <button onClick={handleCheckIn} style={s.btn}>Registrar</button>
          <p style={s.hint}>Presentes hoy: {presentToday}</p>
        </>
      )}
    </div>
  );
}

// RANKING
function RankingView({ ranking }) {
  return (
    <div>
      <h2 style={{ ...s.cardTitle, textAlign: "center", marginBottom: 28 }}>Ranking general</h2>
      {ranking.length === 0 ? (
        <p style={{ textAlign: "center", color: "#999" }}>No hay alumnos registrados</p>
      ) : (
        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>#</th>
                <th style={{ ...s.th, textAlign: "left" }}>Alumno</th>
                <th style={s.th}>Asist.</th>
                <th style={s.th}>Part.</th>
                <th style={s.th}>TPs</th>
                <th style={s.th}>Parc.</th>
                <th style={s.th}>Proy.</th>
                <th style={s.th}>Nota</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((r, i) => (
                <tr key={r.dni} style={i < 3 ? { background: "#f8f8f6" } : {}}>
                  <td style={{ ...s.td, fontWeight: 600, color: i < 3 ? "var(--accent)" : "#999" }}>{i + 1}</td>
                  <td style={{ ...s.td, textAlign: "left" }}>
                    <span style={{ fontWeight: i < 3 ? 600 : 400 }}>{r.name}</span>
                    <span style={{ display: "block", fontSize: 11, color: "#bbb" }}>{r.dni}</span>
                  </td>
                  <td style={s.td}>
                    <span style={{ color: r.attPct >= 80 ? "var(--ok)" : r.attPct >= 60 ? "#e67e22" : "var(--err)", fontWeight: 500 }}>
                      {r.attPct}%
                    </span>
                    <span style={{ display: "block", fontSize: 10, color: "#ccc" }}>{r.att}/{r.totalClasses}</span>
                  </td>
                  <td style={s.td}>{r.participation}/10</td>
                  <td style={s.td}>{r.tpAvg || "\u2014"}</td>
                  <td style={s.td}>{r.examAvg || "\u2014"}</td>
                  <td style={s.td}>{r.projAvg || "\u2014"}</td>
                  <td style={{ ...s.td, fontWeight: 700, fontSize: 16, color: "var(--accent)" }}>{r.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p style={s.hint}>
        Ponderacion: Asistencia 15% &middot; Participacion 10% &middot; TPs 30% &middot; Parciales 25% &middot; Proyectos 20%
      </p>
    </div>
  );
}

// ADMIN
function AdminView({ adminAuth, setAdminAuth, students, grades, saveGrades, attendance, saveAttendance, saveStudents, showToast, getRanking }) {
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState("codes");
  const [selDni, setSelDni] = useState("");

  if (!adminAuth) {
    return (
      <div style={s.card}>
        <h2 style={s.cardTitle}>Administracion</h2>
        <p style={s.cardSub}>Ingresa el PIN de docente</p>
        <div style={s.field}>
          <input style={s.input} type="password" value={pin} onChange={e => setPin(e.target.value)} placeholder="PIN" maxLength={6} onKeyDown={e => { if (e.key === "Enter") { if (pin === ADMIN_PIN) setAdminAuth(true); else showToast("PIN incorrecto","error"); }}} />
        </div>
        <button onClick={() => { if (pin === ADMIN_PIN) setAdminAuth(true); else showToast("PIN incorrecto","error"); }} style={s.btn}>Ingresar</button>
      </div>
    );
  }

  const todayCode = getTodayCode();
  const today = getDateStr(new Date());
  const presentToday = (attendance[today] || []).length;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ ...s.cardTitle, margin: 0 }}>Panel admin</h2>
        <button onClick={() => setAdminAuth(false)} style={{ ...s.navBtn, fontSize: 12 }}>Salir</button>
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 24, flexWrap: "wrap" }}>
        {[["codes","Codigos"],["participation","Participacion"],["grades","Notas"],["students","Alumnos"],["attendance","Asistencia"]].map(([t,l]) => (
          <button key={t} onClick={() => setTab(t)} style={{ ...s.navBtn, ...(tab === t ? s.navBtnActive : {}), fontSize: 13 }}>{l}</button>
        ))}
      </div>

      {tab === "codes" && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Codigo del dia</h3>
          {todayCode ? (
            <div style={{ textAlign: "center" }}>
              <p style={s.bigCode}>{todayCode}</p>
              <p style={{ color: "#999" }}>Presentes: <strong style={{ color: "var(--accent)" }}>{presentToday}</strong> / {students.length}</p>
              <div style={{ marginTop: 20, textAlign: "left" }}>
                <p style={{ color: "#999", fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Presentes hoy:</p>
                {(attendance[today] || []).map(dni => {
                  const st = students.find(s => s.dni === dni);
                  return <p key={dni} style={{ color: "#1a1a1a", fontSize: 13, margin: "4px 0" }}>{st?.name || dni}</p>;
                })}
                {presentToday === 0 && <p style={{ color: "#ccc", fontSize: 13 }}>Sin registros</p>}
              </div>
            </div>
          ) : (
            <p style={{ color: "#e67e22", textAlign: "center" }}>Hoy no es dia de clase</p>
          )}

          <div style={{ marginTop: 28, borderTop: "1px solid #eee", paddingTop: 20 }}>
            <p style={{ color: "#999", fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Proximos codigos:</p>
            {(() => {
              const codes = [];
              let d = new Date();
              while (codes.length < 5) {
                d.setDate(d.getDate() + 1);
                if (isClassDay(d)) {
                  const ds = getDateStr(new Date(d));
                  codes.push({ date: ds, code: generateDailyCode(ds), day: d.getDay() === 1 ? "Lun" : "Mie" });
                }
              }
              return codes.map(c => (
                <div key={c.date} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #f5f5f3" }}>
                  <span style={{ color: "#999", fontSize: 13 }}>{c.day} {c.date}</span>
                  <span style={{ color: "var(--accent)", fontWeight: 600, fontFamily: "var(--mono)", fontSize: 14 }}>{c.code}</span>
                </div>
              ));
            })()}
          </div>
        </div>
      )}

      {tab === "participation" && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Participacion en clase</h3>
          <p style={{ color: "#999", fontSize: 12, marginBottom: 20 }}>Suma o resta puntos de participacion por alumno (0-10)</p>
          {students.length === 0 ? <p style={{ color: "#ccc" }}>Sin alumnos</p> : (
            <div>
              {students.map(st => {
                const current = grades[st.dni]?.participation || 0;
                const update = async (delta) => {
                  const next = Math.max(0, Math.min(10, current + delta));
                  const updated = { ...grades, [st.dni]: { ...(grades[st.dni] || {}), participation: next } };
                  await saveGrades(updated);
                };
                return (
                  <div key={st.dni} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #f5f5f3" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ color: "#1a1a1a", margin: 0, fontWeight: 500, fontSize: 14 }}>{st.name}</p>
                      <p style={{ color: "#bbb", margin: 0, fontSize: 11 }}>{st.dni}</p>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <button onClick={() => update(-1)} style={s.counterBtn} disabled={current <= 0}>&minus;</button>
                      <span style={{ fontFamily: "var(--mono)", fontSize: 18, fontWeight: 700, color: "var(--accent)", minWidth: 28, textAlign: "center" }}>{current}</span>
                      <button onClick={() => update(1)} style={s.counterBtn} disabled={current >= 10}>+</button>
                      <span style={{ color: "#ccc", fontSize: 11, width: 20 }}>/10</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "grades" && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Cargar notas</h3>
          <div style={s.field}>
            <label style={s.label}>Alumno</label>
            <select style={s.input} value={selDni} onChange={e => setSelDni(e.target.value)}>
              <option value="">Seleccionar alumno</option>
              {students.map(st => <option key={st.dni} value={st.dni}>{st.name} ({st.dni})</option>)}
            </select>
          </div>
          {selDni && (
            <div style={{ marginTop: 20 }}>
              <GradeInput label="Participacion (0-10)" field="participation" dni={selDni} grades={grades} saveGrades={saveGrades} showToast={showToast} max={10} />
              <p style={s.gradeSection}>Trabajos Practicos (0-100)</p>
              {TP_LIST.map(tp => <GradeInput key={tp} label={tp} field={tp} dni={selDni} grades={grades} saveGrades={saveGrades} showToast={showToast} max={100} />)}
              <p style={s.gradeSection}>Parciales (0-10)</p>
              {EXAM_LIST.map(e => <GradeInput key={e} label={e} field={e} dni={selDni} grades={grades} saveGrades={saveGrades} showToast={showToast} max={10} />)}
              <p style={s.gradeSection}>Proyectos (0-100)</p>
              {PROJECT_LIST.map(p => <GradeInput key={p} label={p} field={p} dni={selDni} grades={grades} saveGrades={saveGrades} showToast={showToast} max={100} />)}
            </div>
          )}
        </div>
      )}

      {tab === "students" && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Alumnos registrados ({students.length})</h3>
          {students.length === 0 ? <p style={{ color: "#ccc" }}>Sin alumnos</p> : (
            <div>
              {students.map(st => (
                <div key={st.dni} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #f5f5f3" }}>
                  <div>
                    <p style={{ color: "#1a1a1a", margin: 0, fontWeight: 500, fontSize: 14 }}>{st.name}</p>
                    <p style={{ color: "#bbb", margin: 0, fontSize: 12 }}>{st.dni} &middot; {new Date(st.createdAt).toLocaleDateString("es-AR")}</p>
                  </div>
                  <button onClick={async () => {
                    if (confirm(`Eliminar a ${st.name}?`)) {
                      await saveStudents(students.filter(x => x.dni !== st.dni));
                      showToast(`${st.name} eliminado`);
                    }
                  }} style={s.deleteBtn}>&times;</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "attendance" && (
        <div style={s.card}>
          <h3 style={s.sectionTitle}>Historial de asistencia</h3>
          {Object.keys(attendance).sort().reverse().slice(0, 20).map(date => {
            const list = attendance[date] || [];
            return (
              <div key={date} style={{ padding: "10px 0", borderBottom: "1px solid #f5f5f3" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#1a1a1a", fontWeight: 500, fontSize: 13 }}>{date}</span>
                  <span style={{ color: "var(--accent)", fontSize: 13 }}>{list.length} presente{list.length !== 1 ? "s" : ""}</span>
                </div>
                <p style={{ color: "#bbb", fontSize: 11, margin: "4px 0 0" }}>
                  {list.map(dni => students.find(st => st.dni === dni)?.name || dni).join(", ") || "Sin registros"}
                </p>
              </div>
            );
          })}
          {Object.keys(attendance).length === 0 && <p style={{ color: "#ccc" }}>Sin datos</p>}
        </div>
      )}
    </div>
  );
}

function GradeInput({ label, field, dni, grades, saveGrades, showToast, max }) {
  const val = grades[dni]?.[field] ?? "";
  const [v, setV] = useState(val.toString());

  useEffect(() => { setV((grades[dni]?.[field] ?? "").toString()); }, [dni, grades, field]);

  const save = async () => {
    const num = parseFloat(v);
    if (v !== "" && (isNaN(num) || num < 0 || num > max)) return showToast(`${label}: valor entre 0 y ${max}`, "error");
    const updated = { ...grades, [dni]: { ...(grades[dni] || {}), [field]: v === "" ? null : num } };
    await saveGrades(updated);
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
      <label style={{ color: "#999", fontSize: 12, width: 150, flexShrink: 0 }}>{label}</label>
      <input style={{ ...s.input, margin: 0, padding: "6px 10px", fontSize: 13, width: 72 }} value={v} onChange={e => setV(e.target.value)} onBlur={save} placeholder="\u2014" />
      <span style={{ color: "#ccc", fontSize: 11 }}>/{max}</span>
    </div>
  );
}

// STYLES
const s = {
  app: {
    minHeight: "100vh",
    background: "var(--bg)",
    color: "var(--text)",
    fontFamily: "var(--font)",
  },
  loadingScreen: {
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    minHeight: "100vh", background: "var(--bg)",
  },
  spinner: {
    width: 32, height: 32,
    border: "2px solid #eee", borderTop: "2px solid var(--accent)",
    borderRadius: "50%", animation: "spin 0.8s linear infinite",
  },
  header: {
    background: "#fff",
    borderBottom: "1px solid #eee",
    padding: "20px 0",
    position: "sticky", top: 0, zIndex: 100,
  },
  headerInner: { maxWidth: 860, margin: "0 auto", padding: "0 24px" },
  headerTitle: {
    margin: 0, fontSize: 20, fontWeight: 700, color: "#1a1a1a",
    fontFamily: "var(--display)", letterSpacing: -0.5,
  },
  headerSub: { margin: "2px 0 0", fontSize: 12, color: "#bbb", letterSpacing: 0.2 },
  nav: { display: "flex", gap: 4, marginTop: 16, flexWrap: "wrap" },
  navBtn: {
    background: "transparent", color: "#999",
    border: "1px solid #eee", borderRadius: 6,
    padding: "6px 16px", cursor: "pointer",
    fontSize: 13, fontWeight: 500, fontFamily: "var(--font)",
    transition: "all 0.15s",
  },
  navBtnActive: {
    background: "#1a1a1a", color: "#fff", borderColor: "#1a1a1a",
  },
  main: { maxWidth: 860, margin: "0 auto", padding: "32px 24px" },
  footer: {
    textAlign: "center", padding: "32px 24px",
    color: "#ccc", fontSize: 12, letterSpacing: 0.2,
    borderTop: "1px solid #f0f0ee",
    marginTop: 48,
  },
  toast: {
    position: "fixed", top: 24, left: "50%", transform: "translateX(-50%)",
    color: "#fff", padding: "10px 28px", borderRadius: 8,
    fontSize: 13, fontWeight: 500, fontFamily: "var(--font)",
    zIndex: 999, boxShadow: "0 4px 24px rgba(0,0,0,0.12)",
    animation: "slideDown 0.25s ease",
  },

  // Home
  hero: {
    background: "#fff", borderRadius: 12, padding: "36px 28px",
    marginBottom: 20, border: "1px solid #f0f0ee",
  },
  heroLabel: {
    margin: "0 0 4px", fontSize: 11, letterSpacing: 2,
    textTransform: "uppercase", color: "#bbb", fontWeight: 600,
  },
  heroTitle: {
    margin: "0 0 24px", fontSize: 22, fontWeight: 700, color: "#1a1a1a",
    fontFamily: "var(--display)", lineHeight: 1.3,
  },
  statsRow: { display: "flex", gap: 12, flexWrap: "wrap" },
  statCard: {
    flex: "1 1 140px", background: "var(--bg)", borderRadius: 10,
    padding: 16, textAlign: "center", border: "1px solid #f0f0ee",
  },
  statNum: { display: "block", fontSize: 22, fontWeight: 700, color: "var(--accent)" },
  statLabel: { display: "block", fontSize: 11, color: "#bbb", marginTop: 4, letterSpacing: 0.3 },

  codeCard: {
    background: "#fff", border: "1px solid #f0f0ee",
    borderRadius: 12, padding: 28, textAlign: "center", marginBottom: 20,
  },
  bigCode: {
    fontSize: 48, fontWeight: 800, color: "#1a1a1a",
    margin: "12px 0", fontFamily: "var(--mono)", letterSpacing: 10,
  },

  grid3: {
    display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12,
  },
  actionCard: {
    background: "#fff", border: "1px solid #f0f0ee", borderRadius: 10,
    padding: "20px 16px", textAlign: "center", cursor: "pointer",
    display: "flex", flexDirection: "column", gap: 6,
    transition: "border-color 0.15s", fontFamily: "var(--font)",
  },

  // Forms
  card: {
    background: "#fff", borderRadius: 12, padding: 32,
    maxWidth: 480, margin: "0 auto", border: "1px solid #f0f0ee",
  },
  cardTitle: {
    margin: "0 0 6px", fontSize: 20, fontWeight: 700, color: "#1a1a1a",
    fontFamily: "var(--display)",
  },
  cardSub: { color: "#bbb", margin: "0 0 24px", fontSize: 13 },
  sectionTitle: { color: "#1a1a1a", marginTop: 0, marginBottom: 16, fontSize: 16, fontWeight: 600 },
  field: { marginBottom: 18 },
  label: {
    display: "block", fontSize: 12, fontWeight: 600,
    color: "#999", marginBottom: 6, letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  input: {
    width: "100%", padding: "10px 14px",
    background: "#fafaf8", border: "1px solid #eee", borderRadius: 8,
    color: "#1a1a1a", fontSize: 14, outline: "none", boxSizing: "border-box",
    fontFamily: "var(--font)", transition: "border-color 0.15s",
  },
  btn: {
    width: "100%", padding: "12px",
    background: "#1a1a1a", color: "#fff", border: "none", borderRadius: 8,
    fontSize: 14, fontWeight: 600, cursor: "pointer",
    fontFamily: "var(--font)", transition: "opacity 0.15s",
    letterSpacing: 0.3,
  },
  hint: {
    color: "#ccc", fontSize: 12, textAlign: "center", marginTop: 16,
  },
  deleteBtn: {
    background: "transparent", color: "#ccc", border: "1px solid #eee",
    borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 16,
    lineHeight: 1, transition: "color 0.15s",
  },
  counterBtn: {
    width: 32, height: 32,
    background: "#fafaf8", border: "1px solid #eee", borderRadius: 8,
    fontSize: 18, fontWeight: 600, color: "#1a1a1a",
    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
    fontFamily: "var(--font)", transition: "all 0.15s", lineHeight: 1,
  },
  gradeSection: {
    color: "#999", fontWeight: 600, margin: "20px 0 8px", fontSize: 12,
    letterSpacing: 0.3, textTransform: "uppercase",
  },

  // Table
  tableWrap: { overflowX: "auto", borderRadius: 10, border: "1px solid #f0f0ee", background: "#fff" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: {
    background: "#fafaf8", color: "#999", padding: "12px 10px",
    textAlign: "center", fontWeight: 600, fontSize: 10,
    textTransform: "uppercase", letterSpacing: 0.8,
    borderBottom: "1px solid #eee",
  },
  td: {
    padding: "12px 10px", textAlign: "center",
    borderBottom: "1px solid #f5f5f3", color: "#1a1a1a",
  },
};
