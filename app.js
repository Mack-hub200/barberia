  // ===== UTILS =====
  function toLocalISODate(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  function escapeHtml(str) {
    if (str == null || str === "") return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function formatMoney(n) {
    const num = Number(n || 0);
    const abs = Math.abs(num).toLocaleString("es-AR");
    return (num < 0 ? "-$" : "$") + abs;
  }
  function parseMonto(v) {
    let s = String(v ?? "").trim();
    if (!s) return 0;
    s = s.replace(/[^\d.,-]/g, "");
    if (!s) return 0;
    if (s.includes(",") && s.includes(".")) {
      s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (s.includes(",")) {
      s = s.replace(",", ".");
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, "");
    }
    return parseFloat(s) || 0;
  }
  let _idSeq = 0;
  function genId() {
    _idSeq = (_idSeq + 1) % 1000;
    return Date.now() * 1000 + _idSeq;
  }
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, data, previo) {
    try { localStorage.setItem(key, JSON.stringify(data)); encolarCambios(key, data, previo); return true; }
    catch (e) {
      alert(e.name === "QuotaExceededError" ? "Sin espacio de almacenamiento. Exportá un respaldo y borrá datos viejos." : "No se pudieron guardar los datos.");
      return false;
    }
  }

  const MESES = ["ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO","JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"];
  const MESES_CORTOS = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const DIAS = ["DOMINGO","LUNES","MARTES","MIÉRCOLES","JUEVES","VIERNES","SÁBADO"];
  const DIAS_CORTOS = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];

  function formatFecha(iso) {
    if (!iso) return "";
    const p = String(iso).split("-");
    if (p.length !== 3) return escapeHtml(iso);
    const [y, m, d] = p.map(Number);
    if (!y || !m || !d || m < 1 || m > 12) return escapeHtml(iso);
    return `${d} ${MESES_CORTOS[m - 1]} ${y}`;
  }
  function phoneForLinks(tel) {
    let t = (tel || "").replace(/\D/g, "");
    if (!t) return null;
    if (t.startsWith("549") && t.length >= 10) return t;
    if (t.startsWith("54") && t.length >= 9) return "549" + t.slice(2);
    return "549" + t;
  }
  function getEfectivo(i) {
    if (typeof i.montoEfectivo === "number") return i.montoEfectivo;
    if (i.metodo === "Efectivo" || i.metodo === "Mixto" || !i.metodo) return i.monto;
    return 0;
  }
  function getNoEfectivo(i) {
    if (typeof i.montoNoEfectivo === "number") return i.montoNoEfectivo;
    if (i.metodo === "Efectivo" || i.metodo === "Mixto" || !i.metodo) return 0;
    return i.monto;
  }
  function validarFechaNoFutura(iso) {
    if (iso > toLocalISODate()) { alert("La fecha no puede ser futura"); return false; }
    return true;
  }
  function actualizarMaxFechas() {
    const hoy = toLocalISODate();
    ["ingreso-fecha", "gasto-fecha"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.max = hoy;
    });
  }

  // ===== TOAST =====
  function toast(msg) {
    const cont = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    cont.appendChild(el);
    setTimeout(() => el.classList.add("show"), 10);
    setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 300); }, 2500);
  }

  // ===== MODAL =====
  function abrirModal(html) {
    document.getElementById("modal-content").innerHTML = html;
    document.getElementById("modal-overlay").classList.remove("hidden");
  }
  function cerrarModal(e) {
    if (e && e.target.id !== "modal-overlay") return;
    document.getElementById("modal-overlay").classList.add("hidden");
  }

  // ===== ESTADO =====

  let ingresos = loadJSON("barberia_ingresos", []);
  let gastos   = loadJSON("barberia_gastos", []);
  let clientes = loadJSON("barberia_clientes", []);
  let cierres  = loadJSON("barberia_cierres", []);
  let servicios = loadJSON("barberia_servicios", [
    { nombre: "Corte", precio: 7000 },
    { nombre: "Barba", precio: 4000 },
    { nombre: "Combo", precio: 10000 }
  ]);

  let mesActual = new Date(); mesActual.setDate(1); mesActual.setHours(12, 0, 0, 0);
  let mesResumenActual = new Date(); mesResumenActual.setDate(1); mesResumenActual.setHours(12, 0, 0, 0);

  let editandoIngresoId = null;
  let editandoGastoId = null;
  let editandoClienteId = null;
  let mesAntesDeEditarGasto = null;
  let mostrarTodosIngresos = false;
  let filtroActual = "hoy";

  const LAST_BACKUP_KEY = "barberia_last_backup";

  // ===== LOGIN (Supabase Auth) =====
  const SB_URL = "https://okfltvjhfotxtudeommx.supabase.co";
  const SB_KEY = "sb_publishable_V4CaB3PjsqXQKK07xr3UGw_ljAZxUNY"; // clave publicable: es pública; la protección real son las políticas RLS
  const sb = window.supabase.createClient(SB_URL, SB_KEY);
  const SESION_KEY = "barberia_sesion";
  function sesionValida() { try { return Number(localStorage.getItem(SESION_KEY)) > Date.now(); } catch (e) { return false; } }
  function prepararLogin() {
    document.getElementById("login-sub").textContent = "Ingresá con tu cuenta";
    document.getElementById("login-btn").textContent = "Entrar";
  }
  async function intentarLogin() {
    const err = document.getElementById("login-error");
    const btn = document.getElementById("login-btn");
    err.textContent = "";
    btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({
      email: document.getElementById("email-input").value.trim(),
      password: document.getElementById("password-input").value
    });
    btn.disabled = false;
    if (error) { err.textContent = "Email o contraseña incorrectos"; return; }
    document.getElementById("password-input").value = "";
    try { localStorage.setItem(SESION_KEY, String(Date.now() + 30 * 24 * 60 * 60 * 1000)); } catch (e) {}
    entrarApp();
  }
  function bloquear() {
    try { localStorage.removeItem(SESION_KEY); } catch (e) {}
    sincIniciado = false;
    try { sb.removeAllChannels(); } catch (e) {}
    document.documentElement.classList.remove("sesion-activa");
    document.getElementById("app").classList.add("hidden");
    document.getElementById("login-screen").classList.remove("hidden");
    prepararLogin();
  }
  function entrarApp() {
    document.documentElement.classList.add("sesion-activa");
    document.getElementById("login-screen").classList.add("hidden");
    document.getElementById("app").classList.remove("hidden");
    actualizarMaxFechas();
    initFechaCarga();
    initFechaGasto();
    renderChipsServicios();
    poblarSelectClientes();
    actualizarTodo();
    iniciarSync();
  }
  function cerrarSesion() {
    if (!confirm("¿Cerrar sesión?")) return;
    sb.auth.signOut();
    try { localStorage.removeItem("barberia_sesion"); } catch (e) {}
    document.documentElement.classList.remove("sesion-activa");
    document.getElementById("app").classList.add("hidden");
    document.getElementById("login-screen").classList.remove("hidden");
    document.getElementById("password-input").value = "";
    document.getElementById("login-error").textContent = "";
    prepararLogin();
  }
  document.getElementById("login-form").addEventListener("submit", e => { e.preventDefault(); intentarLogin(); });
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") bloquear(); });
  sb.auth.getSession().then(({ data, error }) => {
    if (data.session || (error && sesionValida())) entrarApp(); else bloquear();
  });

  // ===== NAV =====
  function mostrarPagina(nombre) {
    const currentPage = document.querySelector(".page:not(.hidden)");
    const currentName = currentPage ? currentPage.id.replace("page-", "") : "";
    if (currentName === nombre) return;
    if (editandoIngresoId || editandoGastoId) {
      if (!confirm("Hay una edición sin guardar. ¿Descartarla?")) return;
      if (editandoIngresoId) cancelarEdicionIngreso();
      if (editandoGastoId) cancelarEdicionGasto();
    }
    actualizarMaxFechas();
    document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
    document.getElementById("page-" + nombre).classList.remove("hidden");
    document.querySelectorAll(".bottom-nav button").forEach(b => b.classList.remove("active"));
    const navBtn = document.getElementById("nav-" + nombre);
    if (navBtn) navBtn.classList.add("active");
    if (nombre === "resumen") actualizarResumen();
    if (nombre === "clientes") filtrarClientes(filtroActual);
    if (nombre === "gastos") actualizarGastosMes();
    if (nombre === "caja") { actualizarCaja(); actualizarAvisoBackup(); }
  }

  // ===== FECHAS CARGA =====
  function initFechaCarga() {
    const el = document.getElementById("ingreso-fecha");
    if (!el.value) el.value = toLocalISODate();
    actualizarLabelFecha();
  }
  function setFechaCarga(tipo) {
    const hoy = new Date();
    let fecha;
    if (tipo === "hoy") {
      fecha = hoy;
      document.getElementById("chip-hoy").classList.add("active");
      document.getElementById("chip-ayer").classList.remove("active");
    } else {
      fecha = new Date(hoy); fecha.setDate(fecha.getDate() - 1);
      document.getElementById("chip-ayer").classList.add("active");
      document.getElementById("chip-hoy").classList.remove("active");
    }
    document.getElementById("ingreso-fecha").value = toLocalISODate(fecha);
  }
  function onFechaManual() {
    document.getElementById("chip-hoy").classList.remove("active");
    document.getElementById("chip-ayer").classList.remove("active");
  }
  function actualizarLabelFecha() {
    const a = new Date();
    document.getElementById("caja-fecha-label").textContent = `${DIAS[a.getDay()]} ${a.getDate()} DE ${MESES[a.getMonth()]}`;
  }
  function initFechaGasto() {
    const el = document.getElementById("gasto-fecha");
    if (!el.value) el.value = toLocalISODate();
  }
  function setFechaGasto(tipo) {
    const hoy = new Date();
    let fecha;
    if (tipo === "hoy") {
      fecha = hoy;
      document.getElementById("chip-gasto-hoy").classList.add("active");
      document.getElementById("chip-gasto-ayer").classList.remove("active");
    } else {
      fecha = new Date(hoy); fecha.setDate(fecha.getDate() - 1);
      document.getElementById("chip-gasto-ayer").classList.add("active");
      document.getElementById("chip-gasto-hoy").classList.remove("active");
    }
    document.getElementById("gasto-fecha").value = toLocalISODate(fecha);
  }
  function onFechaGastoManual() {
    document.getElementById("chip-gasto-hoy").classList.remove("active");
    document.getElementById("chip-gasto-ayer").classList.remove("active");
  }

  // ===== SERVICIOS =====
  function renderChipsServicios() {
    const cont = document.getElementById("chips-servicios");
    if (!cont) return;
    if (servicios.length === 0) { cont.innerHTML = ""; return; }
    cont.innerHTML = servicios.map((s, i) =>
      `<button type="button" class="chip-servicio" data-click="usarServicio" data-arg="${Number(i)}">${escapeHtml(s.nombre)} · ${formatMoney(s.precio)}</button>`
    ).join("");
  }
  function usarServicio(i) {
    const s = servicios[i];
    if (!s) return;
    const montoEl = document.getElementById("ingreso-monto");
    const cortesEl = document.getElementById("ingreso-cortes");
    const notasEl = document.getElementById("ingreso-notas");
    montoEl.value = parseMonto(montoEl.value) + s.precio;
    cortesEl.value = (parseInt(cortesEl.value) || 0) + 1;
    notasEl.value = (notasEl.value ? notasEl.value + " + " : "") + s.nombre;
    toast(`+${s.nombre} ${formatMoney(s.precio)}`);
  }
  function abrirConfigServicios() {
    let html = `<h3>Servicios rápidos</h3>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:14px">
        Configurá los servicios que aparecen como botones al cargar un ingreso. Cada click suma al monto y cuenta 1 corte.
      </p>`;
    servicios.forEach((s, i) => {
      html += `<div style="display:flex;gap:8px;margin-bottom:8px">
        <input type="text" class="servicio-nombre" value="${escapeHtml(s.nombre)}" placeholder="Nombre" style="margin:0;flex:1">
        <input type="text" class="servicio-precio" value="${escapeHtml(s.precio)}" placeholder="Precio" inputmode="decimal" style="margin:0;width:110px">
      </div>`;
    });
    html += `<div style="display:flex;gap:8px;margin-bottom:8px">
      <input type="text" class="servicio-nombre" placeholder="Nuevo servicio" style="margin:0;flex:1">
      <input type="text" class="servicio-precio" placeholder="Precio" inputmode="decimal" style="margin:0;width:110px">
    </div>
    <button class="primary" data-click="guardarServicios" style="margin-top:14px">Guardar</button>
    <button class="secondary" data-click="cerrarModal" style="margin-top:8px">Cancelar</button>`;
    abrirModal(html);
  }
  function guardarServicios() {
    const nombres = document.querySelectorAll(".servicio-nombre");
    const precios = document.querySelectorAll(".servicio-precio");
    const nuevos = [];
    for (let i = 0; i < nombres.length; i++) {
      const n = nombres[i].value.trim();
      const p = parseMonto(precios[i].value);
      if (n && p > 0) nuevos.push({ nombre: n, precio: p });
    }
    if (!saveJSON("barberia_servicios", nuevos)) return;
    servicios = nuevos;
    renderChipsServicios();
    cerrarModal();
    toast("Servicios actualizados");
  }

  // ===== CLIENTES SELECT =====
  function poblarSelectClientes() {
    const sel = document.getElementById("ingreso-cliente");
    if (!sel) return;
    const current = sel.value;
    const ordenados = [...clientes].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
    sel.innerHTML = `<option value="">— Sin cliente —</option>` +
      ordenados.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml((c.nombre || "") + " " + (c.apellido || ""))}</option>`).join("");
    if ([...sel.options].some(o => o.value === current)) sel.value = current;
  }

  // ===== MIXTO =====
  function onMetodoChange() {
    const metodo = document.getElementById("ingreso-metodo").value;
    const row = document.getElementById("mixto-row");
    if (metodo === "Mixto") {
      row.classList.remove("hidden");
    } else {
      row.classList.add("hidden");
      document.getElementById("ingreso-mixto-efectivo").value = "";
    }
  }

  // ===== INGRESOS =====
  function guardarIngreso() {
    const monto = parseMonto(document.getElementById("ingreso-monto").value);
    if (monto <= 0) return alert("Ingresá un monto válido");
    const metodo = document.getElementById("ingreso-metodo").value;
    const fecha = document.getElementById("ingreso-fecha").value || toLocalISODate();
    if (!validarFechaNoFutura(fecha)) return;
    let montoEfectivo, montoNoEfectivo;
    if (metodo === "Efectivo") {
      montoEfectivo = monto; montoNoEfectivo = 0;
    } else if (metodo === "Mixto") {
      montoEfectivo = parseMonto(document.getElementById("ingreso-mixto-efectivo").value);
      if (montoEfectivo < 0) montoEfectivo = 0;
      if (montoEfectivo > monto) return alert("La parte en efectivo no puede superar el monto total");
      montoNoEfectivo = monto - montoEfectivo;
    } else {
      montoEfectivo = 0; montoNoEfectivo = monto;
    }
    const clienteIdVal = document.getElementById("ingreso-cliente").value;
    const data = {
      fecha, monto,
      cortes: parseInt(document.getElementById("ingreso-cortes").value) || 0,
      metodo, montoEfectivo, montoNoEfectivo,
      clienteId: clienteIdVal ? Number(clienteIdVal) : null,
      notas: document.getElementById("ingreso-notas").value
    };
    let nuevos;
    if (editandoIngresoId) {
      nuevos = ingresos.map(i => i.id === editandoIngresoId ? { ...i, ...data } : i);
    } else {
      nuevos = [...ingresos, { id: genId(), ...data }];
    }
    if (!saveJSON("barberia_ingresos", nuevos)) return;
    ingresos = nuevos;
    if (editandoIngresoId) {
      editandoIngresoId = null;
      document.getElementById("titulo-carga").textContent = "Cargar ingreso";
      document.getElementById("btn-guardar-ingreso").textContent = "Guardar ingreso";
      document.getElementById("btn-cancelar-ingreso").classList.add("hidden");
    }
    document.getElementById("ingreso-monto").value = "";
    document.getElementById("ingreso-cortes").value = "";
    document.getElementById("ingreso-notas").value = "";
    document.getElementById("ingreso-metodo").value = "Efectivo";
    document.getElementById("ingreso-cliente").value = "";
    document.getElementById("ingreso-mixto-efectivo").value = "";
    document.getElementById("mixto-row").classList.add("hidden");
    setFechaCarga("hoy");
    actualizarTodo();
    toast("Ingreso guardado");
  }
  function editarIngreso(id) {
    const i = ingresos.find(x => x.id === id);
    if (!i) return;
    editandoIngresoId = id;
    document.getElementById("ingreso-fecha").value = i.fecha;
    document.getElementById("ingreso-monto").value = i.monto;
    document.getElementById("ingreso-cortes").value = i.cortes || "";
    document.getElementById("ingreso-metodo").value = i.metodo || "Efectivo";
    if (i.metodo === "Mixto") {
      document.getElementById("mixto-row").classList.remove("hidden");
      document.getElementById("ingreso-mixto-efectivo").value = getEfectivo(i);
    } else {
      document.getElementById("mixto-row").classList.add("hidden");
      document.getElementById("ingreso-mixto-efectivo").value = "";
    }
    document.getElementById("ingreso-cliente").value = i.clienteId || "";
    document.getElementById("ingreso-notas").value = i.notas || "";
    document.getElementById("chip-hoy").classList.remove("active");
    document.getElementById("chip-ayer").classList.remove("active");
    document.getElementById("titulo-carga").textContent = "Editar ingreso";
    document.getElementById("btn-guardar-ingreso").textContent = "Guardar cambios";
    document.getElementById("btn-cancelar-ingreso").classList.remove("hidden");
    document.getElementById("ingreso-monto").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function cancelarEdicionIngreso() {
    editandoIngresoId = null;
    document.getElementById("ingreso-monto").value = "";
    document.getElementById("ingreso-cortes").value = "";
    document.getElementById("ingreso-notas").value = "";
    document.getElementById("ingreso-metodo").value = "Efectivo";
    document.getElementById("ingreso-cliente").value = "";
    document.getElementById("ingreso-mixto-efectivo").value = "";
    document.getElementById("mixto-row").classList.add("hidden");
    setFechaCarga("hoy");
    document.getElementById("titulo-carga").textContent = "Cargar ingreso";
    document.getElementById("btn-guardar-ingreso").textContent = "Guardar ingreso";
    document.getElementById("btn-cancelar-ingreso").classList.add("hidden");
  }
  function eliminarIngreso(id) {
    const i = ingresos.find(x => x.id === id);
    if (!i) return;
    if (!confirm(`¿Eliminar el ingreso de ${formatMoney(i.monto)} del ${formatFecha(i.fecha)}?`)) return;
    const nuevos = ingresos.filter(x => x.id !== id);
    if (!saveJSON("barberia_ingresos", nuevos)) return;
    ingresos = nuevos;
    if (editandoIngresoId === id) cancelarEdicionIngreso();
    actualizarTodo();
  }
  function toggleHistorialCaja() { mostrarTodosIngresos = !mostrarTodosIngresos; actualizarCaja(); }

  // ===== GASTOS =====
  function getRangoMes(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const inicio = `${y}-${m}-01`;
    const ultimo = new Date(y, date.getMonth() + 1, 0).getDate();
    const fin = `${y}-${m}-${String(ultimo).padStart(2, "0")}`;
    return { inicio, fin };
  }
  function cambiarMes(delta) { mesActual.setMonth(mesActual.getMonth() + delta); actualizarGastosMes(); }

  function actualizarGastosMes() {
    const { inicio, fin } = getRangoMes(mesActual);
    document.getElementById("mes-actual-label").textContent = MESES[mesActual.getMonth()] + " " + mesActual.getFullYear();
    document.getElementById("total-mes-label").textContent = "TOTAL DE " + MESES[mesActual.getMonth()];

    const gastosMes = gastos.filter(g => g.fecha >= inicio && g.fecha <= fin);
    const total = gastosMes.reduce((s, g) => s + g.monto, 0);
    document.getElementById("total-gastos-mes").textContent = formatMoney(total);
    document.getElementById("gastos-count").textContent = gastosMes.length + (gastosMes.length === 1 ? " gasto registrado" : " gastos registrados");

    const cats = { Alquiler: 0, Luz: 0, Gas: 0, Internet: 0, Productos: 0, Otros: 0 };
    gastosMes.forEach(g => { if (cats[g.categoria] !== undefined) cats[g.categoria] += g.monto; else cats.Otros += g.monto; });
    document.getElementById("cat-alquiler").textContent = formatMoney(cats.Alquiler);
    document.getElementById("cat-luz").textContent = formatMoney(cats.Luz);
    document.getElementById("cat-gas").textContent = formatMoney(cats.Gas);
    document.getElementById("cat-internet").textContent = formatMoney(cats.Internet);
    document.getElementById("cat-productos").textContent = formatMoney(cats.Productos);
    document.getElementById("cat-otros").textContent = formatMoney(cats.Otros);

    const listaGas = document.getElementById("lista-gastos");
    if (gastosMes.length === 0) {
      listaGas.innerHTML = `<div class="empty">No hay gastos este mes</div>`;
    } else {
      const ordenados = gastosMes.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
      listaGas.innerHTML = ordenados.map(g => `
        <div class="item">
          <div class="info">
            <div class="fecha">${formatFecha(g.fecha)} · ${escapeHtml(g.categoria)}${g.recurrente ? " · 🔁" : ""}</div>
            <div class="monto">${formatMoney(g.monto)}</div>
            ${g.notas ? `<div class="notas">${escapeHtml(g.notas)}</div>` : ""}
          </div>
          <div class="item-actions">
            <button class="btn-edit" data-click="editarGasto" data-arg="${Number(g.id)}" title="Editar" aria-label="Editar">✎</button>
            <button class="btn-delete" data-click="eliminarGasto" data-arg="${Number(g.id)}" title="Eliminar" aria-label="Eliminar">×</button>
          </div>
        </div>
      `).join("");
    }
    actualizarBannerRecurrentes();
  }

  function detectarRecurrentesFaltantes() {
    const { inicio, fin } = getRangoMes(mesActual);
    const gastosMes = gastos.filter(g => g.fecha >= inicio && g.fecha <= fin);
    const recurrentes = gastos.filter(g => g.recurrente === true);
    const vistos = new Set();
    const faltantes = [];
    recurrentes.forEach(r => {
      if (vistos.has(r.id)) return;
      vistos.add(r.id);
      const yaEsta = gastosMes.some(g =>
        g.fromRecurrenteId === r.id ||
        (g.categoria === r.categoria && g.monto === r.monto && (g.notas || "") === (r.notas || "") && !g.fromRecurrenteId)
      );
      if (!yaEsta) faltantes.push(r);
    });
    return faltantes;
  }

  function actualizarBannerRecurrentes() {
    const el = document.getElementById("banner-recurrentes");
    if (!el) return;
    const faltantes = detectarRecurrentesFaltantes();
    if (faltantes.length === 0) { el.classList.add("hidden"); return; }
    document.getElementById("banner-recurrentes-text").innerHTML =
      `🔁 <strong>${faltantes.length}</strong> gasto(s) recurrente(s) sin cargar este mes`;
    el.classList.remove("hidden");
  }

  function copiarGastosRecurrentes() {
    const faltantes = detectarRecurrentesFaltantes();
    if (faltantes.length === 0) return;
    if (!confirm(`¿Copiar ${faltantes.length} gasto(s) recurrente(s) a este mes?`)) return;
    const y = mesActual.getFullYear();
    const m = String(mesActual.getMonth() + 1).padStart(2, "0");
    const maxDay = new Date(y, mesActual.getMonth() + 1, 0).getDate();
    const nuevos = [...gastos];
    faltantes.forEach(r => {
      const day = Math.min(parseInt(r.fecha.split("-")[2]) || 1, maxDay);
      nuevos.push({
        id: genId(),
        fecha: `${y}-${m}-${String(day).padStart(2, "0")}`,
        categoria: r.categoria,
        monto: r.monto,
        notas: r.notas || "",
        recurrente: true,
        fromRecurrenteId: r.id
      });
    });
    if (!saveJSON("barberia_gastos", nuevos)) return;
    gastos = nuevos;
    actualizarGastosMes();
    toast(`${faltantes.length} gasto(s) copiado(s)`);
  }

  function guardarGasto() {
    const monto = parseMonto(document.getElementById("gasto-monto").value);
    if (monto <= 0) return alert("Ingresá un monto válido");
    const fecha = document.getElementById("gasto-fecha").value || toLocalISODate();
    if (!validarFechaNoFutura(fecha)) return;
    const data = {
      fecha,
      categoria: document.getElementById("gasto-categoria").value,
      monto,
      notas: document.getElementById("gasto-notas").value,
      recurrente: document.getElementById("gasto-recurrente").checked
    };
    let nuevos;
    if (editandoGastoId) {
      nuevos = gastos.map(g => g.id === editandoGastoId ? { ...g, ...data } : g);
    } else {
      nuevos = [...gastos, { id: genId(), ...data }];
    }
    if (!saveJSON("barberia_gastos", nuevos)) return;
    gastos = nuevos;
    if (editandoGastoId) {
      editandoGastoId = null;
      mesAntesDeEditarGasto = null;
      document.getElementById("titulo-gasto").textContent = "Nuevo gasto";
      document.getElementById("btn-guardar-gasto").textContent = "Guardar gasto";
      document.getElementById("btn-cancelar-gasto").classList.add("hidden");
    }
    document.getElementById("gasto-monto").value = "";
    document.getElementById("gasto-notas").value = "";
    document.getElementById("gasto-recurrente").checked = false;
    setFechaGasto("hoy");
    actualizarTodo();
    toast("Gasto guardado");
  }
  function editarGasto(id) {
    const g = gastos.find(x => x.id === id);
    if (!g) return;
    if (mesAntesDeEditarGasto === null) mesAntesDeEditarGasto = new Date(mesActual);
    editandoGastoId = id;
    document.getElementById("gasto-fecha").value = g.fecha;
    document.getElementById("gasto-categoria").value = g.categoria;
    document.getElementById("gasto-monto").value = g.monto;
    document.getElementById("gasto-notas").value = g.notas || "";
    document.getElementById("gasto-recurrente").checked = !!g.recurrente;
    document.getElementById("chip-gasto-hoy").classList.remove("active");
    document.getElementById("chip-gasto-ayer").classList.remove("active");
    document.getElementById("titulo-gasto").textContent = "Editar gasto";
    document.getElementById("btn-guardar-gasto").textContent = "Guardar cambios";
    document.getElementById("btn-cancelar-gasto").classList.remove("hidden");
    document.getElementById("gasto-monto").focus();
    const [y, m] = g.fecha.split("-").map(Number);
    mesActual = new Date(y, m - 1, 1);
    actualizarGastosMes();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function cancelarEdicionGasto() {
    editandoGastoId = null;
    document.getElementById("gasto-monto").value = "";
    document.getElementById("gasto-notas").value = "";
    document.getElementById("gasto-recurrente").checked = false;
    setFechaGasto("hoy");
    document.getElementById("titulo-gasto").textContent = "Nuevo gasto";
    document.getElementById("btn-guardar-gasto").textContent = "Guardar gasto";
    document.getElementById("btn-cancelar-gasto").classList.add("hidden");
    if (mesAntesDeEditarGasto) { mesActual = new Date(mesAntesDeEditarGasto); mesAntesDeEditarGasto = null; }
    actualizarGastosMes();
  }
  function eliminarGasto(id) {
    const g = gastos.find(x => x.id === id);
    if (!g) return;
    if (!confirm(`¿Eliminar el gasto de ${formatMoney(g.monto)} (${g.categoria}) del ${formatFecha(g.fecha)}?`)) return;
    const nuevos = gastos.filter(x => x.id !== id);
    if (!saveJSON("barberia_gastos", nuevos)) return;
    gastos = nuevos;
    if (editandoGastoId === id) cancelarEdicionGasto();
    actualizarTodo();
  }

  // ===== CLIENTES =====
  function mostrarFormCliente() {
    editandoClienteId = null;
    ["cli-nombre","cli-apellido","cli-telefono","cli-turno","cli-hora","cli-notas"].forEach(id => document.getElementById(id).value = "");
    document.getElementById("btn-guardar-cliente").textContent = "Guardar cliente";
    document.getElementById("form-cliente").classList.remove("hidden");
  }
  function ocultarFormCliente() {
    document.getElementById("form-cliente").classList.add("hidden");
    editandoClienteId = null;
  }
  function guardarCliente() {
    const nombre = document.getElementById("cli-nombre").value.trim();
    if (!nombre) return alert("El nombre es obligatorio");
    const data = {
      nombre,
      apellido: document.getElementById("cli-apellido").value.trim(),
      telefono: document.getElementById("cli-telefono").value.trim(),
      turno: document.getElementById("cli-turno").value,
      hora: document.getElementById("cli-hora").value,
      notas: document.getElementById("cli-notas").value.trim()
    };
    let nuevos;
    if (editandoClienteId) {
      nuevos = clientes.map(c => c.id === editandoClienteId ? { ...c, ...data } : c);
    } else {
      nuevos = [...clientes, { id: genId(), ...data }];
    }
    if (!saveJSON("barberia_clientes", nuevos)) return;
    clientes = nuevos;
    ocultarFormCliente();
    poblarSelectClientes();
    filtrarClientes(filtroActual);
    toast("Cliente guardado");
  }
  function editarCliente(id) {
    const c = clientes.find(x => x.id === id);
    if (!c) return;
    editandoClienteId = id;
    document.getElementById("cli-nombre").value = c.nombre || "";
    document.getElementById("cli-apellido").value = c.apellido || "";
    document.getElementById("cli-telefono").value = c.telefono || "";
    document.getElementById("cli-turno").value = c.turno || "";
    document.getElementById("cli-hora").value = c.hora || "";
    document.getElementById("cli-notas").value = c.notas || "";
    document.getElementById("btn-guardar-cliente").textContent = "Guardar cambios";
    document.getElementById("form-cliente").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function eliminarCliente(id) {
    const c = clientes.find(x => x.id === id);
    if (!c) return;
    if (!confirm(`¿Eliminar a ${c.nombre} ${c.apellido || ""}?`)) return;
    const nuevosClientes = clientes.filter(x => x.id !== id);
    if (!saveJSON("barberia_clientes", nuevosClientes)) return;
    clientes = nuevosClientes;
    const nuevosIngresos = ingresos.map(i => i.clienteId === id ? { ...i, clienteId: null } : i);
    if (saveJSON("barberia_ingresos", nuevosIngresos)) ingresos = nuevosIngresos;
    if (editandoClienteId === id) ocultarFormCliente();
    poblarSelectClientes();
    filtrarClientes(filtroActual);
    actualizarTodo();
    toast("Cliente eliminado");
  }
  function armarMensajeWa(c) {
    const nombre = (c.nombre || "").trim();
    if (!c.turno) return `Hola ${nombre}!`;
    const fecha = formatFecha(c.turno);
    const hora = c.hora ? ` a las ${c.hora}` : "";
    return `Hola ${nombre}, te recuerdo el turno del ${fecha}${hora}. ¡Nos vemos!`;
  }
  function verHistorialCliente(id) {
    const c = clientes.find(x => x.id === id);
    if (!c) return;
    const ing = ingresos.filter(i => i.clienteId === id).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const total = ing.reduce((s, i) => s + i.monto, 0);
    let html = `<h3>${escapeHtml(c.nombre)} ${escapeHtml(c.apellido || "")}</h3>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:14px">
        ${ing.length} visita(s) · Total facturado ${formatMoney(total)}
      </p>`;
    if (ing.length === 0) {
      html += `<div class="empty">Sin visitas vinculadas todavía</div>`;
    } else {
      html += ing.slice(0, 30).map(i => `
        <div class="item" style="padding:10px 12px;margin-bottom:6px">
          <div class="info">
            <div class="fecha">${formatFecha(i.fecha)}${i.cortes ? " · " + escapeHtml(i.cortes) + " corte(s)" : ""}${i.metodo ? " · " + escapeHtml(i.metodo) : ""}</div>
            <div class="monto">${formatMoney(i.monto)}</div>
            ${i.notas ? `<div class="notas">${escapeHtml(i.notas)}</div>` : ""}
          </div>
        </div>
      `).join("");
      if (ing.length > 30) {
        html += `<div style="text-align:center;color:var(--text-muted);font-size:0.8rem;padding:8px">Mostrando 30 de ${ing.length} visitas</div>`;
      }
    }
    html += `<button class="secondary" data-click="cerrarModal" style="margin-top:14px">Cerrar</button>`;
    abrirModal(html);
  }
  function filtrarClientes(tipo = filtroActual) {
    filtroActual = tipo;
    document.querySelectorAll(".filters button").forEach(b => b.classList.toggle("active", b.dataset.filtro === tipo));

    const hoy = toLocalISODate();
    let lista = [...clientes];
    if (tipo === "hoy") lista = lista.filter(c => c.turno === hoy);
    else if (tipo === "proximos") lista = lista.filter(c => c.turno && c.turno > hoy);

    const busca = (document.getElementById("busqueda-clientes")?.value || "").trim().toLowerCase();
    if (busca) {
      lista = lista.filter(c => {
        const full = ((c.nombre || "") + " " + (c.apellido || "")).toLowerCase();
        const tel = (c.telefono || "").toLowerCase();
        return full.includes(busca) || tel.includes(busca);
      });
    }
    lista.sort((a, b) => ((a.turno || "9999") + (a.hora || "")).localeCompare((b.turno || "9999") + (b.hora || "")));

    const cont = document.getElementById("lista-clientes");
    if (lista.length === 0) {
      cont.innerHTML = `<div class="empty">${busca ? "No hay clientes que coincidan" : "No hay clientes en esta vista"}</div>`;
      return;
    }
    cont.innerHTML = lista.map(c => {
      const tel = phoneForLinks(c.telefono);
      const wa = tel ? `https://wa.me/${tel}?text=${encodeURIComponent(armarMensajeWa(c))}` : null;
      const call = tel ? `tel:+${tel}` : null;
      const turnoTxt = c.turno ? ("Turno: " + formatFecha(c.turno) + (c.hora ? " · " + c.hora : "")) : "Sin turno";
      return `
        <div class="client-item">
          <div style="flex:1;min-width:0">
            <div class="name">${escapeHtml(c.nombre)} ${escapeHtml(c.apellido)}</div>
            <div class="phone">${escapeHtml(c.telefono) || "Sin teléfono"}</div>
            <div class="turno">${escapeHtml(turnoTxt)}</div>
            ${c.notas ? `<div class="notas">${escapeHtml(c.notas)}</div>` : ""}
          </div>
          <div class="client-actions">
            ${wa ? `<a class="btn-wa" href="${wa}" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp">💬</a>` : ""}
            ${call ? `<a class="btn-call" href="${call}" title="Llamar" aria-label="Llamar">📞</a>` : ""}
            <button class="btn-hist" data-click="verHistorialCliente" data-arg="${Number(c.id)}" title="Historial" aria-label="Ver historial">📋</button>
            <button class="btn-edit" data-click="editarCliente" data-arg="${Number(c.id)}" title="Editar" aria-label="Editar">✎</button>
            <button class="btn-delete" data-click="eliminarCliente" data-arg="${Number(c.id)}" title="Eliminar" aria-label="Eliminar">×</button>
          </div>
        </div>`;
    }).join("");
  }

  // ===== CAJA =====
  function actualizarCaja() {
    actualizarLabelFecha();
    const hoy = toLocalISODate();
    const inicioMes = hoy.slice(0, 8) + "01";

    const ingresosHoy = ingresos.filter(i => i.fecha === hoy);
    const totalHoy = ingresosHoy.reduce((s, i) => s + i.monto, 0);
    document.getElementById("total-hoy").textContent = formatMoney(totalHoy);
    document.getElementById("hoy-sub").textContent = ingresosHoy.length === 0 ? "Todavía sin cargar" : (ingresosHoy.length === 1 ? "1 carga" : ingresosHoy.length + " cargas");

    const ahora = new Date();
    const dw = ahora.getDay();
    const lunes = new Date(ahora);
    lunes.setDate(ahora.getDate() + (dw === 0 ? -6 : 1 - dw));
    const desdeSemana = toLocalISODate(lunes);
    const totalSemana = ingresos.filter(i => i.fecha >= desdeSemana && i.fecha <= hoy).reduce((s, i) => s + i.monto, 0);
    document.getElementById("total-semana").textContent = formatMoney(totalSemana);

    const ingresosMes = ingresos.filter(i => i.fecha >= inicioMes && i.fecha <= hoy);
    const totalMes = ingresosMes.reduce((s, i) => s + i.monto, 0);
    const diasUnicos = new Set(ingresosMes.map(i => i.fecha)).size;
    document.getElementById("total-mes").textContent = formatMoney(totalMes);
    document.getElementById("mes-sub").textContent = diasUnicos + (diasUnicos === 1 ? " día cargado" : " días cargados");

    const listaIng = document.getElementById("lista-ingresos");
    const ordenados = ingresos.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
    const busca = (document.getElementById("busqueda-caja")?.value || "").trim().toLowerCase();
    let filtrados = ordenados;
    if (busca) {
      filtrados = ordenados.filter(i => {
        const cli = i.clienteId ? clientes.find(c => c.id === i.clienteId) : null;
        const cliTxt = cli ? ((cli.nombre || "") + " " + (cli.apellido || "")).toLowerCase() : "";
        return (i.notas || "").toLowerCase().includes(busca) ||
               (i.metodo || "").toLowerCase().includes(busca) ||
               cliTxt.includes(busca) ||
               String(i.monto).includes(busca) ||
               (i.fecha || "").includes(busca);
      });
    }
    const mostrar = (mostrarTodosIngresos || busca) ? filtrados : filtrados.slice(0, 20);
    document.getElementById("filtro-mes-caja").textContent = busca
      ? `${filtrados.length} resultado(s)`
      : (mostrarTodosIngresos ? "Ver menos" : (ordenados.length > 20 ? `Ver todos (${ordenados.length})` : ""));

    if (ordenados.length === 0) {
      listaIng.innerHTML = `<div class="empty">Todavía no hay ingresos</div>`;
    } else if (filtrados.length === 0) {
      listaIng.innerHTML = `<div class="empty">No hay movimientos que coincidan</div>`;
    } else {
      listaIng.innerHTML = mostrar.map(i => {
        let clienteTxt = "";
        if (i.clienteId) {
          const c = clientes.find(x => x.id === i.clienteId);
          if (c) clienteTxt = escapeHtml((c.nombre + " " + (c.apellido || "")).trim());
        }
        return `
          <div class="item">
            <div class="info">
              <div class="fecha">${formatFecha(i.fecha)}${i.cortes ? " · " + escapeHtml(i.cortes) + " cortes" : ""}${i.metodo ? " · " + escapeHtml(i.metodo) : ""}</div>
              <div class="monto">${formatMoney(i.monto)}</div>
              ${clienteTxt ? `<div class="notas">👤 ${clienteTxt}</div>` : ""}
              ${i.notas ? `<div class="notas">${escapeHtml(i.notas)}</div>` : ""}
            </div>
            <div class="item-actions">
              <button class="btn-edit" data-click="editarIngreso" data-arg="${Number(i.id)}" title="Editar" aria-label="Editar">✎</button>
              <button class="btn-delete" data-click="eliminarIngreso" data-arg="${Number(i.id)}" title="Eliminar" aria-label="Eliminar">×</button>
            </div>
          </div>`;
      }).join("");
    }
    renderEstadoCierre();
  }

  // ===== CIERRE DIARIO =====
  function renderEstadoCierre() {
    const cont = document.getElementById("cierre-estado");
    if (!cont) return;
    const hoy = toLocalISODate();
    const cierre = cierres.find(c => c.fecha === hoy);
    const ingresosHoy = ingresos.filter(i => i.fecha === hoy);
    const totalActual = ingresosHoy.reduce((s, i) => s + i.monto, 0);
    const efectivoActual = ingresosHoy.reduce((s, i) => s + getEfectivo(i), 0);

    if (cierre) {
      const stale = cierre.ingresosCount !== undefined && (
        cierre.ingresosCount !== ingresosHoy.length ||
        cierre.totalEsperado !== totalActual ||
        cierre.efectivoEsperado !== efectivoActual
      );
      if (stale) {
        cont.innerHTML = `
          <div class="cierre-info cierre-stale">
            ⚠ <strong>El cierre del día ya no coincide con los ingresos actuales.</strong><br>
            Cierre guardado: ${formatMoney(cierre.totalEsperado)} (${escapeHtml(cierre.ingresosCount)} mov.)<br>
            Actual: ${formatMoney(totalActual)} (${ingresosHoy.length} mov.)
          </div>
          <button class="secondary" data-click="reabrirCierre" data-arg="${Number(cierre.id)}" style="margin-bottom:8px">Reabrir cierre</button>
          <button class="secondary" data-click="verDetalleCierre" data-arg="${Number(cierre.id)}">Ver detalle del cierre viejo</button>
        `;
        return;
      }
      const efEsperado = cierre.efectivoEsperado !== undefined ? cierre.efectivoEsperado : (cierre.metodos?.Efectivo || 0);
      const dif = cierre.diferencia;
      const clase = dif === 0 ? "cierre-diff-ok" : "cierre-diff-bad";
      cont.innerHTML = `
        <div class="cierre-info">
          ✅ <strong>Día cerrado</strong><br>
          Efectivo esperado: <strong>${formatMoney(efEsperado)}</strong> · Contado: <strong>${formatMoney(cierre.totalContado)}</strong><br>
          Diferencia: <strong class="${clase}">${dif >= 0 ? "+" : ""}${formatMoney(dif)}</strong><br>
          <span style="font-size:0.78rem">Total del día (todos los métodos): ${formatMoney(cierre.totalEsperado)}</span>
        </div>
        <button class="secondary" data-click="verDetalleCierre" data-arg="${Number(cierre.id)}" style="margin-bottom:8px">Ver detalle</button>
        <button class="secondary" data-click="reabrirCierre" data-arg="${Number(cierre.id)}">Reabrir cierre</button>
      `;
    } else {
      cont.innerHTML = `
        <div class="cierre-info">
          ${ingresosHoy.length === 0 ? "Sin ingresos cargados hoy." : `Hoy hay <strong>${formatMoney(totalActual)}</strong> en ${ingresosHoy.length} movimiento(s).<br><span style="font-size:0.78rem">Efectivo esperado: ${formatMoney(efectivoActual)}</span>`}
        </div>
        <button class="primary" data-click="abrirCierreDelDia">🔒 Cerrar el día</button>
      `;
    }
  }

  function abrirCierreDelDia() {
    const hoy = toLocalISODate();
    const ingresosHoy = ingresos.filter(i => i.fecha === hoy);
    const metodos = {};
    let totalEsperado = 0;
    let efectivoEsperado = 0;
    ingresosHoy.forEach(i => {
      const m = i.metodo || "Efectivo";
      metodos[m] = (metodos[m] || 0) + i.monto;
      totalEsperado += i.monto;
      efectivoEsperado += getEfectivo(i);
    });

    let html = `<h3>Cerrar el día</h3>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:14px">
        ${formatFecha(hoy)} · ${ingresosHoy.length} movimiento(s)
      </p>`;
    const orden = ["Efectivo", "Transferencia", "Mercado Pago", "Mixto"];
    const claves = Object.keys(metodos).sort((a, b) => {
      const ia = orden.indexOf(a), ib = orden.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    claves.forEach(k => {
      html += `<div class="row-line"><span>${escapeHtml(k)}</span><span>${formatMoney(metodos[k])}</span></div>`;
    });
    html += `<div class="row-line" style="margin-top:8px;border-top:2px solid var(--border-strong);padding-top:12px">
      <span><strong style="color:var(--text)">Total del día</strong></span>
      <span style="font-size:1.2rem">${formatMoney(totalEsperado)}</span>
    </div>`;
    html += `<div class="row-line" style="border-top:none">
      <span>De eso, efectivo esperado</span>
      <span>${formatMoney(efectivoEsperado)}</span>
    </div>`;

    html += `<div style="margin-top:16px">
      <label class="field-label" for="cierre-contado">Efectivo contado (físico)</label>
      <input type="text" id="cierre-contado" inputmode="decimal" placeholder="¿Cuánto efectivo hay?" autocomplete="off" data-input="recalcularCierre">
      <div id="cierre-diferencia" style="font-size:0.88rem;color:var(--text-muted);margin-top:6px">
        Ingresá el efectivo contado para ver la diferencia.
      </div>
      <label class="field-label" for="cierre-notas" style="margin-top:14px">Notas (opcional)</label>
      <input type="text" id="cierre-notas" maxlength="200" placeholder="Ej: Faltó vuelto, sobró propina...">
    </div>
    <button class="primary" data-click="guardarCierre" style="margin-top:14px">Confirmar cierre</button>
    <button class="secondary" data-click="cerrarModal" style="margin-top:8px">Cancelar</button>`;

    abrirModal(html);
    setTimeout(() => document.getElementById("cierre-contado")?.focus(), 100);
  }

  function recalcularCierre() {
    const hoy = toLocalISODate();
    const ingresosHoy = ingresos.filter(i => i.fecha === hoy);
    const efectivoEsperado = ingresosHoy.reduce((s, i) => s + getEfectivo(i), 0);
    const contado = parseMonto(document.getElementById("cierre-contado").value);
    const dif = contado - efectivoEsperado;
    const el = document.getElementById("cierre-diferencia");
    const clase = dif === 0 ? "cierre-diff-ok" : "cierre-diff-bad";
    el.innerHTML = `
      Efectivo esperado: <strong>${formatMoney(efectivoEsperado)}</strong><br>
      Diferencia de efectivo: <strong class="${clase}">${dif >= 0 ? "+" : ""}${formatMoney(dif)}</strong>
    `;
  }

  function guardarCierre() {
    const hoy = toLocalISODate();
    const contado = parseMonto(document.getElementById("cierre-contado").value);
    const notas = document.getElementById("cierre-notas").value;
    const ingresosHoy = ingresos.filter(i => i.fecha === hoy);
    const metodos = {};
    let totalEsperado = 0;
    let efectivoEsperado = 0;
    ingresosHoy.forEach(i => {
      const m = i.metodo || "Efectivo";
      metodos[m] = (metodos[m] || 0) + i.monto;
      totalEsperado += i.monto;
      efectivoEsperado += getEfectivo(i);
    });
    const existe = cierres.find(c => c.fecha === hoy);
    if (existe && !confirm("Ya hay un cierre para hoy. ¿Reemplazarlo?")) return;
    const cierre = {
      id: genId(),
      fecha: hoy,
      totalEsperado,
      efectivoEsperado,
      totalContado: contado,
      diferencia: contado - efectivoEsperado,
      metodos,
      notas,
      creado: new Date().toISOString(),
      ingresosCount: ingresosHoy.length
    };
    const nuevos = [...cierres.filter(c => c.fecha !== hoy), cierre];
    if (!saveJSON("barberia_cierres", nuevos)) return;
    cierres = nuevos;
    cerrarModal();
    actualizarTodo();
    toast("Día cerrado");
  }

  function reabrirCierre(id) {
    const c = cierres.find(x => x.id === id);
    if (!c) return;
    const esHoy = c.fecha === toLocalISODate();
    const msg = esHoy
      ? "¿Reabrir el día? Se borrará el cierre actual y podrás cerrarlo de nuevo."
      : `¿Borrar el cierre del ${formatFecha(c.fecha)}? Esta acción no se puede deshacer.`;
    if (!confirm(msg)) return;
    const nuevos = cierres.filter(x => x.id !== id);
    if (!saveJSON("barberia_cierres", nuevos)) return;
    cierres = nuevos;
    cerrarModal();
    actualizarTodo();
    toast("Cierre eliminado");
  }

  function verDetalleCierre(id) {
    const c = cierres.find(x => x.id === id);
    if (!c) return;
    const efEsperado = c.efectivoEsperado !== undefined ? c.efectivoEsperado : (c.metodos?.Efectivo || 0);
    let html = `<h3>Cierre del ${formatFecha(c.fecha)}</h3>`;
    Object.keys(c.metodos).forEach(k => {
      html += `<div class="row-line"><span>${escapeHtml(k)}</span><span>${formatMoney(c.metodos[k])}</span></div>`;
    });
    html += `<div class="row-line" style="border-top:2px solid var(--border-strong);padding-top:12px">
      <span><strong style="color:var(--text)">Total del día</strong></span>
      <span>${formatMoney(c.totalEsperado)}</span>
    </div>`;
    html += `<div class="row-line"><span>Efectivo esperado</span><span>${formatMoney(efEsperado)}</span></div>`;
    html += `<div class="row-line"><span>Efectivo contado</span><span>${formatMoney(c.totalContado)}</span></div>`;
    const clase = c.diferencia === 0 ? "cierre-diff-ok" : "cierre-diff-bad";
    html += `<div class="row-line"><span>Diferencia de efectivo</span><span class="${clase}">${c.diferencia >= 0 ? "+" : ""}${formatMoney(c.diferencia)}</span></div>`;
    if (c.notas) html += `<div class="row-line"><span>Notas</span><span>${escapeHtml(c.notas)}</span></div>`;
    html += `<button class="secondary" data-click="reabrirCierre" data-arg="${Number(c.id)}" style="margin-top:14px;margin-bottom:8px">Reabrir cierre</button>`;
    html += `<button class="secondary" data-click="cerrarModal">Cerrar</button>`;
    abrirModal(html);
  }

  function verHistorialCierres() {
    if (cierres.length === 0) {
      abrirModal(`<h3>Historial de cierres</h3><div class="empty">Todavía no cerraste ningún día</div><button class="secondary" data-click="cerrarModal" style="margin-top:14px">Cerrar</button>`);
      return;
    }
    const ordenados = cierres.slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
    let html = `<h3>Historial de cierres</h3>`;
    html += ordenados.slice(0, 30).map(c => {
      const clase = c.diferencia === 0 ? "cierre-diff-ok" : "cierre-diff-bad";
      return `
        <div class="item" style="padding:10px 12px;margin-bottom:6px;cursor:pointer" data-click="verDetalleCierre" data-arg="${Number(c.id)}">
          <div class="info">
            <div class="fecha">${formatFecha(c.fecha)}</div>
            <div class="monto">${formatMoney(c.totalEsperado)}</div>
            <div class="notas">Diferencia efectivo: <span class="${clase}">${c.diferencia >= 0 ? "+" : ""}${formatMoney(c.diferencia)}</span></div>
          </div>
        </div>
      `;
    }).join("");
    html += `<button class="secondary" data-click="cerrarModal" style="margin-top:14px">Cerrar</button>`;
    abrirModal(html);
  }

  // ===== ACTUALIZAR TODO =====
  function actualizarTodo() {
    actualizarCaja();
    actualizarGastosMes();
    actualizarAvisoBackup();
  }

  // ===== RESUMEN =====
  function cambiarMesResumen(delta) {
    mesResumenActual.setMonth(mesResumenActual.getMonth() + delta);
    actualizarResumen();
  }

  function actualizarResumen() {
    const { inicio, fin } = getRangoMes(mesResumenActual);
    document.getElementById("mes-resumen-label").textContent =
      MESES[mesResumenActual.getMonth()] + " " + mesResumenActual.getFullYear();

    const dPrev = new Date(mesResumenActual);
    dPrev.setMonth(dPrev.getMonth() - 1);
    const { inicio: inicioPrev, fin: finPrev } = getRangoMes(dPrev);

    const ingresosMes = ingresos.filter(i => i.fecha >= inicio && i.fecha <= fin);
    const gastosMes = gastos.filter(g => g.fecha >= inicio && g.fecha <= fin);

    const ing = ingresosMes.reduce((s, i) => s + i.monto, 0);
    const gas = gastosMes.reduce((s, g) => s + g.monto, 0);
    const neto = ing - gas;

    const ingPrev = ingresos.filter(i => i.fecha >= inicioPrev && i.fecha <= finPrev).reduce((s, i) => s + i.monto, 0);
    const gasPrev = gastos.filter(g => g.fecha >= inicioPrev && g.fecha <= finPrev).reduce((s, g) => s + g.monto, 0);
    const netoPrev = ingPrev - gasPrev;

    document.getElementById("resumen-ingresos").textContent = formatMoney(ing);
    document.getElementById("resumen-gastos").textContent = formatMoney(gas);
    document.getElementById("resumen-neto").textContent = formatMoney(neto);
    document.getElementById("resumen-neto").style.color = neto >= 0 ? "var(--success)" : "var(--danger)";

    function deltaTxt(actual, prev) {
      if (prev === 0) return prev === actual ? "" : "vs mes anterior: —";
      const dif = actual - prev;
      const pct = Math.round((dif / prev) * 100);
      const signo = dif >= 0 ? "+" : "";
      return `vs mes anterior: ${signo}${formatMoney(dif)} (${signo}${pct}%)`;
    }
    document.getElementById("resumen-ingresos-prev").textContent = deltaTxt(ing, ingPrev);
    document.getElementById("resumen-gastos-prev").textContent = deltaTxt(gas, gasPrev);
    document.getElementById("resumen-neto-prev").textContent = deltaTxt(neto, netoPrev);

    renderMetodosPago(ingresosMes);
    renderTicketPromedio(ingresosMes, ing);
    renderChart(diasUltimaSemana());
    actualizarInfoBackup();
  }

  function renderMetodosPago(ingresosMes) {
    const metodos = {};
    ingresosMes.forEach(i => {
      const m = i.metodo || "Efectivo";
      metodos[m] = (metodos[m] || 0) + i.monto;
    });
    const total = Object.values(metodos).reduce((s, v) => s + v, 0);
    const cont = document.getElementById("metodos-list");
    if (total === 0) {
      cont.innerHTML = `<div class="empty" style="padding:16px">Sin datos este mes</div>`;
      return;
    }
    const orden = ["Efectivo", "Transferencia", "Mercado Pago", "Mixto"];
    const claves = Object.keys(metodos).sort((a, b) => {
      const ia = orden.indexOf(a), ib = orden.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    cont.innerHTML = claves.map(k => {
      const v = metodos[k];
      const pct = Math.round((v / total) * 100);
      return `
        <div class="metodo-row">
          <div class="metodo-head">
            <span>${escapeHtml(k)}</span>
            <span>${formatMoney(v)} · ${pct}%</span>
          </div>
          <div class="metodo-bar"><div class="metodo-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join("");
  }

  function renderTicketPromedio(ingresosMes, totalIngresos) {
    const totalCortes = ingresosMes.reduce((s, i) => s + (i.cortes || 0), 0);
    const diasCargados = new Set(ingresosMes.map(i => i.fecha)).size;
    const ticket = totalCortes > 0 ? totalIngresos / totalCortes : 0;
    document.getElementById("ticket-corte").textContent = formatMoney(ticket);
    document.getElementById("ticket-cortes").textContent = totalCortes;
    document.getElementById("ticket-dias").textContent = diasCargados;
  }

  function diasUltimaSemana() {
    const dias = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toLocalISODate(d);
      const total = ingresos.filter(x => x.fecha === iso).reduce((s, x) => s + x.monto, 0);
      dias.push({ iso, total, label: DIAS_CORTOS[d.getDay()] });
    }
    return dias;
  }

  function renderChart(dias) {
    const chart = document.getElementById("chart-semana");
    const max = Math.max(...dias.map(d => d.total), 1);
    chart.innerHTML = dias.map(d => {
      const h = Math.max(2, Math.round((d.total / max) * 80));
      return `<div class="bar-wrap">
        <div class="bar" style="height:${h}px" title="${formatMoney(d.total)}"></div>
        <div class="bar-label">${d.label}</div>
      </div>`;
    }).join("");
  }

  // ===== RESPALDO =====
  function marcarBackupHecho() {
    try { localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString()); } catch (e) {}
  }
  function getDiasSinBackup() {
    try {
      const last = localStorage.getItem(LAST_BACKUP_KEY);
      if (!last) return null;
      const diff = Date.now() - new Date(last).getTime();
      if (isNaN(diff)) return null;
      return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
    } catch (e) { return null; }
  }
  function actualizarAvisoBackup() {
    const aviso = document.getElementById("aviso-backup");
    if (!aviso) return;
    const hayDatos = ingresos.length + gastos.length + clientes.length > 0;
    if (!hayDatos) { aviso.classList.add("hidden"); return; }
    const dias = getDiasSinBackup();
    let msg = "";
    if (dias === null) msg = "⚠ Nunca exportaste un respaldo. Tocá acá para hacer uno.";
    else if (dias >= 14) msg = `⚠ Último respaldo hace ${dias} días. Conviene hacer uno nuevo.`;
    else if (dias >= 7) msg = `Último respaldo hace ${dias} días.`;
    else { aviso.classList.add("hidden"); return; }
    aviso.textContent = msg;
    aviso.classList.remove("hidden");
  }
  function actualizarInfoBackup() {
    const el = document.getElementById("backup-info");
    if (!el) return;
    const dias = getDiasSinBackup();
    if (dias === null) el.textContent = "Nunca exportaste un respaldo. ¡Hacelo hoy para no perder datos!";
    else if (dias === 0) el.textContent = "Último respaldo: hoy. ¡Todo al día!";
    else if (dias === 1) el.textContent = "Último respaldo: ayer.";
    else el.textContent = `Último respaldo hace ${dias} días.`;
  }

  function exportarDatos() {
    const data = {
      version: 3,
      exportado: new Date().toISOString(),
      ingresos, gastos, clientes, cierres, servicios
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `barberia-backup-${toLocalISODate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    marcarBackupHecho();
    actualizarAvisoBackup();
    actualizarInfoBackup();
    toast("Respaldo descargado (sin cifrar: guardalo en un lugar seguro)");
  }

  const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
  const _num = v => typeof v === "number" && Number.isFinite(v);
  const _str = (v, max = 1000) => v == null || (typeof v === "string" && v.length <= max);
  function validarImport(d) {
    const ok = (arr, f) => arr.every(x => x && typeof x === "object" && f(x));
    return ok(d.ingresos, i => _num(i.id) && FECHA_RE.test(i.fecha) && _num(i.monto) && (i.cortes == null || Number.isInteger(i.cortes)) && _str(i.notas) && _str(i.metodo, 40) && (i.clienteId == null || _num(i.clienteId)))
      && ok(d.gastos, g => _num(g.id) && FECHA_RE.test(g.fecha) && _num(g.monto) && _str(g.categoria, 40) && _str(g.notas))
      && ok(d.clientes, c => _num(c.id) && _str(c.nombre, 200) && _str(c.apellido, 200) && _str(c.telefono, 40) && _str(c.turno, 10) && _str(c.hora, 5) && _str(c.notas))
      && ok(d.cierres ?? [], c => _num(c.id) && FECHA_RE.test(c.fecha) && _num(c.totalEsperado) && _num(c.totalContado) && _num(c.diferencia) && (c.ingresosCount == null || Number.isInteger(c.ingresosCount)) && c.metodos && typeof c.metodos === "object" && Object.values(c.metodos).every(_num))
      && ok(d.servicios ?? [], s => _str(s.nombre, 200) && _num(s.precio));
  }
  function abrirImport() { document.getElementById("import-file").click(); }

  function importarDatos(ev) {
    const file = ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || typeof data !== "object") return alert("El archivo no tiene el formato esperado");
        if (!Array.isArray(data.ingresos) || !Array.isArray(data.gastos) || !Array.isArray(data.clientes)) {
          return alert("Faltan listas de ingresos, gastos o clientes");
        }
        if (!validarImport(data)) return alert("El archivo contiene registros inválidos");
        if (!confirm(`Se van a reemplazar los datos actuales.\n\nIngresos: ${data.ingresos.length}\nGastos: ${data.gastos.length}\nClientes: ${data.clientes.length}\n\n¿Continuar?`)) return;
        const previos = { barberia_ingresos: ingresos, barberia_gastos: gastos, barberia_clientes: clientes, barberia_cierres: cierres, barberia_servicios: servicios };
        ingresos = data.ingresos;
        gastos = data.gastos;
        clientes = data.clientes;
        cierres = Array.isArray(data.cierres) ? data.cierres : [];
        servicios = Array.isArray(data.servicios) && data.servicios.length > 0 ? data.servicios : servicios;
        saveJSON("barberia_ingresos", ingresos, previos.barberia_ingresos);
        saveJSON("barberia_gastos", gastos, previos.barberia_gastos);
        saveJSON("barberia_clientes", clientes, previos.barberia_clientes);
        saveJSON("barberia_cierres", cierres, previos.barberia_cierres);
        saveJSON("barberia_servicios", servicios, previos.barberia_servicios);
        marcarBackupHecho();
        renderChipsServicios();
        poblarSelectClientes();
        actualizarTodo();
        if (!document.getElementById("page-resumen").classList.contains("hidden")) actualizarResumen();
        alert("Datos importados correctamente");
      } catch (e) {
        alert("No se pudo leer el archivo JSON");
      }
    };
    reader.readAsText(file);
    ev.target.value = "";
  }

  const csvSafe = v => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  function exportarCSV() {
    const sep = ";";
    let csv = "tipo;fecha;monto;categoria_o_metodo;cortes;notas\n";
    ingresos.forEach(i => {
      csv += `ingreso${sep}${csvSafe(i.fecha)}${sep}${Number(i.monto) || 0}${sep}${csvSafe(i.metodo)}${sep}${Number(i.cortes) || 0}${sep}${csvSafe(i.notas)}\n`;
    });
    gastos.forEach(g => {
      csv += `gasto${sep}${csvSafe(g.fecha)}${sep}${Number(g.monto) || 0}${sep}${csvSafe(g.categoria)}${sep}${sep}${csvSafe(g.notas)}\n`;
    });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `barberia-${toLocalISODate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    marcarBackupHecho();
    actualizarAvisoBackup();
    actualizarInfoBackup();
    toast("CSV descargado");
  }

  // ===== SINCRONIZACIÓN CON SUPABASE =====
  const SYNC = {
    barberia_ingresos: { tipo: "ingreso", get: () => ingresos, set: v => { ingresos = v; } },
    barberia_gastos:   { tipo: "gasto",   get: () => gastos,   set: v => { gastos = v; } },
    barberia_clientes: { tipo: "cliente", get: () => clientes, set: v => { clientes = v; } },
    barberia_cierres:  { tipo: "cierre",  get: () => cierres,  set: v => { cierres = v; } },
    barberia_servicios:{ tipo: "servicio",get: () => servicios,set: v => { servicios = v; } }
  };
  const POR_TIPO = Object.fromEntries(Object.entries(SYNC).map(([k, v]) => [v.tipo, { key: k, ...v }]));
  const conId = (tipo, a) => tipo === "servicio" ? a.map((x, i) => ({ ...x, id: i + 1 })) : a;
  let outbox = [], vaciando = false, sincIniciado = false, refT = null;
  try { outbox = JSON.parse(localStorage.getItem("barberia_outbox") || "[]"); } catch (e) {}
  function guardarOutbox() { try { localStorage.setItem("barberia_outbox", JSON.stringify(outbox)); } catch (e) {} }

  function encolarCambios(key, data, previo) {
    const s = SYNC[key]; if (!s) return;
    const nuevo = conId(s.tipo, data);
    const viejo = new Map(conId(s.tipo, previo ?? s.get()).map(x => [x.id, JSON.stringify(x)]));
    const ids = new Set();
    nuevo.forEach(x => { ids.add(x.id); if (viejo.get(x.id) !== JSON.stringify(x)) outbox.push({ op: "up", tipo: s.tipo, id: x.id, datos: x }); });
    viejo.forEach((_, id) => { if (!ids.has(id)) outbox.push({ op: "del", tipo: s.tipo, id }); });
    guardarOutbox();
    vaciarOutbox();
  }
  async function vaciarOutbox() {
    if (vaciando || !outbox.length) return;
    vaciando = true;
    try {
      while (outbox.length) {
        const o = outbox[0];
        const r = o.op === "up"
          ? await sb.from("registros").upsert({ tipo: o.tipo, id: o.id, datos: o.datos })
          : await sb.from("registros").delete().eq("tipo", o.tipo).eq("id", o.id);
        if (r.error) {
          if (r.error.code) { outbox.shift(); guardarOutbox(); toast("No se pudo sincronizar un cambio"); continue; }
          throw r.error;
        }
        outbox.shift(); guardarOutbox();
      }
    } catch (e) { /* sin conexión: se reintenta al volver */ }
    vaciando = false;
  }
  async function bajarTodo() {
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await sb.from("registros").select("tipo,id,datos").order("tipo").order("id").range(desde, desde + 999);
      if (error) throw error;
      filas.push(...data);
      if (data.length < 1000) break;
    }
    return filas;
  }
  function refrescarUI() {
    clearTimeout(refT);
    refT = setTimeout(() => {
      renderChipsServicios(); poblarSelectClientes(); actualizarTodo();
      if (!document.getElementById("page-resumen").classList.contains("hidden")) actualizarResumen();
      if (!document.getElementById("page-clientes").classList.contains("hidden")) filtrarClientes();
    }, 150);
  }
  async function sincronizarTodo() {
    try {
      if (!localStorage.getItem("barberia_migrado")) {
        Object.values(SYNC).forEach(s => conId(s.tipo, s.get()).forEach(x => outbox.push({ op: "up", tipo: s.tipo, id: x.id, datos: x })));
        guardarOutbox();
      }
      await vaciarOutbox();
      if (outbox.length) return;
      localStorage.setItem("barberia_migrado", "1");
      const filas = await bajarTodo();
      Object.values(POR_TIPO).forEach(r => {
        const arr = filas.filter(f => f.tipo === r.tipo).map(f => f.datos);
        if (r.tipo === "servicio") { if (!arr.length) return; arr.sort((a, b) => a.id - b.id); }
        r.set(arr);
        try { localStorage.setItem(r.key, JSON.stringify(arr)); } catch (e) {}
      });
      refrescarUI();
      toast("Sincronizado");
    } catch (e) { toast("Sin conexión con la nube"); }
  }
  function aplicarRemoto(p) {
    const fila = p.eventType === "DELETE" ? p.old : p.new;
    const r = fila && POR_TIPO[fila.tipo]; if (!r) return;
    const id = Number(fila.id);
    const arr = r.get().filter(x => Number(x.id) !== id);
    if (p.eventType !== "DELETE") arr.push(p.new.datos);
    if (r.tipo === "servicio") arr.sort((a, b) => a.id - b.id);
    r.set(arr);
    try { localStorage.setItem(r.key, JSON.stringify(arr)); } catch (e) {}
    refrescarUI();
  }
  function iniciarSync() {
    if (sincIniciado) { sincronizarTodo(); return; }
    sincIniciado = true;
    sb.channel("registros-cambios").on("postgres_changes", { event: "*", schema: "public", table: "registros" }, aplicarRemoto).subscribe();
    window.addEventListener("online", sincronizarTodo);
    sincronizarTodo();
  }

  // ===== EVENTOS (sin handlers inline, compatible con CSP) =====
  const ACCIONES = { abrirCierreDelDia, abrirConfigServicios, abrirImport, actualizarCaja, cambiarMes, cambiarMesResumen, cancelarEdicionGasto, cancelarEdicionIngreso, cerrarModal, cerrarSesion, copiarGastosRecurrentes, editarCliente, editarGasto, editarIngreso, eliminarCliente, eliminarGasto, eliminarIngreso, exportarCSV, exportarDatos, filtrarClientes, guardarCierre, guardarCliente, guardarGasto, guardarIngreso, guardarServicios, importarDatos, mostrarFormCliente, mostrarPagina, ocultarFormCliente, onFechaGastoManual, onFechaManual, onMetodoChange, reabrirCierre, recalcularCierre, setFechaCarga, setFechaGasto, toggleHistorialCaja, usarServicio, verDetalleCierre, verHistorialCierres, verHistorialCliente };
  ["click", "change", "input"].forEach(tipo => document.addEventListener(tipo, e => {
    const el = e.target.closest("[data-" + tipo + "]");
    if (!el) return;
    const fn = ACCIONES[el.dataset[tipo]];
    if (!fn) return;
    const a = el.dataset.arg;
    if (a === "evento") fn(e);
    else if (a === undefined) fn();
    else fn(/^-?\d+$/.test(a) ? Number(a) : a);
  }));
