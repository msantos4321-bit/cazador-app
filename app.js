import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js?v=11";
import { detectar, preguntasPara, esLiga, quitarAcentos, sugerir, entender, limpiarDictado, INICIOS } from "./categorias.js?v=11";
import { consultaLimpia, presupuestoDe, preparar, filtrar, cuantosAccesorios, total as totalOferta, FRANQUICIA_USD } from "./ofertas.js?v=11";
import { TIENDAS_MX, TIENDAS_US, cadenaDe, esLocal, porUnidad, veredictoSuper, preciosEnLinea, mejorTiendaLista, haceCuanto } from "./super.js?v=11";

const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
const $app = document.getElementById("app");
let usuario = null;

// ---------- utilidades ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pesos = (v) => (v == null ? "—" : "$" + Math.round(Number(v)).toLocaleString("es-MX"));
const dolares = (v) => "US$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function precio(valor, moneda, mxn) {
  if (valor == null) return "Sin precio hoy";
  if ((moneda || "").toUpperCase() === "USD") return `${dolares(valor)}${mxn ? ` <span class="suave">≈ ${pesos(mxn)}</span>` : ""}`;
  return pesos(valor);
}
const SEMAFORO = {
  "Comprar ya": { clase: "verde", texto: "Cómprala ya" },
  "Precio justo": { clase: "amarillo", texto: "Buen precio" },
  "No comprar": { clase: "rojo", texto: "Espérate" },
  "Vigilando": { clase: "gris", texto: "Vigilando" },
  "Sin datos": { clase: "gris", texto: "Buscando precio" },
};
const insignia = (v) => {
  const s = SEMAFORO[v] || SEMAFORO["Sin datos"];
  return `<span class="insignia ${s.clase}">${s.texto}</span>`;
};
/** La investigación corre una vez al día a las 6:52 pm de Tijuana. */
function cuandoLlega(creado) {
  const tj = (d) => new Date(d.toLocaleString("en-US", { timeZone: "America/Tijuana" }));
  const ahora = tj(new Date()), pedido = tj(creado ? new Date(creado) : new Date());
  const corte = new Date(pedido); corte.setHours(18, 45, 0, 0);
  const dia = new Date(pedido); if (pedido > corte) dia.setDate(dia.getDate() + 1);
  const hoy = ahora.toDateString() === dia.toDateString();
  const manana = new Date(ahora); manana.setDate(manana.getDate() + 1);
  const cuando = hoy ? "hoy" : manana.toDateString() === dia.toDateString() ? "mañana" : "en cuanto se revise";
  const minutos = (ahora - pedido) / 60000;
  if (minutos < 45) return "Ya estoy buscando: las opciones llegan en unos 15 minutos";
  return `Si no llegan pronto, a más tardar ${cuando} como a las 7 de la noche`;
}
const NIVEL = { economica: "La económica", equilibrada: "La que más conviene", mejor: "La mejor" };
function diasPara(fecha) {
  if (!fecha) return null;
  return Math.ceil((new Date(fecha + "T23:59:00") - new Date()) / 86400000);
}
function aviso(texto, tipo = "") {
  const d = document.createElement("div");
  d.className = `aviso ${tipo}`;
  d.textContent = texto;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 4000);
}
function pintar(html) {
  $app.innerHTML = html;
  window.scrollTo(0, 0);
  const h = $app.querySelector("h1");
  if (h) h.setAttribute("tabindex", "-1"), h.focus({ preventScroll: true });
}
const ICONOS = {
  lista: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  buscar: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  ajustes: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 20c1-3.6 3.8-5.5 7-5.5s6 1.9 7 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};
const barra = (activa) => `
  <nav class="barra" aria-label="Secciones">
    <a href="#/hoy" class="${activa === "hoy" ? "activa" : ""}">${ICONOS.lista}Mi lista</a>
    <a href="#/agregar" class="grande">${ICONOS.buscar}Buscar algo</a>
    <a href="#/ajustes" class="${activa === "ajustes" ? "activa" : ""}">${ICONOS.ajustes}Ajustes</a>
  </nav>`;

/** Tamaño de letra (se guarda en este teléfono). */
function leerLetra() { try { return localStorage.getItem("letra") || "normal"; } catch { return "normal"; } }
function ponerLetra(v) {
  document.documentElement.dataset.letra = v;
  try { localStorage.setItem("letra", v); } catch {}
}
document.documentElement.dataset.letra = leerLetra();

// ---------- entrar ----------
function pantallaEntrar(correo = "") {
  pintar(`
    <main class="entrar">
      <p class="ceja">Cazador de Ofertas</p>
      <h1>Compra al mejor precio, sin estar revisando.</h1>
      <p class="suave">Escribe tu correo y te mandamos un mensaje para entrar. No necesitas contraseña.</p>
      <form id="f-correo" class="pila">
        <label for="correo">Tu correo</label>
        <input id="correo" type="email" inputmode="email" autocomplete="email" required value="${esc(correo)}" placeholder="nombre@gmail.com">
        <button class="boton principal" type="submit">Mandarme el correo</button>
      </form>
    </main>`);
  document.getElementById("f-correo").onsubmit = async (e) => {
    e.preventDefault();
    const correo = document.getElementById("correo").value.trim();
    const boton = e.target.querySelector("button");
    boton.disabled = true; boton.textContent = "Mandando…";
    const { error } = await db.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) {
      boton.disabled = false; boton.textContent = "Mandarme el correo";
      const sinInvitacion = /SIN_INVITACION|Database error|saving new user/i.test(error.message || "");
      return aviso(error.status === 429 ? "Espera un minuto y vuelve a intentar."
        : sinInvitacion ? "Este correo no tiene invitación. Pídele a Mauricio que te invite y vuelve a intentar."
        : "No se pudo mandar el correo. Revisa que esté bien escrito.", "error");
    }
    pantallaCodigo(correo);
  };
}

function pantallaCodigo(correo) {
  pintar(`
    <main class="entrar">
      <p class="ceja">Revisa tu correo</p>
      <h1>Escribe el código que te mandamos</h1>
      <p>Te llegó un correo a <b>${esc(correo)}</b> que dice “Tu código para entrar a Cazador de Ofertas”. Trae un código de 6 números: escríbelo aquí abajo.</p>
      <p class="suave">Si no aparece en un minuto, búscalo en “Spam” o “Promociones”.</p>
      <form id="f-codigo" class="pila">
        <label for="codigo">Código de 6 números</label>
        <input id="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required class="codigo" placeholder="••••••">
        <button class="boton principal" type="submit">Entrar</button>
        <button class="boton" type="button" id="otro">Usar otro correo</button>
      </form>
    </main>`);
  const input = document.getElementById("codigo");
  input.addEventListener("input", () => { if (input.value.length === 6) input.form.requestSubmit(); });
  document.getElementById("otro").onclick = () => pantallaEntrar(correo);
  document.getElementById("f-codigo").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await db.auth.verifyOtp({ email: correo, token: input.value.trim(), type: "email" });
    if (error) { input.value = ""; return aviso("Ese código no es correcto o ya venció. Pide otro con “Usar otro correo”.", "error"); }
    location.hash = "#/hoy";
  };
}

// ---------- piezas comunes ----------
const ICONO_BOLSA = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M6 8h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 8V7a3 3 0 0 1 6 0v1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const foto = (src, clase = "miniatura") => src
  ? `<img class="${clase}" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=&quot;${clase} vacia&quot;>${ICONO_BOLSA.replace(/"/g, "&quot;")}</span>'">`
  : `<span class="${clase} vacia">${ICONO_BOLSA}</span>`;
const esqueleto = (titulo, n = 3) => `<main><p class="ceja">${esc(titulo)}</p><div class="esqueleto titulo-esq"></div>${"<div class='esqueleto tarjeta-esq'></div>".repeat(n)}</main>`;

/** Compartir por WhatsApp (o el menú del teléfono) con foto/precio/liga. */
function compartirBoton(texto, url, etiqueta = "Mandar a la familia") {
  return `<button class="boton chico compartir" data-texto="${esc(texto)}" data-url="${esc(url || "")}">${esc(etiqueta)}</button>`;
}
function activarCompartir() {
  document.querySelectorAll(".compartir").forEach((b) => (b.onclick = async () => {
    const texto = b.dataset.texto, url = b.dataset.url;
    if (navigator.share) { try { await navigator.share({ title: "Cazador de Ofertas", text: texto, url: url || undefined }); return; } catch (e) { if (e.name === "AbortError") return; } }
    window.open(`https://wa.me/?text=${encodeURIComponent(url ? `${texto}\n${url}` : texto)}`, "_blank");
  }));
}

/** Franquicia de residentes de la frontera al cruzar por tierra: US$150 por persona al día (artículos personales). */
function notaFranquicia(o) {
  if ((o.moneda || "").toUpperCase() !== "USD" || o.precio_hoy == null) return "";
  return o.precio_hoy <= 150
    ? `<p class="franquicia ok">Si lo cruzas por la garita, cabe en tu franquicia de US$150 por persona al día.</p>`
    : `<p class="franquicia">Pasa de la franquicia de US$150 por persona al día: al cruzarlo hay que declararlo y pagar impuestos.</p>`;
}

/** Temporadas de ofertas 2026 (fechas fijas del calendario comercial). */
const TEMPORADAS = [
  { nombre: "Buen Fin", inicio: "2026-11-13", fin: "2026-11-17" },
  { nombre: "Black Friday", inicio: "2026-11-27", fin: "2026-11-27" },
  { nombre: "Cyber Monday", inicio: "2026-11-30", fin: "2026-11-30" },
];
function proximaTemporada() {
  const hoy = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Tijuana" })); hoy.setHours(0, 0, 0, 0);
  for (const t of TEMPORADAS) {
    const ini = new Date(t.inicio + "T00:00:00"), fin = new Date(t.fin + "T23:59:00");
    if (hoy <= fin) {
      const dias = Math.round((ini - hoy) / 86400000);
      return { ...t, dias, enCurso: dias <= 0 };
    }
  }
  return null;
}

// ---------- mi lista ----------
function fechaHoy() {
  const t = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Tijuana" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const atajosPrecio = () => `
  <div class="atajos">
    <a class="atajo principal-atajo" href="#/escanear">${ICONO_CAMARA}<span><b>Escanear un producto</b><small>Te digo si es buen precio y dónde está más barato</small></span></a>
    <button class="atajo" type="button" id="pegar-liga">${ICONO_LIGA}<span><b>Pegar liga</b><small>¿Lo vi más caro?</small></span></button>
    <a class="atajo" href="#/super">${ICONO_CARRITO}<span><b>Súper</b><small>¿Dónde me sale más barato?</small></span></a>
  </div>`;
/** "Pegar liga": lee el portapapeles si el teléfono deja; si no, enfoca el campo para pegar a mano. */
function activarPegarLiga(campo) {
  const b = document.getElementById("pegar-liga");
  if (!b) return;
  b.onclick = async () => {
    try {
      const t = await navigator.clipboard.readText();
      const liga = (t || "").match(/https?:\/\/\S+/)?.[0];
      if (liga) { location.hash = `#/liga/${encodeURIComponent(liga)}`; return; }
      aviso("Lo que copiaste no es una liga. Copia la liga y vuelve a tocar.");
    } catch {
      if (campo) { campo.focus(); aviso("Mantén presionado aquí y toca «Pegar»."); }
      else location.hash = "#/agregar";
    }
  };
}

async function pantallaHoy() {
  pintar(esqueleto("Mi lista") + barra("hoy"));
  const desde = new Date(Date.now() - 90 * 86400000).toISOString();
  const [segs, sols, perfil] = await Promise.all([
    db.from("seguimientos")
      .select("id,para,precio_objetivo,precio_justo_max,no_comprar,fecha_limite,lado,producto_id,productos(nombre,moneda_referencia,imagen,ligas),veredictos(*)")
      .eq("activo", true).order("creado"),
    db.from("solicitudes").select("id,texto,estado,actualizado,creado")
      .in("estado", ["pendiente", "buscando", "lista", "sin_resultado"]).order("creado", { ascending: false }),
    db.from("perfiles").select("nombre").eq("id", usuario.id).single(),
  ]);
  const uso = await leerUso();
  const casasG = await db.from("casas_guardadas").select("estado,revision");
  if (segs.error) return pintar(`<main><h1>No se pudo cargar</h1><p class="suave">Revisa tu internet y vuelve a abrir.</p><button class="boton principal" onclick="location.reload()">Intentar otra vez</button></main>${barra("hoy")}`);
  const lista = segs.data.map((s) => ({ ...s, v: Array.isArray(s.veredictos) ? s.veredictos[0] : s.veredictos }));
  // Precio más bajo de los últimos 90 días de cada producto
  const ids = [...new Set(lista.map((s) => s.producto_id))];
  const minimos = {};
  if (ids.length) {
    const { data: ps } = await db.from("precios").select("producto_id,precio_mxn").in("producto_id", ids).gte("fecha", desde);
    for (const r of ps || []) if (r.precio_mxn != null) minimos[r.producto_id] = Math.min(minimos[r.producto_id] ?? Infinity, Number(r.precio_mxn));
  }
  const orden = { "Comprar ya": 0, "Precio justo": 1, "Vigilando": 2, "Sin datos": 3, "No comprar": 4 };
  lista.sort((a, b) => (orden[a.v?.veredicto] ?? 3) - (orden[b.v?.veredicto] ?? 3));
  const ofertas = lista.filter((s) => s.v?.veredicto === "Comprar ya" && s.v.mejor_url);
  const oferta = ofertas[0];
  const nombre = (perfil.data?.nombre || "").split(/[.\s]/)[0];
  const saludo = nombre ? `Hola, ${esc(nombre.charAt(0).toUpperCase() + nombre.slice(1))}` : "Hola";
  const listas = (sols.data || []).filter((s) => s.estado === "lista").length;

  const heroe = oferta ? `
    <a class="heroe" href="#/producto/${oferta.id}">
      <div class="heroe-fila">${foto(oferta.productos?.imagen, "miniatura grande")}
        <div><p class="ceja">Hoy sí conviene comprar</p><h2>${esc(oferta.productos?.nombre || "")}</h2></div></div>
      <p class="precio">${precio(oferta.v.mejor_precio, oferta.v.mejor_moneda)}</p>
      <p>en ${esc(oferta.v.mejor_tienda)}${oferta.v.mejor_moneda === "USD" ? ` · ≈ ${pesos(oferta.v.mejor_precio_mxn)}` : ""}</p>
      <span class="boton claro">Ver detalles</span>
    </a>` : "";

  const t = proximaTemporada();
  const temporada = t ? `<div class="aviso-temporada"><span>${t.enCurso ? `<b>Hoy es ${esc(t.nombre)}.</b> Buen día para comparar antes de comprar.` : `<b>${esc(t.nombre)}</b> en ${t.dias} ${t.dias === 1 ? "día" : "días"}. Ahí suelen bajar los precios: no compres caro antes.`}</span></div>` : "";

  const solicitudes = (sols.data || []).map((s) => {
    const lista = s.estado === "lista";
    const sin = s.estado === "sin_resultado";
    return `<div class="sol-envoltura"><a class="tarjeta solicitud ${lista ? "lista" : sin ? "" : "buscando"}" href="#/solicitud/${s.id}">
      <span class="ceja">${lista ? "¡Ya están tus opciones!" : sin ? "No encontré algo bueno" : `<span class="punto"></span>Buscando opciones…`}</span>
      <span class="titulo">“${esc(s.texto)}”</span>
      <span class="suave">${lista ? "Toca para elegir." : sin ? "Toca para ver por qué." : `${cuandoLlega(s.creado)}. Te aviso en el celular.`}</span>
    </a><button class="quitar-sol" data-id="${s.id}" aria-label="Quitar “${esc(s.texto)}” de mi lista">Quitar</button></div>`;
  }).join("");
  const nSols = (sols.data || []).length;
  const bloqueSols = nSols ? `<div class="fila-seccion"><h2 class="seccion">Mis búsquedas</h2>${nSols > 1 ? `<button class="boton chico" id="quitar-todas">Quitar todas</button>` : ""}</div>${solicitudes}` : "";

  const tarjetas = lista.map((s) => {
    const faltan = diasPara(s.fecha_limite);
    const min = minimos[s.producto_id];
    return `<a class="tarjeta producto" href="#/producto/${s.id}">
      ${foto(s.productos?.imagen)}
      <span class="producto-info">
        <span class="titulo dos-lineas">${esc(s.productos?.nombre || "Producto")}</span>
        <span class="precio-linea">${s.v?.mejor_precio != null ? precio(s.v.mejor_precio, s.v.mejor_moneda) : `<span class="suave">Todavía sin precio</span>`}</span>
        ${insignia(s.v?.veredicto)}
        <span class="suave pequeno">${s.v?.mejor_tienda ? esc(s.v.mejor_tienda) : ""}${min && min !== Infinity ? ` · más bajo en 90 días: ${pesos(min)}` : ""}</span>
        ${s.para || (faltan != null && faltan >= 0) ? `<span class="suave pequeno">${s.para ? `Para ${esc(s.para)}` : ""}${s.para && faltan != null && faltan >= 0 ? " · " : ""}${faltan != null && faltan >= 0 ? `faltan ${faltan} días` : ""}</span>` : ""}
      </span>
    </a>`;
  }).join("");

  const chips = [ofertas.length ? `<span class="chip-resumen verde">${ofertas.length} para comprar</span>` : "",
    listas ? `<span class="chip-resumen azul">${listas} con opciones nuevas</span>` : "",
    lista.length ? `<span class="chip-resumen">${lista.length} vigilando</span>` : ""].join("");

  pintar(`
    <main>
      <p class="ceja">${esc(fechaHoy())}</p>
      <h1>${saludo}</h1>
      ${atajosPrecio()}
      ${uso?.pausado ? `<p class="nota">Tu cuenta está en pausa: no se hacen búsquedas ni se vigilan precios. Habla con Mauricio para reactivarla.</p>` : ""}
      ${chips ? `<div class="resumen">${chips}</div>` : ""}
      ${temporada}
      ${heroe}
      ${bloqueSols}
      ${tarjetas ? `<h2 class="seccion">Lo que vigilo</h2>${tarjetas}` : ""}
      ${!casasG.error && (casasG.data || []).length ? (() => {
        const cs = casasG.data, activas = cs.filter((c) => c.estado !== "descartada");
        const novedades = cs.filter((c) => c.revision && (c.revision.disponible === false || (c.revision.precio_anterior && c.revision.precio !== c.revision.precio_anterior))).length;
        const visitar = cs.filter((c) => c.estado === "visitar").length;
        return `<a class="tarjeta enlace-tarjeta casas-enlace" href="#/casas"><span class="titulo">Casas que estoy viendo</span>
          <span class="suave">${activas.length} ${activas.length === 1 ? "casa" : "casas"}${visitar ? ` · ${visitar} para visitar` : ""}${novedades ? ` · <b>${novedades} con cambios</b>` : ""}</span></a>`;
      })() : ""}
      ${!tarjetas && !solicitudes ? `<section class="vacio">${ICONO_BOLSA}<p><b>Todavía no vigilas nada.</b></p><p class="suave">Toca <b>Buscar algo</b> y escribe lo que quieres comprar, como lo dirías en voz alta.</p><a class="boton principal" href="#/agregar">Buscar algo</a></section>` : ""}
      <p class="suave pequeno centro">Revisamos los precios solos todos los días.${uso?.invitado ? (uso.saldo !== undefined ? `<br>Te quedan <b>${Math.max(uso.saldo, 0)} créditos</b> este mes · <a href="#/ajustes">ver detalle</a>` : `<br>Este mes llevas ${uso.mis_busquedas} de ${uso.mi_cupo} búsquedas y vigilas ${uso.mis_vigilados} de ${uso.mi_tope} productos.`) : ""}</p>
    </main>${barra("hoy")}`);
  activarPegarLiga(null);
  // Quitar búsquedas de la lista (aunque no se haya elegido ninguna opción)
  const quitar = async (ids, pregunta) => {
    if (!ids.length || !confirm(pregunta)) return;
    const { error } = await db.from("solicitudes").update({ estado: "cancelada" }).in("id", ids);
    if (error) return aviso(mensajeBase(error, "No se pudo quitar. Intenta otra vez."), "error");
    aviso(ids.length > 1 ? "Listo, quité todas tus búsquedas." : "Listo, la quité de tu lista.");
    pantallaHoy();
  };
  document.querySelectorAll(".quitar-sol").forEach((b) => (b.onclick = () => quitar([Number(b.dataset.id)], "¿Quitar esta búsqueda de tu lista?")));
  const todas = document.getElementById("quitar-todas");
  if (todas) todas.onclick = () => quitar((sols.data || []).map((s) => s.id), `¿Quitar las ${nSols} búsquedas de tu lista? Sus opciones ya no se van a mostrar.`);
}

// ---------- detalle ----------
async function pantallaProducto(id) {
  pintar(`<main><a class="volver" href="#/hoy">‹ Mi lista</a><div class="esqueleto foto-esq"></div><div class="esqueleto tarjeta-esq"></div></main>`);
  const { data: s, error } = await db.from("seguimientos")
    .select("*,productos(*),veredictos(*)").eq("id", id).single();
  if (error || !s) return pintar(`<main><a class="volver" href="#/hoy">‹ Mi lista</a><h1>No encontré este producto</h1></main>`);
  const v = Array.isArray(s.veredictos) ? s.veredictos[0] : s.veredictos;
  const p = s.productos;
  const desde = new Date(Date.now() - 90 * 86400000).toISOString();
  const { data: hist } = await db.from("precios").select("fecha,precio_mxn").eq("producto_id", p.id).gte("fecha", desde).order("fecha");
  const usd = p.moneda_referencia === "USD";
  const umbral = (x) => (x == null ? "—" : usd ? dolares(x) : pesos(x));
  const tiendas = (v?.detalle || []).map((t) => {
    const notas = [t.pais === "us" ? "EE. UU." : "México", t.disponible === false ? "agotado" : "", t.inflado ? "subió antes del descuento" : "", t.vendedor_dudoso ? "vendedor no confiable" : ""].filter(Boolean).join(" · ");
    const mejor = v.mejor_url && t.url === v.mejor_url;
    return `<li class="${mejor ? "mejor" : ""}">
      <span><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.tienda)}</a><span class="suave pequeno">${esc(notas)}</span></span>
      <span class="num">${t.error ? `<span class="suave pequeno">${esc(t.error)}</span>` : precio(t.precio, t.moneda, t.real_mxn)}</span>
    </li>`;
  }).join("");
  const liga = v?.mejor_url || (p.ligas || [])[0];
  const textoCompartir = `${p.nombre}${v?.mejor_precio != null ? ` — ${v.mejor_moneda === "USD" ? dolares(v.mejor_precio) : pesos(v.mejor_precio)} en ${v.mejor_tienda}` : ""}`;

  pintar(`
    <main>
      <a class="volver" href="#/hoy">‹ Mi lista</a>
      ${p.imagen ? `<img class="foto-detalle" src="${esc(p.imagen)}" alt="${esc(p.nombre)}" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
      <p class="ceja">${s.para ? `Para ${esc(s.para)}` : "Vigilando"}</p>
      <h1 class="h1-producto">${esc(p.nombre)}</h1>
      <section class="tarjeta">
        <span class="cabeza"><span class="titulo">Hoy</span>${insignia(v?.veredicto)}</span>
        <p class="precio-grande">${v?.mejor_precio != null ? precio(v.mejor_precio, v.mejor_moneda, v.mejor_precio_mxn) : "Sin precio"}</p>
        <p class="suave">${esc(v?.razon || "Todavía no revisamos este producto. La siguiente revisión es esta madrugada.")}</p>
        ${v?.mejor_moneda === "USD" ? notaFranquicia({ moneda: "USD", precio_hoy: v.mejor_precio }) : ""}
        ${liga ? `<a class="boton principal" href="${esc(liga)}" target="_blank" rel="noopener">${v?.mejor_tienda ? `Ir a ${esc(v.mejor_tienda)}` : "Ver en la tienda"} ↗</a>` : ""}
        ${compartirBoton(textoCompartir, liga)}
      </section>
      <section class="tarjeta pila">
        <span class="titulo">Avísame si baja a…</span>
        <p class="suave">Te aviso en el celular cuando llegue a este precio o menos.</p>
        <form id="f-meta" class="fila-meta">
          <span class="moneda">${usd ? "US$" : "$"}</span>
          <input id="meta" inputmode="decimal" value="${s.precio_objetivo ?? ""}" aria-label="Precio meta">
          <button class="boton principal" type="submit">Guardar</button>
        </form>
      </section>
      ${grafica(hist || [])}
      <section class="tarjeta">
        <span class="titulo">Cómo leemos el precio</span>
        <ul class="umbrales">
          <li><span>${insignia("Comprar ya")}</span><span>${umbral(s.precio_objetivo)} o menos</span></li>
          <li><span>${insignia("Precio justo")}</span><span>hasta ${umbral(s.precio_justo_max)}</span></li>
          <li><span>${insignia("No comprar")}</span><span>${umbral(s.no_comprar)} o más</span></li>
        </ul>
      </section>
      ${tiendas ? `<section class="tarjeta"><span class="titulo">Tiendas</span><ul class="tiendas">${tiendas}</ul></section>` : ""}
      <button class="boton" id="dejar">Ya no vigilar este producto</button>
    </main>${barra("")}`);
  activarCompartir();
  document.getElementById("f-meta").onsubmit = async (e) => {
    e.preventDefault();
    const valor = Number(String(document.getElementById("meta").value).replace(/[^0-9.]/g, ""));
    if (!valor) return aviso("Escribe un precio, por ejemplo 300.");
    const cambios = { precio_objetivo: valor };
    if (s.precio_justo_max != null && s.precio_justo_max < valor) cambios.precio_justo_max = valor;
    const { error } = await db.from("seguimientos").update(cambios).eq("id", s.id);
    if (error) return aviso("No se pudo guardar.", "error");
    aviso(`Listo: te aviso cuando baje a ${usd ? dolares(valor) : pesos(valor)} o menos.`);
    pantallaProducto(id);
  };
  document.getElementById("dejar").onclick = async () => {
    if (!confirm("¿Dejar de vigilar este producto?")) return;
    const { error } = await db.from("seguimientos").update({ activo: false }).eq("id", s.id);
    if (error) return aviso("No se pudo. Intenta otra vez.", "error");
    aviso("Listo, ya no lo vigilamos.");
    location.hash = "#/hoy";
  };
}

function grafica(filas) {
  const porDia = new Map();
  for (const f of filas) {
    if (f.precio_mxn == null) continue;
    const d = f.fecha.slice(0, 10);
    porDia.set(d, Math.min(porDia.get(d) ?? Infinity, Number(f.precio_mxn)));
  }
  const pts = [...porDia.values()];
  if (pts.length < 2) return `<section class="tarjeta"><span class="titulo">Cómo se ha movido</span><p class="suave">Necesitamos unos días de precios para dibujar la gráfica.</p></section>`;
  const lo = Math.min(...pts), hi = Math.max(...pts), r = hi - lo || 1, w = 320, h = 90;
  const linea = pts.map((p, i) => `${(i * w / (pts.length - 1)).toFixed(1)},${(h - 8 - (p - lo) / r * (h - 16)).toFixed(1)}`).join(" ");
  return `<section class="tarjeta">
    <span class="titulo">Cómo se ha movido (mejor precio de cada día)</span>
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Precio de ${pesos(pts[0])} a ${pesos(pts.at(-1))}" preserveAspectRatio="none">
      <defs><linearGradient id="relleno" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--oro)" stop-opacity=".22"/><stop offset="1" stop-color="var(--oro)" stop-opacity="0"/></linearGradient></defs>
      <polygon points="0,${h} ${linea} ${w},${h}" fill="url(#relleno)"/>
      <polyline points="${linea}" fill="none" stroke="var(--tinta)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
    <span class="suave pequeno">Más bajo: ${pesos(lo)} · Más alto: ${pesos(hi)} · ${pts.length} días</span>
  </section>`;
}

// ---------- buscar algo ----------
let flujo = null; // {texto, categoria, preguntas, respuestas, elegidas, para, paraElegido, notas, entendi}
const BORRADOR = "borrador-busqueda";

function guardarBorrador() {
  if (!flujo) return;
  try {
    localStorage.setItem(BORRADOR, JSON.stringify({ ...flujo, categoria: undefined, preguntas: undefined, aplicarTalla: undefined, tallasDe: undefined, elegidas: [...flujo.elegidas], guardado: Date.now() }));
  } catch {}
}
function leerBorrador() {
  try {
    const b = JSON.parse(localStorage.getItem(BORRADOR) || "null");
    if (!b || Date.now() - b.guardado > 3 * 86400000) return null;
    return b;
  } catch { return null; }
}
function borrarBorrador() { try { localStorage.removeItem(BORRADOR); } catch {} }

function nuevoFlujo(texto, antes = null) {
  const f = antes ? { ...antes, texto, elegidas: new Set(antes.elegidas || []) } : { texto, respuestas: {}, elegidas: new Set(), para: "", paraElegido: false, notas: "" };
  recalcular(f);
  return f;
}
/** Vuelve a leer la frase: categoría, preguntas y lo que ya dijo (sin pisar lo que eligió a mano). */
function recalcular(f) {
  f.categoria = esLiga(f.texto) ? { id: "liga", nombre: "Liga" } : detectar(f.texto);
  f.preguntas = f.categoria.id === "liga" ? [] : preguntasPara(f.categoria, f.texto);
  const e = f.categoria.id === "liga" ? { respuestas: {}, para: "", etiquetas: [] } : entender(f.texto, f.categoria);
  for (const k of Object.keys(f.respuestas)) if (!f.elegidas.has(k)) delete f.respuestas[k];
  for (const [k, v] of Object.entries(e.respuestas)) if (!f.elegidas.has(k)) f.respuestas[k] = v;
  if (!f.paraElegido) f.para = e.para;
  f.entendi = e.etiquetas;
}

// ---------- 1. ¿Qué quieres comprar? ----------
async function pantallaAgregar(textoInicial = "") {
  const borrador = !textoInicial && leerBorrador();
  pintar(`
    <main>
      <a class="volver" href="#/hoy">‹ Mi lista</a>
      <h1>¿Qué quieres comprar?</h1>
      <p class="suave">Escríbelo o díctalo como se lo dirías a alguien. En segundos te enseño los precios de México y Estados Unidos.</p>
      ${borrador ? `<button class="tarjeta borrador" id="seguir"><span class="suave pequeno">Te quedaste a medias</span><span class="titulo">“${esc(borrador.texto)}”</span><span class="enlace-falso">Continuar donde me quedé</span></button>` : ""}
      ${atajosPrecio()}
      <form id="f-que" class="pila">
        <div class="campo-voz">
          <textarea id="que" rows="3" required placeholder="Ej. Una tele de 55 pulgadas para mi papá, que no pase de 8 mil pesos">${esc(textoInicial)}</textarea>
          <div id="voz" class="voz" hidden></div>
        </div>
        <button type="button" id="mic" class="boton microfono-boton" hidden>${ICONO_MIC}<span>Dictar con mi voz</span></button>
        <ul id="sugerencias" class="sugerencias" role="listbox" aria-label="Sugerencias" hidden></ul>
        <button class="boton principal" type="submit">Buscar</button>
      </form>
      <h2 class="seccion">O empieza por aquí</h2>
      <div class="inicios">
        ${INICIOS.map((c) => `<button type="button" class="inicio" data-t="${esc(c.texto)}">${esc(c.etiqueta)}</button>`).join("")}
      </div>
      <div id="recientes"></div>
      <p class="suave pequeno">También puedes pegar aquí la liga de una tienda o de un anuncio de auto (Marketplace, Copart…) y te digo si el precio es bueno.</p>
    </main>${barra("agregar")}`);
  const que = document.getElementById("que");
  const ir = (texto) => {
    texto = texto.trim();
    if (!texto) return;
    // Productos: la lista al instante. Casas, autos y ligas siguen con sus preguntas.
    const cat = esLiga(texto) ? { id: "liga" } : detectar(texto);
    if (cat.id === "liga" && !/(copart|iaai|marketplace|facebook\.com\/marketplace|autos\.mercadolibre|seminuevos|cars\.com|carfax)/i.test(texto)) {
      flujo = null; borrarBorrador();
      location.hash = `#/liga/${encodeURIComponent(texto)}`;
      return;
    }
    if (cat.id === "auto") {
      flujo = null; borrarBorrador();
      location.hash = `#/autos/${encodeURIComponent(texto)}`;
      return;
    }
    if (!["casa", "auto", "liga"].includes(cat.id)) {
      flujo = null; borrarBorrador();
      location.hash = `#/resultados/${encodeURIComponent(texto)}`;
      return;
    }
    flujo = nuevoFlujo(texto, flujo && flujo.texto !== texto ? flujo : null);
    guardarBorrador();
    location.hash = "#/afinar";
  };
  if (borrador) document.getElementById("seguir").onclick = () => {
    flujo = nuevoFlujo(borrador.texto, borrador);
    location.hash = "#/afinar";
  };
  document.querySelectorAll(".inicio").forEach((c) => (c.onclick = () => { flujo = null; ir(c.dataset.t); }));
  // Sugerencias mientras escribe y búsquedas anteriores para repetirlas
  const lista = document.getElementById("sugerencias");
  let extras = [];
  Promise.all([
    db.from("productos").select("nombre").eq("activo", true),
    db.from("solicitudes").select("texto").order("creado", { ascending: false }).limit(12),
  ]).then(([p, s]) => {
    const previas = [...new Set((s.data || []).map((x) => x.texto.split(" · ")[0]))];
    extras = [...previas, ...(p.data || []).map((x) => x.nombre)];
    const cont = document.getElementById("recientes");
    if (cont && previas.length) {
      cont.innerHTML = `<h2 class="seccion">Buscaste antes</h2><div class="chips">${previas.slice(0, 5).map((t) => `<button type="button" class="chip reciente">${esc(t)}</button>`).join("")}</div>`;
      cont.querySelectorAll(".reciente").forEach((c) => (c.onclick = () => { que.value = c.textContent; que.focus(); que.dispatchEvent(new Event("input")); }));
    }
  });
  que.addEventListener("input", () => {
    const ops = esLiga(que.value) ? [] : sugerir(que.value, extras);
    lista.hidden = !ops.length;
    const t = que.value.trim();
    lista.innerHTML = ops.map((o) => {
      const i = quitarAcentos(o.toLowerCase()).indexOf(quitarAcentos(t.toLowerCase()));
      const html = i >= 0 ? `${esc(o.slice(0, i))}<span class="ya">${esc(o.slice(i, i + t.length))}</span><b>${esc(o.slice(i + t.length))}</b>` : `<b>${esc(o)}</b>`;
      return `<li><button type="button" class="sugerencia" data-v="${esc(o)}">${html}</button></li>`;
    }).join("");
    lista.querySelectorAll(".sugerencia").forEach((b) => (b.onclick = () => { que.value = b.dataset.v; lista.hidden = true; ir(que.value); }));
  });
  activarMicrofono(que, document.getElementById("mic"), document.getElementById("voz"));
  activarPegarLiga(que);
  document.getElementById("f-que").onsubmit = (e) => { e.preventDefault(); detenerVoz(); ir(que.value); };
}

// ---------- dictado por voz: un toque empieza, otro toque termina ----------
const ICONO_MIC = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
let detenerVoz = () => {};

function activarMicrofono(campo, boton, panel) {
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!boton) return;
  boton.hidden = false;
  if (!Reco) {
    boton.onclick = () => aviso("Este teléfono no deja dictar aquí. Toca el micrófono de tu teclado para dictar.");
    return;
  }
  const android = /android/i.test(navigator.userAgent);
  let activo = false, reco = null, previo = "", confirmado = "", inicio = 0, reloj = null, limite = null;

  const pintarPanel = (provisional = "") => {
    const seg = Math.floor((Date.now() - inicio) / 1000);
    panel.innerHTML = `<span class="onda" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="voz-texto">${provisional ? `<span class="suave">${esc(provisional)}</span>` : "Te escucho… habla con calma."}</span>
      <span class="voz-tiempo">${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}</span>`;
  };
  const escribir = (provisional = "") => {
    campo.value = limpiarDictado([previo, confirmado, provisional].filter(Boolean).join(" "));
    pintarPanel(provisional);
  };
  const escuchar = () => {
    reco = new Reco();
    reco.lang = "es-MX";
    reco.interimResults = true;
    reco.maxAlternatives = 1;
    // En Android el modo continuo repite palabras; ahí escuchamos por frases y volvemos a empezar solos.
    reco.continuous = !android;
    reco.onresult = (e) => {
      let provisional = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) confirmado = [confirmado, t].filter(Boolean).join(" ");
        else provisional += " " + t;
      }
      escribir(provisional.trim());
    };
    reco.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        terminar();
        aviso("Necesito permiso para usar el micrófono. Revisa los permisos del navegador o usa el micrófono del teclado.", "error");
      } else if (e.error === "network") {
        terminar();
        aviso("El dictado necesita internet. Revisa tu conexión o usa el micrófono del teclado.", "error");
      }
      // "no-speech" y "aborted": no pasa nada, se vuelve a escuchar solo
    };
    reco.onend = () => { if (activo) setTimeout(() => { if (activo) try { escuchar(); } catch { terminar(); } }, 120); };
    try { reco.start(); } catch { /* ya estaba escuchando */ }
  };
  const terminar = () => {
    if (!activo) return;
    activo = false;
    clearInterval(reloj); clearTimeout(limite);
    try { reco && reco.stop(); } catch {}
    campo.value = limpiarDictado(campo.value);
    panel.hidden = true;
    boton.classList.remove("escuchando");
    boton.innerHTML = `${ICONO_MIC}<span>Dictar con mi voz</span>`;
    boton.setAttribute("aria-pressed", "false");
    campo.dispatchEvent(new Event("input"));
    if (navigator.vibrate) navigator.vibrate(15);
  };
  detenerVoz = terminar;
  boton.onclick = () => {
    if (activo) return terminar();
    activo = true;
    previo = campo.value.trim(); confirmado = ""; inicio = Date.now();
    boton.classList.add("escuchando");
    boton.innerHTML = `<span class="cuadro" aria-hidden="true"></span><span>Ya terminé</span>`;
    boton.setAttribute("aria-pressed", "true");
    panel.hidden = false;
    pintarPanel();
    reloj = setInterval(() => pintarPanel(panel.querySelector(".voz-texto .suave")?.textContent || ""), 1000);
    limite = setTimeout(() => { terminar(); aviso("Paré de escuchar después de 2 minutos. Revisa el texto."); }, 120000);
    if (navigator.vibrate) navigator.vibrate(15);
    escuchar();
  };
  window.addEventListener("hashchange", terminar, { once: true });
}

// ---------- 2. Afinar: todas las preguntas en una sola pantalla ----------
async function pantallaAfinar() {
  if (!flujo) {
    const b = leerBorrador();
    if (!b) return pantallaAgregar();
    flujo = nuevoFlujo(b.texto, b);
  }
  const f = flujo;
  const liga = f.categoria.id === "liga";
  const esta = (k, v) => Array.isArray(f.respuestas[k]) ? f.respuestas[k].includes(v) : f.respuestas[k] === v;
  const elegido = (q, o) => esta(q.clave, o.valor);
  const multiples = new Set(f.preguntas.filter((q) => q.multiple).map((q) => q.clave));
  const libre = (q) => f.respuestas[q.clave] && !q.multiple && !q.opciones.some((o) => o.valor === f.respuestas[q.clave]) ? f.respuestas[q.clave] : "";
  const preguntas = f.preguntas.map((q) => `
    <section class="pregunta" data-q="${esc(q.clave)}">
      <h2>${esc(q.texto)}</h2>
      ${q.opciones.length ? `<div class="elecciones ${q.opciones.some((o) => o.ayuda) ? "con-ayuda" : ""}">
        ${q.opciones.map((o) => `<button type="button" class="eleccion" aria-pressed="${elegido(q, o)}" data-q="${esc(q.clave)}" data-v="${esc(o.valor)}">
          <span class="eleccion-nombre">${esc(o.etiqueta)}</span>${o.ayuda ? `<span class="eleccion-ayuda">${esc(o.ayuda)}</span>` : ""}</button>`).join("")}
      </div>` : ""}
      ${q.tipo === "texto" ? `<input class="respuesta-libre" data-q="${esc(q.clave)}" autocomplete="off" value="${esc(libre(q))}" placeholder="${esc(q.placeholder || "Escríbelo aquí")}" aria-label="${esc(q.texto)}">` : ""}
    </section>`).join("");

  pintar(`
    <main class="afinar">
      <a class="volver" href="#/agregar" id="cambiar">‹ Cambiar lo que busco</a>
      <p class="ceja">${esc(liga ? "Revisar un precio" : f.categoria.id === "otro" ? "Tu búsqueda" : f.categoria.nombre)}</p>
      <h1 class="h1-busqueda">“${esc(f.texto)}”</h1>
      ${f.entendi?.length ? `<div class="entendi"><span>Ya entendí:</span>${f.entendi.map((t) => `<span class="chip-resumen">${esc(t)}</span>`).join("")}</div>` : ""}
      ${preguntas.trim() ? `<p class="suave">Toca lo que aplique. Puedes cambiar cualquier respuesta antes de buscar; lo que dejes sin elegir lo decido yo.</p>` : ""}
      ${preguntas}
      <section class="pregunta">
        <h2>¿Para quién es?</h2>
        <div class="elecciones" id="personas">
          <button type="button" class="eleccion persona" aria-pressed="${!f.para}" data-p=""><span class="eleccion-nombre">Para mí</span></button>
        </div>
        <input id="para" class="respuesta-libre" autocomplete="off" placeholder="O escribe para quién: mi papá, mi nieta…" value="">
      </section>
      <section class="pregunta">
        <h2>¿Algo más que deba saber?</h2>
        <textarea id="notas" rows="2" placeholder="Opcional. Ej. que sea fácil de usar, que sea color negro, que llegue antes de Navidad">${esc(f.notas || "")}</textarea>
      </section>
    </main>
    <div class="pie-afinar">
      <p id="resumen" class="resumen-texto"></p>
      <button class="boton principal" id="buscar">Buscar mis opciones <span class="costo">· 10 créditos</span></button>
    </div>`);

  // Personas a las que ya les ha buscado, para elegirlas con un toque
  const personas = document.getElementById("personas");
  const pintarPersonas = (nombres) => {
    personas.querySelectorAll(".persona:not([data-p=''])").forEach((b) => b.remove());
    if (f.para && !nombres.includes(f.para)) nombres = [...nombres, f.para];
    for (const n of nombres) personas.insertAdjacentHTML("beforeend", `<button type="button" class="eleccion persona" aria-pressed="${f.para === n}" data-p="${esc(n)}"><span class="eleccion-nombre">${esc(n)}</span></button>`);
    personas.querySelectorAll(".persona").forEach((b) => (b.onclick = () => {
      f.para = b.dataset.p; f.paraElegido = true;
      document.getElementById("para").value = "";
      if (f.aplicarTalla) f.aplicarTalla();
      actualizar();
    }));
  };
  const fijas = ["Mi papá", "Mi mamá"];
  pintarPersonas(fijas);
  // Tallas guardadas: las mías ("") y las que me compartió la familia (por nombre)
  const tallasDe = {};
  const seccionTalla = document.querySelector('.pregunta[data-q="talla"]');
  if (seccionTalla) seccionTalla.insertAdjacentHTML("beforeend", `<p id="nota-talla" class="nota-talla" hidden></p>`);
  function aplicarTalla() {
    if (f.categoria.id !== "ropa" || f.elegidas.has("talla")) return;
    const datos = tallasDe[f.para || ""];
    const t = tallaQueAplica(datos, `${f.texto} ${f.respuestas.prenda || ""}`);
    const nota = document.getElementById("nota-talla");
    const campo = document.querySelector('.respuesta-libre[data-q="talla"]');
    if (t) {
      f.respuestas.talla = t; f.tallaGuardada = true;
      if (campo) campo.value = t;
      if (nota) { nota.hidden = false; nota.textContent = `Usé la talla guardada ${f.para ? `de ${f.para}` : "tuya"}. Puedes cambiarla.`; }
    } else if (f.tallaGuardada) {
      delete f.respuestas.talla; f.tallaGuardada = false;
      if (campo) campo.value = "";
      if (nota) nota.hidden = true;
    }
  }
  f.aplicarTalla = aplicarTalla;
  Promise.all([
    db.from("solicitudes").select("para").order("creado", { ascending: false }).limit(30),
    db.from("seguimientos").select("para").eq("activo", true),
    db.rpc("familia"),
    db.from("tallas").select("usuario,datos"),
  ]).then(([a, b, fam, tal]) => {
    const familia = fam.data || [];
    const porUsuario = Object.fromEntries((tal.data || []).map((x) => [x.usuario, x.datos]));
    if (porUsuario[usuario.id]) tallasDe[""] = porUsuario[usuario.id];
    for (const m of familia) if (porUsuario[m.id]) tallasDe[m.nombre] = porUsuario[m.id];
    f.tallasDe = tallasDe;
    const nombres = [...new Set([...familia.map((m) => m.nombre), ...[...(a.data || []), ...(b.data || [])].map((x) => x.para).filter(Boolean)])];
    // "para mi papá" en la frase → la persona que ya tiene guardada como "Papá (Juan de Dios)"
    const clave = (t) => quitarAcentos(t.toLowerCase()).replace(/^mi /, "").split(/\W+/)[0];
    if (f.para && !f.paraElegido) f.para = nombres.find((n) => clave(n) === clave(f.para)) || f.para;
    const sinRepetir = fijas.filter((x) => !nombres.some((n) => clave(n) === clave(x)));
    pintarPersonas([...nombres, ...sinRepetir].slice(0, 8));
    aplicarTalla();
    actualizar();
  });

  const resumen = document.getElementById("resumen");
  function actualizar() {
    document.querySelectorAll(".eleccion[data-q]").forEach((b) => b.setAttribute("aria-pressed", String(esta(b.dataset.q, b.dataset.v))));
    document.querySelectorAll(".persona").forEach((b) => b.setAttribute("aria-pressed", String((f.para || "") === b.dataset.p)));
    const partes = [];
    for (const q of f.preguntas) {
      const v = f.respuestas[q.clave];
      if (!v || (Array.isArray(v) && !v.length)) continue;
      if (Array.isArray(v)) { partes.push(v.map((x) => (q.opciones.find((o) => o.valor === x)?.etiqueta || x).toLowerCase()).join(", ")); continue; }
      const texto = q.opciones.find((o) => o.valor === v)?.etiqueta || v;
      partes.push(q.clave === "presupuesto" && !q.opciones.some((o) => o.valor === v) ? `hasta ${texto}` : texto);
    }
    const faltan = f.preguntas.filter((q) => !q.multiple && !f.respuestas[q.clave]).length;
    partes.push(f.para ? `para ${f.para.replace(/^Mi /, "tu ")}` : "para ti");
    resumen.innerHTML = `<b>${esc(partes.join(", "))}</b>${faltan ? `<span> · ${faltan === 1 ? "1 pregunta la decido yo" : `${faltan} preguntas las decido yo`}</span>` : ""}`;
    guardarBorrador();
  }

  document.querySelectorAll(".eleccion[data-q]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.q;
    if (multiples.has(k)) {
      const lista = Array.isArray(f.respuestas[k]) ? f.respuestas[k] : [];
      f.respuestas[k] = lista.includes(b.dataset.v) ? lista.filter((x) => x !== b.dataset.v) : [...lista, b.dataset.v];
      f.elegidas.add(k);
    } else if (f.respuestas[k] === b.dataset.v) { delete f.respuestas[k]; f.elegidas.delete(k); }
    else { f.respuestas[k] = b.dataset.v; f.elegidas.add(k); }
    const libreInput = document.querySelector(`.respuesta-libre[data-q="${k}"]`);
    if (libreInput) libreInput.value = "";
    if (navigator.vibrate) navigator.vibrate(8);
    actualizar();
  }));
  document.querySelectorAll(".respuesta-libre[data-q]").forEach((i) => (i.oninput = () => {
    const v = i.value.trim();
    if (v) { f.respuestas[i.dataset.q] = v; f.elegidas.add(i.dataset.q); } else { delete f.respuestas[i.dataset.q]; f.elegidas.delete(i.dataset.q); }
    actualizar();
  }));
  document.getElementById("para").oninput = (e) => { f.para = e.target.value.trim(); f.paraElegido = true; actualizar(); };
  document.getElementById("notas").oninput = (e) => { f.notas = e.target.value; guardarBorrador(); };
  document.getElementById("cambiar").onclick = (e) => { e.preventDefault(); pantallaAgregar(f.texto); history.replaceState(null, "", "#/agregar"); };
  actualizar();

  const buscar = document.getElementById("buscar");
  buscar.onclick = async () => {
    buscar.disabled = true; buscar.textContent = "Mandando…";
    const respuestas = { ...f.respuestas };
    if (f.notas?.trim()) respuestas.notas = f.notas.trim();
    if (f.alInstante?.length) respuestas.al_instante = f.alInstante;
    const guardadas = f.tallasDe?.[f.para || ""];
    if (f.categoria.id === "ropa" && guardadas) respuestas.tallas_guardadas = guardadas;
    const fila = {
      texto: f.texto,
      categoria: f.categoria.id,
      respuestas,
      para: f.para || null,
      lado: respuestas.lado || { tj: "mx", bc: "mx", sd: "us" }[respuestas.zona]
        || (f.categoria.id === "casa" ? (/san diego|chula|estados unidos/i.test(`${respuestas.ciudad || ""} ${f.texto}`) ? "us" : "mx") : "ambos"),
    };
    const { data, error } = await db.from("solicitudes").insert(fila).select("id").single();
    if (error) { buscar.disabled = false; buscar.textContent = "Buscar mis opciones"; return aviso(mensajeBase(error, "No se pudo mandar. Revisa tu internet."), "error"); }
    borrarBorrador(); flujo = null;
    location.hash = `#/solicitud/${data.id}`;
  };
}

// ---------- 1b. Resultados al instante ----------
const ERRORES_RAPIDA = {
  SIN_GOOGLE: "Ya se usaron las búsquedas de Google de este mes. Se renuevan el día 1.",
  CUPO_FAMILIA: "La familia ya usó las búsquedas al instante de este mes. Se renuevan el día 1.",
  PAUSADO: "Tu cuenta está en pausa. Pídele a Mauricio que la active.",
  SIN_INVITACION: "Esta cuenta no tiene invitación.",
  SIN_CREDITOS: "No te alcanzan los créditos para buscar.",
  SIN_RESULTADOS: "Google no encontró nada con esas palabras.",
  SIN_SESION: "Se cerró tu sesión. Vuelve a entrar.",
};
const LADOS = { mx: "México", us: "Estados Unidos" };
let rapida = null;   // la búsqueda en pantalla (se conserva al volver de la tienda)

async function buscarRapido(cuerpo) {
  try {
    const { data, error } = await db.functions.invoke("buscar", { body: cuerpo });
    if (error) {
      let codigo = "FALLO";
      try { codigo = (await error.context.json()).error || codigo; } catch {}
      return { error: codigo };
    }
    return data;
  } catch {
    return { error: "SIN_INTERNET" };
  }
}

function tarjetaOferta(o, i, tc) {
  const usd = o.moneda === "USD";
  const tipo = o.estado !== "nuevo" ? `<span class="etiqueta aviso-et">${o.estado === "usado" ? "Usado" : "Reacondicionado"}</span>`
    : o.tipo_tienda === "confiable" ? `<span class="etiqueta buena">Tienda grande</span>`
    : o.tipo_tienda === "marketplace" ? `<span class="etiqueta aviso-et">Revisa al vendedor</span>` : "";
  const desglose = usd
    ? `${dolares(o.precio)}${o.envio ? ` + envío ${dolares(o.envio)}` : ""} + impuesto de California`
    : o.envio ? `${pesos(o.precio)} + envío ${pesos(o.envio)}` : "";
  const envio = o.envio === 0 ? "Envío gratis" : o.envio_desconocido ? "Envío: revísalo en la tienda" : "";
  const estrellas = o.calificacion ? `★ ${o.calificacion.toLocaleString("es-MX")}${o.resenas ? ` <span class="suave">(${Math.round(o.resenas).toLocaleString("es-MX")})</span>` : ""}` : "";
  return `
    <article class="oferta ${o.mas_barata ? "la-mas-barata" : ""}" data-i="${i}">
      ${o.mas_barata ? `<p class="cinta">La más barata</p>` : ""}
      <div class="oferta-cuerpo">
        ${foto(o.imagen, "oferta-foto")}
        <div class="oferta-info">
          <h3 class="dos-lineas">${esc(o.titulo)}</h3>
          <p class="oferta-tienda"><span class="bandera">${o.pais === "us" ? "EE. UU." : "México"}</span> ${esc(o.tienda)} ${tipo}</p>
          ${estrellas ? `<p class="estrellas">${estrellas}</p>` : ""}
        </div>
      </div>
      <div class="oferta-precio">
        <p class="precio-total">${pesos(o.total_mxn)}${usd ? `<span class="suave"> en total</span>` : ""}</p>
        ${desglose ? `<p class="suave pequeno">${desglose}</p>` : ""}
        ${envio ? `<p class="suave pequeno">${envio}</p>` : ""}
        ${o.descuento ? `<p class="suave pequeno">La tienda dice ${o.descuento} % de descuento (no siempre es real)</p>` : ""}
        ${o.pasa_franquicia ? `<p class="pequeno franquicia-mini">Pasa la franquicia de US$${FRANQUICIA_USD}: al cruzar se declara</p>` : ""}
      </div>
      <div class="fila-botones">
        <button class="boton principal ir-tienda" data-i="${i}">Ir a la tienda</button>
        <button class="boton vigilar-oferta" data-i="${i}">Vigilar</button>
      </div>
      ${o.en_tiendas > 1 ? `<button class="enlace-falso otras-tiendas" data-i="${i}">Este modelo sale en ${o.en_tiendas} tiendas · ver todas</button>` : ""}
    </article>`;
}

async function pantallaResultados(texto) {
  const cat = detectar(texto);
  const e = entender(texto, cat);
  const consulta = consultaLimpia(texto);
  const tope = presupuestoDe(e.respuestas.presupuesto);
  if (!rapida || rapida.texto !== texto) {
    rapida = { texto, consulta, listas: { mx: null, us: null }, errores: {}, tc: 18.6, busquedas: {},
      filtros: { lado: e.respuestas.lado || "todas", nuevo: false, confiables: false, tope: !!tope, accesorios: false, repetidos: false, orden: "precio" } };
    if (referenciaPendiente?.texto === texto) { rapida.referencia = referenciaPendiente; referenciaPendiente = null; }
  }
  const r = rapida;
  const lados = r.filtros.lado === "mx" || r.filtros.lado === "us" ? [r.filtros.lado] : ["mx", "us"];
  const topePesos = tope ? Math.round(tope.monto * (tope.moneda === "USD" ? r.tc : 1)) : null;

  pintar(`
    <main class="resultados">
      <a class="volver" href="#/agregar" id="otra">‹ Buscar otra cosa</a>
      <h1 class="h1-resultados">${esc(consulta)}</h1>
      ${e.etiquetas.length ? `<p class="entendi-linea">${e.etiquetas.map(esc).join(" · ")}</p>` : ""}
      <div class="segmentos" role="radiogroup" aria-label="Dónde comprar">
        ${[["todas", "Ambos"], ["mx", "México"], ["us", "EE. UU."]].map(([v, t]) =>
          `<button class="segmento lado" role="radio" data-v="${v}" aria-checked="${r.filtros.lado === v}">${t}</button>`).join("")}
      </div>
      <div class="chips filtros">
        <button class="chip filtro" data-f="nuevo" aria-pressed="${r.filtros.nuevo}">Solo nuevos</button>
        <button class="chip filtro" data-f="confiables" aria-pressed="${r.filtros.confiables}">Solo tiendas grandes</button>
        ${tope ? `<button class="chip filtro" data-f="tope" aria-pressed="${r.filtros.tope}">Hasta ${tope.moneda === "USD" ? dolares(tope.monto) : pesos(tope.monto)}</button>` : ""}
        <button class="chip filtro" data-f="orden" aria-pressed="${r.filtros.orden === "calificacion"}">Mejor calificadas</button>
      </div>
      <div id="comparacion" aria-live="polite"></div>
      <p id="estado-busqueda" class="estado-busqueda" role="status"></p>
      <div id="lista-ofertas"></div>
      <div id="extras"></div>
      <section class="tarjeta pila a-fondo">
        <span class="titulo">¿No sabes cuál conviene?</span>
        <p class="suave">Claude revisa reseñas, historial de precios y garantía, y te recomienda la mejor en cada nivel. Tarda unos minutos y te avisa.</p>
        <button class="boton" id="a-fondo">Pedir análisis a fondo</button>
        <p class="suave pequeno centro">Usa 10 créditos</p>
      </section>
    </main>${barra("agregar")}`);

  const $estado = document.getElementById("estado-busqueda");
  const $lista = document.getElementById("lista-ofertas");
  const $extras = document.getElementById("extras");
  let mostradas = [];

  function dibujar() {
    if (rapida !== r) return;
    const listas = lados.map((l) => r.listas[l]).filter(Boolean);
    const pendientes = lados.filter((l) => !r.listas[l] && !r.errores[l]);
    const todas = preparar(listas, r.tc, r.consulta);
    mostradas = filtrar(todas, { ...r.filtros, lado: r.filtros.lado, tope: r.filtros.tope ? topePesos : null });
    const acc = cuantosAccesorios(todas);
    pintarComparacion(pendientes.length);
    const fallidos = lados.filter((l) => r.errores[l]);
    $estado.innerHTML = pendientes.length
      ? `<span class="girando" aria-hidden="true"></span> Buscando en ${pendientes.map((l) => LADOS[l]).join(" y ")}…`
      : todas.length ? `${mostradas.length === 1 ? "1 opción" : `${mostradas.length} opciones`} · la más barata primero · dólar a $${r.tc.toFixed(2)}` : "";
    const avisos = fallidos.map((l) => `<p class="nota">${esc(LADOS[l])}: ${esc(ERRORES_RAPIDA[(r.errores[l] || "").split(":")[0]] || (r.errores[l] === "SIN_INTERNET" ? "No hay internet. Revisa tu conexión." : "No se pudo buscar. Intenta otra vez en un momento."))}</p>`).join("");
    if (!mostradas.length && !pendientes.length) {
      $lista.innerHTML = `${avisos}<div class="vacio"><p class="titulo">${todas.length ? "Nada con esos filtros" : "No encontré resultados"}</p>
        <p class="suave">${todas.length ? "Quita algún filtro de arriba para ver más." : "Prueba con otras palabras, por ejemplo la marca o el modelo."}</p></div>`;
    } else {
      const primerParecido = mostradas.findIndex((o) => o.parecido);
      $lista.innerHTML = avisos + mostradas.map((o, i) => (i === primerParecido
        ? `<h2 class="seccion separador">${primerParecido === 0 ? "No encontré ese modelo exacto. Estos se parecen:" : "Otros modelos parecidos"}</h2>` : "")
        + tarjetaOferta(o, i, r.tc)).join("")
        + (pendientes.length ? "<div class='esqueleto tarjeta-esq'></div>".repeat(mostradas.length ? 1 : 3) : "");
    }
    $extras.innerHTML = acc && !pendientes.length
      ? `<button class="enlace-falso" id="ver-accesorios">${r.filtros.accesorios ? "Ocultar" : "Ver"} ${acc === 1 ? "1 accesorio o pieza" : `${acc} accesorios y piezas`} que también salieron</button>` : "";
    const va = document.getElementById("ver-accesorios");
    if (va) va.onclick = () => { r.filtros.accesorios = !r.filtros.accesorios; dibujar(); };
    activarOfertas();
  }

  /** Si vino de una liga pegada: ¿ese precio es bueno contra todo lo que encontré? */
  function pintarComparacion(faltan) {
    const ref = r.referencia, caja = document.getElementById("comparacion");
    if (!ref || !caja) return;
    if (!ref.precio) { caja.innerHTML = `<p class="nota">Comparando con lo que viste en ${esc(ref.tienda)}.</p>`; return; }
    const suyo = totalOferta({ precio: ref.precio, envio: 0, moneda: ref.usd ? "USD" : "MXN" }, r.tc).total_mxn;
    const exactas = mostradas.filter((o) => !o.parecido && o.estado === "nuevo");
    if (!exactas.length) { caja.innerHTML = faltan ? "" : `<p class="nota">No encontré ese mismo modelo en otras tiendas para comparar.</p>`; return; }
    const masBaratas = exactas.filter((o) => o.total_mxn < suyo * 0.98);
    const min = exactas[0];
    const color = !masBaratas.length ? "verde" : (1 - min.total_mxn / suyo) * 100 <= 10 ? "amarillo" : "rojo";
    caja.innerHTML = `<section class="veredicto ${color}">
      <span class="veredicto-icono" aria-hidden="true">${{ verde: "✓", amarillo: "≈", rojo: "!" }[color]}</span>
      <div><h2>${!masBaratas.length ? "¡Buen precio!" : color === "amarillo" ? "Hay un poco más barato" : "Hay más barato"}</h2>
      <p>${!masBaratas.length ? `Lo que viste en ${esc(ref.tienda)} (${pesos(suyo)}) es de lo más barato que encontré.`
        : `En ${esc(ref.tienda)} cuesta ${pesos(suyo)}. ${masBaratas.length === 1 ? "Encontré 1 opción más barata" : `Encontré ${masBaratas.length} opciones más baratas`}: desde ${pesos(min.total_mxn)} en ${esc(min.tienda)} (ahorras ${pesos(suyo - min.total_mxn)}).`}</p></div>
    </section>`;
  }

  function activarOfertas() {
    $lista.querySelectorAll(".ir-tienda").forEach((b) => (b.onclick = () => irATienda(mostradas[Number(b.dataset.i)], b)));
    $lista.querySelectorAll(".vigilar-oferta").forEach((b) => (b.onclick = () => hojaVigilar(mostradas[Number(b.dataset.i)], e.para, r)));
    $lista.querySelectorAll(".otras-tiendas").forEach((b) => (b.onclick = () => {
      r.filtros.repetidos = true;
      const grupo = mostradas[Number(b.dataset.i)].grupo;
      dibujar();
      $lista.querySelector(`.oferta[data-i="${mostradas.findIndex((o) => o.grupo === grupo)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
  }

  async function irATienda(o, boton) {
    // La ventana se abre en el toque (si no, el teléfono la bloquea) y luego se le pone la liga directa.
    const ventana = window.open("", "_blank");
    const textoAntes = boton.textContent;
    boton.disabled = true; boton.textContent = "Abriendo…";
    let url = null;
    if (o.token) {
      const d = await buscarRapido({ accion: "liga", token: o.token, tienda: o.tienda, pais: o.pais });
      url = d?.tienda?.url || null;
    }
    url ||= o.liga;
    boton.disabled = false; boton.textContent = textoAntes;
    db.from("clics").insert({ busqueda: r.busquedas[o.pais] ?? null, tienda: o.tienda, precio_mxn: o.total_mxn, url }).then(() => {});
    if (!url) { ventana?.close(); return aviso("No encontré la liga de esa tienda.", "error"); }
    if (ventana) ventana.location.href = url; else location.href = url;
  }

  document.querySelectorAll(".lado").forEach((b) => (b.onclick = () => { r.filtros.lado = b.dataset.v; pantallaResultados(texto); }));
  document.querySelectorAll(".filtro").forEach((b) => (b.onclick = () => {
    const f = b.dataset.f;
    if (f === "orden") r.filtros.orden = r.filtros.orden === "calificacion" ? "precio" : "calificacion";
    else r.filtros[f] = !r.filtros[f];
    b.setAttribute("aria-pressed", String(f === "orden" ? r.filtros.orden === "calificacion" : r.filtros[f]));
    if (navigator.vibrate) navigator.vibrate(8);
    dibujar();
  }));
  document.getElementById("a-fondo").onclick = () => {
    flujo = nuevoFlujo(texto);
    // Lo que ya salió al instante va con la solicitud: Claude empieza de ahí y no tiene que volver a buscar
    flujo.alInstante = mostradas.filter((o) => !o.accesorio).slice(0, 24).map((o) => ({
      titulo: o.titulo, tienda: o.tienda, precio: o.precio, moneda: o.moneda, pais: o.pais, total_mxn: o.total_mxn,
      estado: o.estado, calificacion: o.calificacion, resenas: o.resenas, imagen: o.imagen, liga: o.liga,
    }));
    guardarBorrador();
    location.hash = "#/afinar";
  };
  dibujar();

  r.dibujar = dibujar;   // las respuestas que van llegando pintan la pantalla que esté a la vista
  r.enCurso ||= {};
  for (const lado of lados) {
    if (r.listas[lado] || r.enCurso[lado]) continue;
    delete r.errores[lado];
    r.enCurso[lado] = true;
    buscarRapido({ texto, consulta, lado }).then((d) => {
      r.enCurso[lado] = false;
      if (d?.error) r.errores[lado] = d.error;
      else { r.listas[lado] = d.resultados || []; r.tc = d.tc || r.tc; r.busquedas[lado] = d.busqueda; }
      if (rapida === r && location.hash.startsWith("#/resultados/")) r.dibujar();
    });
  }
}

/** Hoja de abajo: para quién y a qué precio avisar. */
function hojaVigilar(o, paraSugerido, r) {
  const usd = o.moneda === "USD";
  const meta = Math.floor(o.precio * 0.9);
  const hoja = document.createElement("div");
  hoja.className = "hoja-fondo";
  hoja.innerHTML = `
    <form class="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-titulo">
      <h2 id="hoja-titulo">Vigilar este precio</h2>
      <p class="suave dos-lineas">${esc(o.titulo)} · ${esc(o.tienda)}</p>
      <label for="meta">Avísame si baja a</label>
      <div class="fila-meta"><span class="moneda">${usd ? "US$" : "$"}</span><input id="meta" inputmode="decimal" value="${meta}"></div>
      <p class="suave pequeno">Hoy cuesta ${usd ? dolares(o.precio) : pesos(o.precio)}. Lo reviso todos los días.</p>
      <label for="para-v">¿Para quién es?</label>
      <input id="para-v" value="${esc(paraSugerido || "")}" placeholder="Para mí">
      <div class="fila-botones">
        <button class="boton" type="button" id="cancelar-v">Cancelar</button>
        <button class="boton principal" type="submit">Vigilar</button>
      </div>
    </form>`;
  document.body.appendChild(hoja);
  const cerrar = () => hoja.remove();
  hoja.onclick = (ev) => { if (ev.target === hoja) cerrar(); };
  hoja.querySelector("#cancelar-v").onclick = cerrar;
  hoja.querySelector("form").onsubmit = async (ev) => {
    ev.preventDefault();
    const b = hoja.querySelector("[type=submit]");
    b.disabled = true; b.textContent = "Guardando…";
    const valor = Number(String(hoja.querySelector("#meta").value).replace(/[^\d.]/g, "")) || null;
    // La liga directa de la tienda es la que se revisa cada día
    const d = o.token ? await buscarRapido({ accion: "liga", token: o.token, tienda: o.tienda, pais: o.pais }) : null;
    const { error } = await db.rpc("vigilar_oferta", {
      oferta: { titulo: o.titulo, tienda: d?.tienda?.nombre || o.tienda, precio: d?.tienda?.precio ?? o.precio, moneda: o.moneda,
        pais: o.pais, imagen: o.imagen, url: d?.tienda?.url || o.liga, total_mxn: o.total_mxn, consulta: r.consulta },
      para: hoja.querySelector("#para-v").value.trim() || null,
      meta: valor,
    });
    if (error) { b.disabled = false; b.textContent = "Vigilar"; return aviso(mensajeBase(error, "No se pudo guardar. Intenta otra vez."), "error"); }
    cerrar();
    aviso("¡Listo! Ya lo vigilo. Te aviso cuando baje.");
    ofrecerAvisos();
  };
  hoja.querySelector("#meta").focus();
}

// ---------- 2. ¿Es buen precio? Escáner, tienda, veredicto y lista del súper ----------
const TIENDA_KEY = "tienda-actual";
function tiendaActual() {
  try {
    const t = JSON.parse(localStorage.getItem(TIENDA_KEY) || "null");
    return t && Date.now() - t.cuando < 3 * 3600000 ? t : null;   // se olvida a las 3 horas
  } catch { return null; }
}
function ponerTienda(nombre, pais = "mx") {
  try { localStorage.setItem(TIENDA_KEY, JSON.stringify({ nombre, pais, cuando: Date.now() })); } catch {}
}
const ICONO_CAMARA = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13.2" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const ICONO_LIGA = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const ICONO_CARRITO = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="19" r="1.5" fill="currentColor"/><circle cx="17" cy="19" r="1.5" fill="currentColor"/></svg>`;

/** Hoja para elegir en qué tienda está. */
function hojaTienda(alElegir, alCerrar = () => {}) {
  const actual = tiendaActual();
  let pais = actual?.pais || "mx";
  const hoja = document.createElement("div");
  hoja.className = "hoja-fondo";
  const pintarHoja = () => {
    const lista = pais === "us" ? TIENDAS_US : TIENDAS_MX;
    hoja.innerHTML = `
      <div class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-tienda">
        <h2 id="h-tienda">¿En qué tienda estás?</h2>
        <div class="segmentos" role="radiogroup" aria-label="País">
          <button class="segmento pais-t" role="radio" data-p="mx" aria-checked="${pais === "mx"}">México</button>
          <button class="segmento pais-t" role="radio" data-p="us" aria-checked="${pais === "us"}">EE. UU.</button>
        </div>
        <div class="tiendas">${lista.map((t) => `<button class="tienda-op" aria-pressed="${actual?.nombre === t && actual?.pais === pais}" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        <input id="otra-tienda" placeholder="Otra tienda: escríbela" aria-label="Otra tienda">
        <button class="boton" id="cerrar-tienda">Listo</button>
      </div>`;
    hoja.querySelectorAll(".pais-t").forEach((b) => (b.onclick = () => { pais = b.dataset.p; pintarHoja(); }));
    hoja.querySelectorAll(".tienda-op").forEach((b) => (b.onclick = () => { ponerTienda(b.dataset.t, pais); hoja.remove(); alElegir(tiendaActual()); }));
    hoja.querySelector("#cerrar-tienda").onclick = () => {
      const otra = hoja.querySelector("#otra-tienda").value.trim();
      if (otra) ponerTienda(otra, pais);
      hoja.remove();
      if (otra) alElegir(tiendaActual()); else alCerrar();
    };
  };
  hoja.onclick = (ev) => { if (ev.target === hoja) { hoja.remove(); alCerrar(); } };
  pintarHoja();
  document.body.appendChild(hoja);
}

/** Dígito verificador de EAN-8/12/13/14: evita lecturas a medias. */
function codigoValido(c) {
  if (!/^\d{8}$|^\d{12,14}$/.test(c)) return false;
  const d = c.split("").map(Number), control = d.pop();
  const suma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (suma % 10)) % 10 === control;
}

let detenerCamara = () => {};
async function encenderLector(video, alLeer) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  video.srcObject = stream;
  await video.play();
  let parado = false;
  const parar = () => { parado = true; stream.getTracks().forEach((t) => t.stop()); };
  const leido = (txt) => { if (!parado && codigoValido(txt)) { parar(); alLeer(txt); } };
  if ("BarcodeDetector" in window) {
    try {
      const soporta = (await window.BarcodeDetector.getSupportedFormats?.()) || [];
      const formatos = ["ean_13", "ean_8", "upc_a", "upc_e"].filter((f) => soporta.includes(f));
      if (formatos.length) {
        const det = new window.BarcodeDetector({ formats: formatos });
        const ciclo = async () => {
          if (parado) return;
          try { const r = await det.detect(video); if (r[0]?.rawValue) leido(r[0].rawValue); } catch {}
          if (!parado) setTimeout(ciclo, 120);
        };
        ciclo();
        return { parar, stream };
      }
    } catch { /* sigue con el lector de respaldo */ }
  }
  // iPhone y navegadores sin lector propio
  const { BrowserMultiFormatReader } = await import("https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm");
  const ctl = await new BrowserMultiFormatReader().decodeFromVideoElement(video, (res) => { if (res) leido(res.getText()); });
  return { parar: () => { try { ctl.stop(); } catch {} parar(); }, stream };
}

async function pantallaEscanear() {
  const t = tiendaActual();
  pintar(`
    <div class="escaner">
      <video id="camara" playsinline muted autoplay></video>
      <div class="marco" aria-hidden="true"><i class="linea"></i></div>
      <div class="escaner-arriba">
        <a href="#/agregar" class="cerrar" aria-label="Cerrar">✕</a>
        <button id="tienda-chip" class="tienda-chip">${t ? `En ${esc(t.nombre)}` : "¿En qué tienda estás?"} ▾</button>
      </div>
      <div class="escaner-abajo">
        <h1 id="escaner-texto">Apunta al código de barras</h1>
        <p class="suave-claro">Las rayitas del empaque. Se lee solo.</p>
        <div class="fila-botones">
          <button class="boton claro-oscuro" id="linterna" hidden>Linterna</button>
          <button class="boton claro-oscuro" id="a-mano">Escribir el número</button>
        </div>
        <label class="boton claro-oscuro foto-boton">Sin código: tomar foto<input type="file" id="foto-entrada" accept="image/*" capture="environment" hidden></label>
      </div>
    </div>`);
  const ponerChip = (n) => { const c = document.getElementById("tienda-chip"); if (c && n) c.textContent = `En ${n.nombre} ▾`; };
  document.getElementById("tienda-chip").onclick = () => hojaTienda(ponerChip);
  const aMano = () => {
    detenerCamara();
    const hoja = document.createElement("div");
    hoja.className = "hoja-fondo";
    hoja.innerHTML = `
      <form class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-numero">
        <h2 id="h-numero">Escribe el número</h2>
        <p class="suave">Son los números que vienen abajo de las rayitas del código de barras.</p>
        <input id="numero-codigo" inputmode="numeric" autocomplete="off" placeholder="7501055900039" aria-label="Número del código de barras">
        <div class="fila-botones"><button type="button" class="boton" id="volver-camara">Usar la cámara</button><button class="boton principal">Buscar</button></div>
      </form>`;
    document.body.appendChild(hoja);
    hoja.querySelector("#volver-camara").onclick = () => { hoja.remove(); encender(); };
    hoja.querySelector("form").onsubmit = (ev) => {
      ev.preventDefault();
      const limpio = hoja.querySelector("#numero-codigo").value.replace(/\D/g, "");
      if (limpio.length < 8) return aviso("Faltan números: casi siempre son 13.");
      hoja.remove();
      location.hash = `#/precio/${limpio}`;
    };
    hoja.querySelector("#numero-codigo").focus();
  };
  document.getElementById("a-mano").onclick = aMano;
  activarFoto(document.getElementById("foto-entrada"), () => detenerCamara());
  const texto = document.getElementById("escaner-texto");
  const encender = async () => {
    try {
      const lector = await encenderLector(document.getElementById("camara"), (codigo) => {
        if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
        location.hash = `#/precio/${codigo}`;
      });
      detenerCamara = lector.parar;
      const pista = lector.stream.getVideoTracks()[0];
      if (pista?.getCapabilities?.().torch) {
        const b = document.getElementById("linterna");
        let prendida = false;
        b.hidden = false;
        b.onclick = async () => { prendida = !prendida; try { await pista.applyConstraints({ advanced: [{ torch: prendida }] }); b.setAttribute("aria-pressed", String(prendida)); } catch {} };
      }
    } catch (e) {
      const sinPermiso = e?.name === "NotAllowedError" || e?.name === "SecurityError";
      texto.textContent = sinPermiso ? "Necesito permiso para usar la cámara" : "No pude abrir la cámara";
      texto.nextElementSibling.textContent = sinPermiso
        ? "Toca el candado junto a la dirección y permite la cámara. O escribe el número del código."
        : "Puedes escribir el número que viene abajo de las rayitas.";
    }
  };
  window.addEventListener("hashchange", () => detenerCamara(), { once: true });
  // Primero la tienda (para que el primer precio ya quede con su tienda); luego la cámara
  if (!t) hojaTienda((n) => { ponerChip(n); encender(); }, encender);
  else encender();
}

/** Precios que el escáner encontró en línea, guardados 7 días en este celular (para la lista del súper). */
function enLineaGuardado(codigo, precios) {
  const clave = `enlinea-${codigo}`;
  try {
    if (precios) { localStorage.setItem(clave, JSON.stringify({ cuando: Date.now(), precios })); return precios; }
    const g = JSON.parse(localStorage.getItem(clave) || "null");
    return g && Date.now() - g.cuando < 7 * 86400000 ? g.precios : [];
  } catch { return precios || []; }
}

async function pantallaPrecio(codigo) {
  const t = tiendaActual();
  const moneda = t?.pais === "us" ? "USD" : "MXN";
  const signo = moneda === "USD" ? "US$" : "$";
  const dinero = (v) => (moneda === "USD" ? dolares(v) : "$" + Number(v).toLocaleString("es-MX", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }));
  pintar(`
    <main class="precio-pantalla">
      <a class="volver" href="#/escanear">‹ Escanear otro</a>
      <section class="ficha-producto" id="ficha"><div class="esqueleto" style="height:96px"></div></section>
      <button class="tienda-linea" id="tienda-linea">${t ? `Estás en <b>${esc(t.nombre)}</b> · cambiar` : "¿En qué tienda estás? Toca para elegir"}</button>
      <form class="cuanto tarjeta" id="f-cuanto">
        <label for="precio-aqui"><h2>¿Cuánto cuesta aquí?</h2></label>
        <div class="fila-meta grande"><span class="moneda">${signo}</span><input id="precio-aqui" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="Precio en el anaquel"></div>
        <label class="casilla"><input type="checkbox" id="en-oferta"> Está en oferta</label>
        <button class="boton principal" type="submit">¿Es buen precio?</button>
      </form>
      <div id="veredicto" aria-live="polite"></div>
      <h2 class="seccion">Dónde lo he visto</h2>
      <p id="estado-precios" class="estado-busqueda"><span class="girando" aria-hidden="true"></span> Buscando precios en otras tiendas…</p>
      <div id="otros-precios" class="otros-precios"></div>
      <div class="fila-botones">
        <button class="boton" id="a-lista">${ICONO_CARRITO}<span>A mi lista</span></button>
        <a class="boton" href="#/escanear">Escanear otro</a>
      </div>
    </main>${barra("agregar")}`);
  document.getElementById("tienda-linea").onclick = () => hojaTienda(() => pantallaPrecio(codigo));

  const $ficha = document.getElementById("ficha");
  const $otros = document.getElementById("otros-precios");
  const $estado = document.getElementById("estado-precios");
  let ficha = null, familia = [], enLinea = enLineaGuardado(codigo);

  const pintarFicha = () => {
    if (!ficha) {
      $ficha.innerHTML = `
        <div class="tarjeta pila">
          <span class="titulo">No conozco este producto</span>
          <p class="suave">Dime qué es y lo guardo para toda la familia (código ${esc(codigo)}).</p>
          <input id="que-es" placeholder="Ej. Leche Lala entera 1 litro" aria-label="Qué producto es">
          <button class="boton principal" id="guardar-que-es">Guardar</button>
          <label class="boton foto-boton">O tómale una foto<input type="file" id="foto-desconocido" accept="image/*" capture="environment" hidden></label>
        </div>`;
      activarFoto(document.getElementById("foto-desconocido"));
      document.getElementById("guardar-que-es").onclick = async () => {
        const nombre = document.getElementById("que-es").value.trim();
        if (!nombre) return;
        const m = nombre.match(/(\d+(?:[.,]\d+)?\s*(?:kg|g|gr|l|lt|litros?|ml|piezas?|pz))\b/i);
        ficha = { codigo, nombre, marca: null, cantidad: m ? m[1] : null, imagen: null, fuente: "familia" };
        db.from("codigos").insert(ficha).then(() => {});
        pintarFicha();
        buscarEnLinea(nombre);
      };
      return;
    }
    $ficha.innerHTML = `
      <div class="ficha">
        ${foto(ficha.imagen, "ficha-foto")}
        <div><p class="ceja">${esc(ficha.marca || "Producto")}</p><h1 class="h1-ficha">${esc(ficha.nombre)}</h1>
        ${ficha.cantidad ? `<p class="suave">${esc(ficha.cantidad)}</p>` : ""}</div>
      </div>`;
  };

  const pintarOtros = (destacar = null) => {
    const filas = [
      ...familia.filter((f) => f.moneda === moneda).map((f) => ({ ...f, fuente: `${f.quien === "Tú" ? "Lo anotaste tú" : `Lo vio ${f.quien.split(" ")[0]}`} ${haceCuanto(f.creado)}${f.oferta ? " · en oferta" : ""}` })),
      ...enLinea.filter((p) => p.moneda === moneda).map((p) => ({ ...p, fuente: "Precio en línea" })),
    ];
    const porTienda = new Map();
    for (const f of filas) {
      const c = cadenaDe(f.tienda);
      if (!porTienda.has(c) || f.precio < porTienda.get(c).precio) porTienda.set(c, { ...f, tienda: c });
    }
    const pais = tiendaActual()?.pais || "mx";
    const todas = [...porTienda.values()].sort((a, b) => a.precio - b.precio);
    // Las que la familia vio cuentan siempre; las de internet solo si están en Tijuana o entregan aquí
    const lista = todas.filter((f) => f.fuente !== "Precio en línea" || esLocal(f.tienda, pais));
    const lejos = todas.filter((f) => !lista.includes(f));
    const fila = (f, i) => {
      const u = porUnidad(f.precio, f.cantidad || ficha?.cantidad);
      return `<div class="precio-fila ${i === 0 ? "la-menor" : ""} ${destacar && cadenaDe(destacar) === f.tienda ? "aqui" : ""}">
        <div><b>${esc(f.tienda)}</b>${i === 0 ? ` <span class="etiqueta buena">La más barata</span>` : ""}<p class="suave pequeno">${esc(f.fuente)}</p></div>
        <div class="derecha"><b class="precio-fila-num">${dinero(f.precio)}</b>${u ? `<p class="suave pequeno">${dinero(Math.round(u.valor * 100) / 100)} ${u.texto}</p>` : ""}</div>
      </div>`;
    };
    $otros.innerHTML = (lista.length ? lista.map(fila).join("") : `<p class="precio-fila suave">Todavía nadie de la familia lo ha visto en otra tienda de aquí.</p>`)
      + (lejos.length ? `<details class="lejos"><summary>Otras ${lejos.length} tiendas en línea (de otras ciudades)</summary>${lejos.map((f) => fila(f, -1)).join("")}</details>` : "");
    return lista;
  };

  async function buscarEnLinea(consulta) {
    $estado.hidden = false;
    const d = await buscarRapido({ texto: consulta, consulta, lado: t?.pais === "us" ? "us" : "mx" });
    $estado.hidden = true;
    if (!d?.error) enLinea = enLineaGuardado(codigo, preciosEnLinea(d.resultados, ficha));
    pintarOtros();
  }

  const [rf, rv] = await Promise.all([
    buscarRapido({ accion: "codigo", codigo }),
    db.rpc("ultimos_precios", { cod: codigo }),
  ]);
  if (!location.hash.startsWith(`#/precio/${codigo}`)) return;
  ficha = rf?.ficha || null;
  familia = rv?.data || [];
  pintarFicha();
  pintarOtros();
  if (ficha) buscarEnLinea(rf.consulta || ficha.nombre); else $estado.hidden = true;

  document.getElementById("f-cuanto").onsubmit = async (ev) => {
    ev.preventDefault();
    let tienda = tiendaActual();
    if (!tienda) return hojaTienda(() => document.getElementById("f-cuanto").requestSubmit());
    const precioAqui = Number(String(document.getElementById("precio-aqui").value).replace(/[^\d.]/g, ""));
    if (!precioAqui) { document.getElementById("precio-aqui").focus(); return aviso("Escribe el precio que dice el anaquel."); }
    const oferta = document.getElementById("en-oferta").checked;
    const lista = pintarOtros(tienda.nombre);
    const v = veredictoSuper({ tienda: tienda.nombre, precio: precioAqui, cantidad: ficha?.cantidad },
      lista.map((f) => ({ tienda: f.tienda, precio: f.precio, cantidad: f.cantidad || ficha?.cantidad })));
    const icono = { verde: "✓", amarillo: "≈", rojo: "!", gris: "i" }[v.color];
    document.getElementById("veredicto").innerHTML = `
      <section class="veredicto ${v.color}">
        <span class="veredicto-icono" aria-hidden="true">${icono}</span>
        <div><h2>${esc(v.titulo)}</h2><p>${esc(v.detalle)}</p></div>
      </section>`;
    document.getElementById("veredicto").scrollIntoView({ behavior: "smooth", block: "center" });
    if (navigator.vibrate) navigator.vibrate(v.color === "rojo" ? [40, 60, 40] : 25);
    // Se guarda para la familia
    const { error } = await db.from("precios_vistos").insert({
      codigo, producto: ficha?.nombre || `Código ${codigo}`, cantidad: ficha?.cantidad || null,
      tienda: tienda.nombre, pais: tienda.pais || "mx", precio: precioAqui, moneda, oferta,
    });
    if (!error) {
      familia = [{ tienda: tienda.nombre, precio: precioAqui, moneda, oferta, creado: new Date().toISOString(), quien: "Tú", cantidad: ficha?.cantidad }, ...familia.filter((f) => cadenaDe(f.tienda) !== cadenaDe(tienda.nombre))];
      pintarOtros(tienda.nombre);
    }
  };
  document.getElementById("a-lista").onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    const { error } = await db.from("lista_super").insert({ codigo, producto: ficha?.nombre || `Código ${codigo}`, cantidad: ficha?.cantidad || null, imagen: ficha?.imagen || null });
    b.disabled = false;
    if (error) return aviso("No se pudo agregar. Intenta otra vez.", "error");
    b.innerHTML = `${ICONO_CARRITO}<span>En tu lista ✓</span>`;
    aviso("Agregado a tu lista del súper.");
  };
}

async function pantallaSuper() {
  pintar(`<main><a class="volver" href="#/hoy">‹ Mi lista</a><p class="ceja">Lista del súper</p><h1>¿Dónde me sale más barata?</h1><div class="esqueleto tarjeta-esq"></div></main>${barra("hoy")}`);
  const { data: articulos } = await db.from("lista_super").select("*").eq("comprado", false).order("creado");
  const lista = articulos || [];
  const precios = {};
  await Promise.all(lista.filter((a) => a.codigo).map(async (a) => {
    const { data } = await db.rpc("ultimos_precios", { cod: a.codigo });
    precios[a.id] = [...(data || []).filter((p) => p.moneda === "MXN"), ...enLineaGuardado(a.codigo).filter((p) => p.moneda === "MXN" && esLocal(p.tienda))];
  }));
  const ranking = mejorTiendaLista(lista, precios);
  const mejor = ranking[0];
  const total = lista.length;
  pintar(`
    <main class="super">
      <a class="volver" href="#/hoy">‹ Mi lista</a>
      <p class="ceja">Lista del súper</p>
      <h1>¿Dónde me sale más barata?</h1>
      ${!total ? `<div class="vacio">${ICONO_CARRITO}<p class="titulo">Tu lista está vacía</p><p class="suave">Escanea lo que compras seguido y te digo en qué tienda te sale más barata toda la compra.</p></div>`
        : mejor ? `
        <section class="heroe">
          <p class="ceja">Te conviene</p>
          <h2>${esc(mejor.tienda)}</h2>
          <p class="precio">${pesos(mejor.total)}${mejor.faltan ? ` <span class="suave">por ${mejor.tiene} de ${total} cosas</span>` : ""}</p>
          ${ranking[1] ? `<p>${ranking[1].faltan === mejor.faltan && ranking[1].total > mejor.total ? `Ahorras ${pesos(ranking[1].total - mejor.total)} contra ${esc(ranking[1].tienda)}.` : `Después sigue ${esc(ranking[1].tienda)}.`}</p>` : ""}
        </section>
        <div class="otros-precios">${ranking.map((t, i) => `
          <div class="precio-fila ${i === 0 ? "la-menor" : ""}"><div><b>${esc(t.tienda)}</b><p class="suave pequeno">${t.faltan ? `Sé el precio de ${t.tiene} de ${total}` : "Tengo el precio de todo"}</p></div>
          <div class="derecha"><b class="precio-fila-num">${pesos(t.total)}</b></div></div>`).join("")}</div>`
        : `<p class="nota">Todavía no tengo precios de estas cosas. Escanéalas en la tienda y anota cuánto cuestan.</p>`}
      ${total ? `<h2 class="seccion">Tus cosas (${total})</h2>
      <ul class="lista-super">${lista.map((a) => `
        <li>${foto(a.imagen, "miniatura chica")}<div><b class="dos-lineas">${esc(a.producto)}</b><p class="suave pequeno">${esc(a.cantidad || "")}${(precios[a.id] || []).length ? "" : " · sin precios aún"}</p></div>
          <div class="piezas"><button class="mini" data-menos="${a.id}" aria-label="Una menos">−</button><span>${a.piezas}</span><button class="mini" data-mas="${a.id}" aria-label="Una más">+</button></div>
          <button class="mini quitar" data-quitar="${a.id}" aria-label="Quitar">✕</button></li>`).join("")}</ul>` : ""}
      <a class="boton principal" href="#/escanear">${ICONO_CAMARA}<span>Escanear para agregar</span></a>
      ${total ? `<button class="boton" id="ya-compre">Ya hice la compra (vaciar lista)</button>` : ""}
    </main>${barra("hoy")}`);
  const cambiar = async (id, cambios) => { await db.from("lista_super").update(cambios).eq("id", id); pantallaSuper(); };
  document.querySelectorAll("[data-mas]").forEach((b) => (b.onclick = () => { const a = lista.find((x) => x.id == b.dataset.mas); cambiar(a.id, { piezas: Math.min(99, a.piezas + 1) }); }));
  document.querySelectorAll("[data-menos]").forEach((b) => (b.onclick = () => { const a = lista.find((x) => x.id == b.dataset.menos); if (a.piezas > 1) cambiar(a.id, { piezas: a.piezas - 1 }); }));
  document.querySelectorAll("[data-quitar]").forEach((b) => (b.onclick = () => cambiar(Number(b.dataset.quitar), { comprado: true })));
  const ya = document.getElementById("ya-compre");
  if (ya) ya.onclick = async () => { if (!confirm("¿Vaciar la lista del súper?")) return; await db.from("lista_super").update({ comprado: true }).eq("comprado", false); pantallaSuper(); };
}

/** Liga pegada: qué es, a cuánto lo viste y si hay más barato. */
let referenciaPendiente = null;
async function pantallaLiga(url) {
  pintar(`<main><a class="volver" href="#/agregar">‹ Buscar otra cosa</a><p class="ceja">¿Es buen precio?</p><h1>Revisando la liga…</h1><div class="esqueleto tarjeta-esq"></div></main>${barra("agregar")}`);
  const d = await buscarRapido({ accion: "pegada", url });
  if (!location.hash.startsWith("#/liga/")) return;
  if (d?.error || !d?.consulta) {
    pintar(`<main><a class="volver" href="#/agregar">‹ Buscar otra cosa</a><h1>No pude leer esa liga</h1>
      <p class="suave">Escribe qué producto es y te enseño los precios de todas las tiendas.</p>
      <a class="boton principal" href="#/agregar">Escribir el producto</a></main>${barra("agregar")}`);
    return;
  }
  const usd = (d.moneda || (d.pais === "us" ? "USD" : "MXN")).toUpperCase() === "USD";
  pintar(`
    <main>
      <a class="volver" href="#/agregar">‹ Buscar otra cosa</a>
      <p class="ceja">¿Es buen precio?</p>
      <div class="ficha">${foto(d.imagen, "ficha-foto")}<div><p class="ceja">${esc(d.tienda)}</p><h1 class="h1-ficha">${esc(d.titulo || d.consulta)}</h1></div></div>
      <form class="cuanto tarjeta" id="f-liga">
        <label for="precio-liga"><h2>${d.precio ? "Precio en la liga" : "¿En cuánto lo viste?"}</h2></label>
        <div class="fila-meta grande"><span class="moneda">${usd ? "US$" : "$"}</span><input id="precio-liga" inputmode="decimal" value="${d.precio ?? ""}" placeholder="0.00"></div>
        <label for="buscar-como" class="suave pequeno">Lo buscaré como:</label>
        <input id="buscar-como" value="${esc(d.consulta)}">
        <button class="boton principal" type="submit">Comparar con todas las tiendas</button>
      </form>
    </main>${barra("agregar")}`);
  document.getElementById("f-liga").onsubmit = (ev) => {
    ev.preventDefault();
    const precio = Number(String(document.getElementById("precio-liga").value).replace(/[^\d.]/g, "")) || null;
    const texto = document.getElementById("buscar-como").value.trim() || d.consulta;
    referenciaPendiente = { texto, tienda: d.tienda, precio, usd, url: d.url };
    location.hash = `#/resultados/${encodeURIComponent(texto)}`;
  };
}

// ---------- avisos de la app (notificaciones del celular) ----------
const esIphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalada = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

/** "activo" | "apagado" | "bloqueado" | "instalar" (iPhone sin instalar) | "no-sirve" */
async function estadoAvisos() {
  if (esIphone && !instalada()) return "instalar";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "no-sirve";
  if (Notification.permission === "denied") return "bloqueado";
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "activo" : "apagado";
  } catch { return "apagado"; }
}

function llaveBytes(b64) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function activarAvisos() {
  const estado = await estadoAvisos();
  if (estado === "instalar") { aviso("En iPhone primero ponla en tu pantalla de inicio (Compartir ⬆︎ → Agregar a inicio) y ábrela desde ahí."); return false; }
  if (estado === "no-sirve") { aviso("Este navegador no recibe avisos. Abre la app en Chrome (Android) o instálala en el iPhone.", "error"); return false; }
  if (estado === "bloqueado") { aviso("Los avisos están bloqueados. Actívalos en los permisos del navegador para esta página.", "error"); return false; }
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") { aviso("Sin permiso no te puedo avisar. Puedes activarlo después en Ajustes."); return false; }
  try {
    const { data } = await db.from("ajustes").select("valor").eq("clave", "vapid_publica").single();
    if (!data?.valor) throw new Error("sin llave");
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription())
      || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llaveBytes(data.valor) });
    const j = sub.toJSON();
    const aparato = /android/i.test(navigator.userAgent) ? "Android" : esIphone ? "iPhone" : "Computadora";
    const { error } = await db.from("avisos_app").upsert(
      { usuario: usuario.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, aparato, fallas: 0 },
      { onConflict: "endpoint" });
    if (error) throw error;
    aviso("¡Listo! Los avisos te llegan a este celular.");
    return true;
  } catch {
    aviso("No se pudieron activar los avisos. Intenta otra vez.", "error");
    return false;
  }
}

/** Después de vigilar algo: si este celular aún no recibe avisos, lo ofrece con un toque. */
async function ofrecerAvisos() {
  const estado = await estadoAvisos();
  if (estado === "activo" || estado === "no-sirve") return;
  try { if (Number(localStorage.getItem("avisos-ofrecido") || 0) > Date.now() - 3 * 86400000) return; localStorage.setItem("avisos-ofrecido", String(Date.now())); } catch {}
  const hoja = document.createElement("div");
  hoja.className = "hoja-fondo";
  hoja.innerHTML = `
    <div class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-avisos">
      <h2 id="h-avisos">¿Te aviso en este celular?</h2>
      <p class="suave">Te llega una notificación, como las de WhatsApp, cuando baje el precio o cuando convenga comprar.</p>
      ${estado === "instalar" ? `<p class="nota">En iPhone primero pon la app en tu pantalla de inicio: toca Compartir ⬆︎ y luego «Agregar a inicio». Ábrela desde ahí y activa los avisos en Ajustes.</p>` : ""}
      <div class="fila-botones">
        <button class="boton" id="luego">Ahora no</button>
        ${estado === "instalar" ? "" : `<button class="boton principal" id="si-avisos">Sí, avísame</button>`}
      </div>
    </div>`;
  document.body.appendChild(hoja);
  hoja.querySelector("#luego").onclick = () => hoja.remove();
  const si = hoja.querySelector("#si-avisos");
  if (si) si.onclick = async () => { si.disabled = true; await activarAvisos(); hoja.remove(); };
}

// ---------- foto del producto (Google Lens) ----------
let fotoActual = null;
/** Achica la foto a 1024 px (sube rápido aunque la señal sea mala) y la deja en JPEG. */
async function achicar(archivo) {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, 1024 / Math.max(img.width, img.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(img.width * escala); lienzo.height = Math.round(img.height * escala);
  lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return await new Promise((ok) => lienzo.toBlob(ok, "image/jpeg", 0.82));
}
function activarFoto(entrada, antes = () => {}) {
  if (!entrada) return;
  entrada.onchange = async () => {
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    antes();
    const espera = document.createElement("div");
    espera.className = "hoja-fondo";
    espera.innerHTML = `<div class="hoja centro"><span class="girando grande" aria-hidden="true"></span><h2>Buscando qué es…</h2><p class="suave">Reviso la foto con Google. Tarda unos segundos.</p></div>`;
    document.body.appendChild(espera);
    try {
      const blob = await achicar(archivo);
      const ruta = `${usuario.id}/${Date.now()}.jpg`;
      const { error } = await db.storage.from("fotos").upload(ruta, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      const d = await buscarRapido({ accion: "foto", ruta, pais: tiendaActual()?.pais || "mx" });
      if (d?.error) throw new Error(d.error);
      fotoActual = { ...d, vista: URL.createObjectURL(blob) };
      espera.remove();
      location.hash = "#/foto";
    } catch (e) {
      espera.remove();
      const c = String(e?.message || e);
      aviso(c.includes("SIN_GOOGLE") || c.includes("CUPO") ? "Ya se usaron las búsquedas de Google de este mes." : "No pude revisar la foto. Intenta otra vez con más luz.", "error");
    }
    entrada.value = "";
  };
}

function pantallaFoto() {
  if (!fotoActual) { location.hash = "#/escanear"; return; }
  const f = fotoActual;
  const conPrecio = f.parecidos.filter((x) => x.precio);
  pintar(`
    <main>
      <a class="volver" href="#/escanear">‹ Escanear otro</a>
      <div class="ficha"><img class="ficha-foto" src="${esc(f.vista)}" alt="Tu foto"><div><p class="ceja">Parece que es</p>
        <h1 class="h1-ficha">${esc(f.nombre || "No estoy seguro")}</h1></div></div>
      ${f.nombre ? `<a class="boton principal" href="#/resultados/${encodeURIComponent(f.nombre)}">Ver precios en todas las tiendas</a>` : ""}
      <p class="suave">¿No es eso? Corrige el nombre y busca:</p>
      <form id="f-foto" class="pila"><input id="nombre-foto" value="${esc(f.nombre || "")}" aria-label="Qué producto es"><button class="boton">Buscar con este nombre</button></form>
      ${conPrecio.length ? `<h2 class="seccion">Lo que encontró Google</h2>
      <div class="otros-precios">${conPrecio.slice(0, 8).map((x) => `
        <a class="precio-fila enlace" href="${esc(x.liga)}" target="_blank" rel="noopener">
          <div><b class="dos-lineas">${esc(x.titulo)}</b><p class="suave pequeno">${esc(x.tienda)}</p></div>
          <div class="derecha"><b class="precio-fila-num">${x.moneda === "USD" ? dolares(x.precio) : pesos(x.precio)}</b></div></a>`).join("")}</div>` : ""}
    </main>${barra("agregar")}`);
  document.getElementById("f-foto").onsubmit = (ev) => {
    ev.preventDefault();
    const n = document.getElementById("nombre-foto").value.trim();
    if (n) location.hash = `#/resultados/${encodeURIComponent(n)}`;
  };
}

// ---------- autos: dónde buscar de verdad (Marketplace no se puede leer desde la nube) ----------
function pantallaAutos(texto) {
  const cat = detectar(texto);
  const e = entender(texto, cat);
  const q = consultaLimpia(texto).replace(/\b(auto|carro|coche|camioneta|usad[oa]|seminuev[oa])\b/gi, " ").replace(/\s+/g, " ").trim() || texto;
  const tope = presupuestoDe(e.respuestas.presupuesto);
  const max = tope ? Math.round(tope.moneda === "USD" ? tope.monto * 18.6 : tope.monto) : null;
  const maxUsd = tope ? Math.round(tope.moneda === "USD" ? tope.monto : tope.monto / 18.6) : null;
  const slug = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const enc = encodeURIComponent(q);
  const sitios = [
    { lado: "mx", nombre: "Facebook Marketplace", nota: "Donde está casi todo en Tijuana", url: `https://www.facebook.com/marketplace/tijuana/search?query=${enc}${max ? `&maxPrice=${max}` : ""}` },
    { lado: "mx", nombre: "Mercado Libre Autos", nota: "Baja California", url: `https://autos.mercadolibre.com.mx/baja-california/${slug}${max ? `_PriceRange_0-${max}` : ""}` },
    { lado: "mx", nombre: "Seminuevos", nota: "Lotes y particulares", url: `https://www.seminuevos.com/usados/baja+california-/autos?q=${enc}` },
    { lado: "mx", nombre: "Craigslist Tijuana", nota: "Particulares", url: `https://tijuana.craigslist.org/search/cta?query=${enc}` },
    { lado: "us", nombre: "Craigslist San Diego", nota: "Particulares del otro lado", url: `https://sandiego.craigslist.org/search/cta?query=${enc}${maxUsd ? `&max_price=${maxUsd}` : ""}` },
    { lado: "us", nombre: "Copart", nota: "Subastas (revisa título y daños)", url: `https://www.copart.com/lotSearchResults?free=true&query=${enc}` },
  ];
  pintar(`
    <main>
      <a class="volver" href="#/agregar">‹ Buscar otra cosa</a>
      <p class="ceja">Autos</p>
      <h1 class="h1-resultados">${esc(q)}</h1>
      ${e.etiquetas.length ? `<p class="entendi-linea">${e.etiquetas.map(esc).join(" · ")}</p>` : ""}
      <p class="suave">Los autos casi siempre se venden en Marketplace y anuncios de particulares, que no puedo leer solo. Te abro la búsqueda ya hecha en cada sitio${max ? ` con tu tope de ${pesos(max)}` : ""}:</p>
      <div class="sitios">${sitios.map((x) => `
        <a class="sitio" href="${esc(x.url)}" target="_blank" rel="noopener">
          <span class="bandera">${x.lado === "us" ? "EE. UU." : "México"}</span>
          <b>${esc(x.nombre)}</b><small>${esc(x.nota)}</small></a>`).join("")}
      </div>
      <section class="tarjeta pila">
        <span class="titulo">¿Ya viste uno que te gustó?</span>
        <p class="suave">Pega la liga del anuncio y te digo si el precio es bueno comparado con otros parecidos.</p>
        <form id="f-anuncio" class="pila"><input id="anuncio" placeholder="Pega aquí la liga del anuncio" inputmode="url">
        <button class="boton principal">Revisar el precio</button></form>
      </section>
      <section class="tarjeta pila">
        <span class="titulo">¿Cuánto vale?</span>
        <p class="suave">Para saber el precio justo antes de negociar:</p>
        <div class="fila-botones">
          <a class="boton" href="https://www.libroazul.com/" target="_blank" rel="noopener">Libro Azul (México)</a>
          <a class="boton" href="https://www.kbb.com/whats-my-car-worth/" target="_blank" rel="noopener">Kelley Blue Book (EE. UU.)</a>
        </div>
      </section>
      <section class="tarjeta pila a-fondo">
        <span class="titulo">¿Quieres que busque por ti?</span>
        <p class="suave">Claude revisa Mercado Libre, Seminuevos y lotes, y te propone los mejores con su semáforo. Tarda unos minutos.</p>
        <button class="boton" id="a-fondo-auto">Pedir análisis a fondo</button>
        <p class="suave pequeno centro">Usa 10 créditos</p>
      </section>
    </main>${barra("agregar")}`);
  document.getElementById("f-anuncio").onsubmit = (ev) => {
    ev.preventDefault();
    const liga = document.getElementById("anuncio").value.trim();
    if (!/^https?:\/\//.test(liga)) return aviso("Pega la liga completa del anuncio (empieza con https).");
    flujo = nuevoFlujo(liga); guardarBorrador(); location.hash = "#/afinar";
  };
  document.getElementById("a-fondo-auto").onclick = () => { flujo = nuevoFlujo(texto); guardarBorrador(); location.hash = "#/afinar"; };
}

// ---------- casas y departamentos ----------
const SEMAFORO_CASA = {
  barato: { clase: "verde", texto: "Buen precio para la zona" },
  normal: { clase: "amarillo", texto: "Precio normal" },
  caro: { clase: "rojo", texto: "Arriba de la zona" },
};
const ESTADOS_CASA = [
  { v: "me_interesa", t: "Me interesa" }, { v: "visitar", t: "Para visitar" },
  { v: "visitada", t: "Ya la vi" }, { v: "descartada", t: "Descartada" },
];
const insigniaCasa = (s) => { const x = SEMAFORO_CASA[s] || SEMAFORO_CASA.normal; return `<span class="insignia ${x.clase}">${x.texto}</span>`; };
function precioCasa(a) {
  const mes = a.operacion === "renta" || /renta/i.test(a.operacion_texto || "") ? " al mes" : "";
  if ((a.moneda || "").toUpperCase() === "USD") return `${"US$" + Math.round(a.precio).toLocaleString("en-US")}${mes}${a.precio_mxn ? ` <span class="suave">≈ ${pesos(a.precio_mxn)}</span>` : ""}`;
  return `${pesos(a.precio)}${mes}`;
}
function rasgosCasa(a) {
  const r = [
    a.recamaras ? `${a.recamaras} rec.` : "", a.banos ? `${a.banos} ${a.banos === 1 ? "baño" : "baños"}` : "",
    a.m2_construccion ? `${Math.round(a.m2_construccion)} m²` : a.m2_terreno ? `${Math.round(a.m2_terreno)} m² de terreno` : "",
    a.estacionamientos ? `${a.estacionamientos} ${a.estacionamientos === 1 ? "auto" : "autos"}` : "",
  ].filter(Boolean);
  return r.length ? `<div class="rasgos">${r.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "";
}
const TEXTO_FRAUDE = `<details class="tarjeta desplegable"><summary><span class="titulo">Cómo evitar fraudes en rentas</span></summary>
  <ul class="lista-simple">
    <li>Nunca deposites ni transfieras antes de ver la casa por dentro y conocer al dueño o agente.</li>
    <li>Desconfía si la renta está muy por debajo de la zona, si “el dueño está fuera del país” o si te apuran.</li>
    <li>Pide ver una identificación y un comprobante de que es dueño (escrituras o predial a su nombre).</li>
    <li>Si es inmobiliaria, verifica su oficina, su RFC y si pertenece a una asociación (AMPI).</li>
    <li>Firma un contrato por escrito y paga con transferencia a nombre del dueño o de la inmobiliaria, nunca en una tienda.</li>
  </ul></details>`;
const TEXTO_VISITA = `<details class="tarjeta desplegable"><summary><span class="titulo">Qué revisar cuando la visites</span></summary>
  <ul class="lista-simple">
    <li>Humedad o manchas en techos y paredes, sobre todo en temporada de lluvias.</li>
    <li>Presión del agua y si hay tinaco o cisterna; prueba regaderas y llaves.</li>
    <li>Luz natural, ruido de la calle y señal de celular.</li>
    <li>Que puertas y ventanas cierren bien; estado del boiler y de los minisplits.</li>
    <li>Para comprar: escrituras, predial y agua al corriente, y que no tenga adeudos ni gravámenes.</li>
    <li>Para rentar: qué incluye la renta, depósito, si piden aval o póliza, y quién paga reparaciones.</li>
  </ul></details>`;

async function pantallaCasasResultado(s) {
  const op = s.opciones || {};
  const zona = op.zona || {};
  const anuncios = op.anuncios || [];
  const { data: ya } = await db.from("casas_guardadas").select("url");
  const guardadas = new Set((ya || []).map((x) => x.url));
  const r = s.respuestas || {};
  const titulo = `${r.operacion === "venta" ? "Para comprar" : r.operacion === "renta" ? "En renta" : "Casas y departamentos"}${r.ciudad ? ` · ${r.ciudad}` : ""}`;
  const colonias = (zona.colonias || []).slice(0, 8);
  const maxRango = Math.max(...colonias.map((c) => (c.rango_mxn || [0, c.precio_tipico_mxn || 0])[1] || c.precio_tipico_mxn || 0), 1);
  const filaColonia = (c) => {
    const [lo, hi] = c.rango_mxn || [c.precio_tipico_mxn, c.precio_tipico_mxn];
    const izq = (lo / maxRango) * 100, ancho = Math.max(2, ((hi - lo) / maxRango) * 100), punto = (c.precio_tipico_mxn / maxRango) * 100;
    return `<li class="colonia">
      <div class="colonia-cabeza"><b>${esc(c.colonia)}</b><span>${pesos(c.precio_tipico_mxn)}</span></div>
      <div class="rango" aria-hidden="true"><i style="left:${izq}%;width:${ancho}%"></i><b style="left:${punto}%"></b></div>
      <div class="suave pequeno">${lo && hi ? `De ${pesos(lo)} a ${pesos(hi)}` : ""}${c.anuncios ? ` · ${c.anuncios} anuncios` : ""}${c.comentario ? ` · ${esc(c.comentario)}` : ""}</div>
    </li>`;
  };
  const tarjeta = (a, i) => `
    <article class="tarjeta casa ${a.recomendado ? "destacada" : ""}" data-sem="${esc(a.semaforo)}" data-i="${i}">
      <a class="casa-foto" href="${esc(a.url)}" target="_blank" rel="noopener">
        ${a.imagen ? `<img src="${esc(a.imagen)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : `<span class="sin-foto">Sin foto</span>`}
        <span class="sobre-foto">${insigniaCasa(a.semaforo)}</span>
      </a>
      ${a.recomendado ? `<span class="ceja">Recomendada</span>` : ""}
      <p class="precio-grande">${precioCasa(a)}</p>
      ${rasgosCasa(a)}
      <p class="suave pequeno">${esc([a.colonia, a.ciudad].filter(Boolean).join(", "))}${a.portal ? ` · en ${esc(a.portal)}` : ""}${a.precio_m2_mxn ? ` · ${pesos(a.precio_m2_mxn)} por m²` : ""}</p>
      ${a.por_que ? `<p>${esc(a.por_que)}</p>` : ""}
      ${(a.alertas || []).length ? `<ul class="alertas">${a.alertas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <div class="fila-botones">
        <button class="boton chico guardar-casa ${guardadas.has(a.url) ? "guardada" : ""}" data-i="${i}" aria-pressed="${guardadas.has(a.url)}">${guardadas.has(a.url) ? "♥ Guardada" : "♡ Guardar"}</button>
        <a class="boton chico" href="${esc(a.url)}" target="_blank" rel="noopener">Ver anuncio ↗</a>
      </div>
      ${compartirBoton(`Mira esta ${a.tipo ? a.tipo.toLowerCase() : "casa"}: ${a.titulo} · ${a.moneda === "USD" ? "US$" + a.precio : pesos(a.precio)}${a.colonia ? ` en ${a.colonia}` : ""}`, a.url)}
    </article>`;
  const cuenta = (sem) => anuncios.filter((a) => a.semaforo === sem).length;

  pintar(`
    <main>
      <a class="volver" href="#/hoy">‹ Mi lista</a>
      <p class="ceja">${esc(titulo)}</p>
      <h1>“${esc(s.texto)}”</h1>
      ${s.nota ? `<p class="nota">${esc(s.nota)}</p>` : ""}
      ${zona.resumen || colonias.length ? `
      <section class="tarjeta pila zona">
        <span class="titulo">Así está la zona</span>
        ${zona.resumen ? `<p class="zona-resumen">${esc(zona.resumen)}</p>` : ""}
        ${colonias.length ? `<ul class="colonias">${colonias.map(filaColonia).join("")}</ul>` : ""}
        <p class="suave pequeno">${zona.fuentes?.length ? `Con anuncios de ${esc(zona.fuentes.join(", "))}. ` : ""}Precios en pesos${zona.tipo_cambio ? ` (dólar a ${zona.tipo_cambio})` : ""}.</p>
      </section>` : ""}
      ${anuncios.length ? `
      <h2 class="seccion">Los mejores anuncios</h2>
      <div class="chips filtros-casa" role="group" aria-label="Mostrar">
        <button class="chip activo" data-f="todas">Todas (${anuncios.length})</button>
        ${cuenta("barato") ? `<button class="chip" data-f="barato">Buen precio (${cuenta("barato")})</button>` : ""}
        ${cuenta("normal") ? `<button class="chip" data-f="normal">Normal (${cuenta("normal")})</button>` : ""}
      </div>
      <div id="anuncios" class="pila">${anuncios.map(tarjeta).join("")}</div>` : `<p class="suave">No encontré anuncios que cumplan todo esta vez.</p>`}
      <section class="tarjeta pila">
        <span class="titulo">¿Quieres verlo de otra forma?</span>
        <p class="suave">Busco otra vez con tus mismas respuestas. Llega en unos 15 minutos.</p>
        <button class="boton refinar" data-r="mas_baratas">Más baratas</button>
        <button class="boton refinar" data-r="otras_colonias">Otras colonias</button>
        <button class="boton refinar" data-r="mas_grandes">Más grandes</button>
      </section>
      ${r.operacion === "venta" ? "" : TEXTO_FRAUDE}
      ${TEXTO_VISITA}
      <a class="boton" href="#/casas">Ver las casas que guardé</a>
    </main>${barra("")}`);
  activarCompartir();
  document.querySelectorAll(".filtros-casa .chip").forEach((c) => (c.onclick = () => {
    document.querySelectorAll(".filtros-casa .chip").forEach((x) => x.classList.toggle("activo", x === c));
    document.querySelectorAll("#anuncios .casa").forEach((t) => (t.hidden = c.dataset.f !== "todas" && t.dataset.sem !== c.dataset.f));
  }));
  document.querySelectorAll(".guardar-casa").forEach((b) => (b.onclick = async () => {
    const a = anuncios[Number(b.dataset.i)];
    b.disabled = true;
    if (b.classList.contains("guardada")) {
      const { error } = await db.from("casas_guardadas").delete().eq("url", a.url);
      if (error) { b.disabled = false; return aviso("No se pudo quitar.", "error"); }
      b.classList.remove("guardada"); b.textContent = "♡ Guardar"; b.setAttribute("aria-pressed", "false");
    } else {
      const datos = { ...a, operacion: a.operacion || r.operacion };
      const { error } = await db.from("casas_guardadas").upsert({ usuario: usuario.id, url: a.url, solicitud_id: s.id, datos }, { onConflict: "usuario,url" });
      if (error) { b.disabled = false; return aviso(mensajeBase(error, "No se pudo guardar. ¿Ya está activada la lista de casas?"), "error"); }
      b.classList.add("guardada"); b.textContent = "♥ Guardada"; b.setAttribute("aria-pressed", "true");
      aviso("Guardada en “Casas que estoy viendo”.");
    }
    b.disabled = false;
    if (navigator.vibrate) navigator.vibrate(10);
  }));
  document.querySelectorAll(".refinar").forEach((b) => (b.onclick = async () => {
    const etiqueta = { mas_baratas: "más baratas", otras_colonias: "otras colonias", mas_grandes: "más grandes" }[b.dataset.r];
    b.disabled = true; b.textContent = "Buscando…";
    const { data, error } = await db.from("solicitudes").insert({
      texto: `${s.texto} · ${etiqueta}`, categoria: s.categoria, para: s.para, lado: s.lado,
      respuestas: { ...(s.respuestas || {}), refinar: b.dataset.r, antes: s.id },
    }).select("id").single();
    if (error) { b.disabled = false; b.textContent = "Intentar otra vez"; return aviso(mensajeBase(error, "No se pudo."), "error"); }
    location.hash = `#/solicitud/${data.id}`;
  }));
}

function mensualidad(precio, enganchePct, tasaAnual, anios) {
  const p = precio * (1 - enganchePct / 100), r = tasaAnual / 100 / 12, n = anios * 12;
  return r ? (p * r) / (1 - Math.pow(1 + r, -n)) : p / n;
}

async function pantallaCasas() {
  pintar(esqueleto("Casas que estoy viendo", 3) + barra("casas"));
  const { data, error } = await db.from("casas_guardadas").select("*").order("creado", { ascending: false });
  if (error) return pintar(`<main><a class="volver" href="#/hoy">‹ Mi lista</a><h1>Casas que estoy viendo</h1><p class="nota">Esta parte todavía no está activada. Mauricio la activa en unos minutos.</p></main>${barra("casas")}`);
  let filtro = "todas";
  try { filtro = sessionStorage.getItem("filtro-casas") || "todas"; } catch {}
  const casas = data || [];
  const contar = (v) => casas.filter((c) => c.estado === v).length;
  const tarjeta = (c) => {
    const a = c.datos || {};
    const rev = c.revision || {};
    const cambio = rev.disponible === false ? `<span class="insignia rojo">Ya no aparece en el portal</span>`
      : rev.precio && rev.precio_anterior && rev.precio < rev.precio_anterior ? `<span class="insignia verde">Bajó a ${a.moneda === "USD" ? "US$" + rev.precio : pesos(rev.precio)}</span>`
      : rev.precio && rev.precio_anterior && rev.precio > rev.precio_anterior ? `<span class="insignia amarillo">Subió a ${a.moneda === "USD" ? "US$" + rev.precio : pesos(rev.precio)}</span>` : "";
    const venta = a.operacion === "venta";
    return `<article class="tarjeta casa guardada-casa" data-id="${c.id}" data-estado="${c.estado}">
      <div class="casa-fila">
        <a class="casa-mini" href="${esc(c.url)}" target="_blank" rel="noopener">${a.imagen ? `<img src="${esc(a.imagen)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</a>
        <div class="producto-info">
          <span class="titulo dos-lineas">${esc(a.titulo || "Casa")}</span>
          <span class="precio-linea">${a.precio ? precioCasa(a) : ""}</span>
          ${a.semaforo ? insigniaCasa(a.semaforo) : ""} ${cambio}
          <span class="suave pequeno">${esc([a.colonia, a.ciudad].filter(Boolean).join(", "))}</span>
        </div>
      </div>
      ${rasgosCasa(a)}
      <div class="estados" role="radiogroup" aria-label="Cómo va">
        ${ESTADOS_CASA.map((e) => `<button class="estado-casa" role="radio" data-v="${e.v}" aria-checked="${c.estado === e.v}">${e.t}</button>`).join("")}
      </div>
      <label class="pequeno" for="nota-${c.id}">Mis notas</label>
      <textarea id="nota-${c.id}" class="nota-casa" rows="2" placeholder="Ej. le falta luz, el dueño acepta mascotas, visitar el sábado">${esc(c.nota || "")}</textarea>
      ${venta && a.precio ? `<details class="calculadora"><summary>Calcular mensualidad de crédito</summary>
        <div class="calc" data-precio="${a.precio_mxn || a.precio}">
          <label>Enganche <span><input type="number" class="c-eng" value="10" min="0" max="90"> %</span></label>
          <label>Tasa anual <span><input type="number" class="c-tasa" value="11" step="0.1"> %</span></label>
          <label>Años <span><input type="number" class="c-anios" value="20" min="1" max="30"></span></label>
          <p class="c-res precio-linea"></p>
          <p class="suave pequeno">Estimación sin seguros ni comisiones. Pide la tasa real a tu banco o a Infonavit.</p>
        </div></details>` : ""}
      <div class="fila-botones">
        <a class="boton chico" href="${esc(c.url)}" target="_blank" rel="noopener">Ver anuncio ↗</a>
        ${compartirBoton(`Mira esta casa: ${a.titulo || ""} · ${a.moneda === "USD" ? "US$" + a.precio : pesos(a.precio)}`, c.url)}
      </div>
      <div class="fila-acciones">
        <label class="comparar"><input type="checkbox" class="cmp-casa" value="${c.id}"> Comparar</label>
        <button class="enlace-quitar quitar-casa">Quitar de la lista</button>
      </div>
      ${rev.fecha ? `<p class="suave pequeno">Revisada el ${new Date(rev.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}.</p>` : ""}
    </article>`;
  };
  pintar(`
    <main>
      <a class="volver" href="#/hoy">‹ Mi lista</a>
      <h1>Casas que estoy viendo</h1>
      <p class="suave">Las casas que guardaste de tus búsquedas. Cada semana reviso si siguen anunciadas y si cambió el precio.</p>
      ${casas.length ? `
      <div class="chips filtros-casa" role="group" aria-label="Mostrar">
        <button class="chip" data-f="todas">Todas (${casas.length})</button>
        ${ESTADOS_CASA.map((e) => contar(e.v) ? `<button class="chip" data-f="${e.v}">${e.t} (${contar(e.v)})</button>` : "").join("")}
      </div>
      <div id="lista-casas" class="pila">${casas.map(tarjeta).join("")}</div>
      <div id="comparacion"></div>` : `
      <section class="vacio">${ICONO_BOLSA}<p><b>Todavía no guardas ninguna casa.</b></p><p class="suave">Busca una casa o departamento y toca <b>♡ Guardar</b> en las que te gusten.</p><a class="boton principal" href="#/agregar">Buscar casa</a></section>`}
      ${TEXTO_VISITA}
      ${TEXTO_FRAUDE}
    </main>
    <div class="barra-comparar" id="barra-cmp" hidden><span id="cmp-n"></span><button class="boton principal chico" id="ver-cmp">Ver lado a lado</button></div>
    ${barra("casas")}`);
  activarCompartir();
  const aplicarFiltro = (f) => {
    filtro = f;
    try { sessionStorage.setItem("filtro-casas", f); } catch {}
    document.querySelectorAll(".filtros-casa .chip").forEach((x) => x.classList.toggle("activo", x.dataset.f === f));
    document.querySelectorAll(".guardada-casa").forEach((t) => (t.hidden = f !== "todas" && t.dataset.estado !== f));
  };
  document.querySelectorAll(".filtros-casa .chip").forEach((c) => (c.onclick = () => aplicarFiltro(c.dataset.f)));
  aplicarFiltro(document.querySelector(`.filtros-casa .chip[data-f="${filtro}"]`) ? filtro : "todas");
  const porId = (el) => casas.find((c) => String(c.id) === el.closest(".guardada-casa").dataset.id);
  document.querySelectorAll(".estado-casa").forEach((b) => (b.onclick = async () => {
    const c = porId(b), tarjetaEl = b.closest(".guardada-casa");
    const { error } = await db.from("casas_guardadas").update({ estado: b.dataset.v, actualizado: new Date().toISOString() }).eq("id", c.id);
    if (error) return aviso("No se pudo cambiar.", "error");
    c.estado = b.dataset.v; tarjetaEl.dataset.estado = b.dataset.v;
    tarjetaEl.querySelectorAll(".estado-casa").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    if (navigator.vibrate) navigator.vibrate(8);
  }));
  document.querySelectorAll(".nota-casa").forEach((t) => (t.onchange = async () => {
    const c = porId(t);
    const { error } = await db.from("casas_guardadas").update({ nota: t.value.trim() || null }).eq("id", c.id);
    aviso(error ? "No se pudo guardar la nota." : "Nota guardada.", error ? "error" : "");
  }));
  document.querySelectorAll(".quitar-casa").forEach((b) => (b.onclick = async () => {
    const c = porId(b);
    const { error } = await db.from("casas_guardadas").delete().eq("id", c.id);
    if (error) return aviso("No se pudo quitar.", "error");
    aviso("Quitada de tu lista.");
    pantallaCasas();
  }));
  document.querySelectorAll(".calc").forEach((cal) => {
    const calc = () => {
      const m = mensualidad(Number(cal.dataset.precio), Number(cal.querySelector(".c-eng").value), Number(cal.querySelector(".c-tasa").value), Number(cal.querySelector(".c-anios").value));
      cal.querySelector(".c-res").textContent = isFinite(m) ? `≈ ${pesos(m)} al mes` : "";
    };
    cal.querySelectorAll("input").forEach((i) => (i.oninput = calc));
    calc();
  });
  // Comparar casas guardadas
  const marcas = [...document.querySelectorAll(".cmp-casa")];
  const barraC = document.getElementById("barra-cmp");
  const elegidas = () => marcas.filter((m) => m.checked).map((m) => casas.find((c) => String(c.id) === m.value));
  marcas.forEach((m) => (m.onchange = () => {
    if (elegidas().length > 3) { m.checked = false; return aviso("Puedes comparar hasta 3 a la vez."); }
    m.closest(".tarjeta").classList.toggle("marcada", m.checked);
    const k = elegidas().length;
    barraC.hidden = k < 2;
    document.getElementById("cmp-n").textContent = `${k} elegidas`;
  }));
  const ver = document.getElementById("ver-cmp");
  if (ver) ver.onclick = () => {
    const cs = elegidas().map((c) => ({ ...c.datos, nota: c.nota }));
    const fila = (t, f) => `<tr><th scope="row">${t}</th>${cs.map((a) => `<td>${f(a)}</td>`).join("")}</tr>`;
    const minimo = Math.min(...cs.map((a) => a.precio_mxn || a.precio || Infinity));
    document.getElementById("comparacion").innerHTML = `<section class="tarjeta pila" id="tabla-cmp" tabindex="-1">
      <span class="titulo">Lado a lado</span>
      <div class="tabla-desliza"><table class="comparar-tabla">
        <thead><tr><th></th>${cs.map((a) => `<th scope="col">${foto(a.imagen)}<span>${esc(a.colonia || a.titulo || "")}</span></th>`).join("")}</tr></thead>
        <tbody>
          ${fila("Precio", (a) => `${precioCasa(a)}${(a.precio_mxn || a.precio) === minimo ? `<br><span class="insignia verde">La más barata</span>` : ""}`)}
          ${fila("Por m²", (a) => (a.precio_m2_mxn ? pesos(a.precio_m2_mxn) : "—"))}
          ${fila("Recámaras", (a) => a.recamaras || "—")}
          ${fila("Baños", (a) => a.banos || "—")}
          ${fila("Tamaño", (a) => (a.m2_construccion ? `${Math.round(a.m2_construccion)} m²` : "—"))}
          ${fila("Para la zona", (a) => (a.semaforo ? insigniaCasa(a.semaforo) : "—"))}
          ${fila("Mis notas", (a) => `<span class="pequeno">${esc(a.nota || "—")}</span>`)}
        </tbody></table></div></section>`;
    barraC.hidden = true;
    const t = document.getElementById("tabla-cmp"); t.scrollIntoView({ behavior: "smooth", block: "start" }); t.focus({ preventScroll: true });
  };
}

// ---------- opciones de una búsqueda ----------
async function pantallaSolicitud(id) {
  const { data: s, error } = await db.from("solicitudes").select("*").eq("id", id).single();
  if (error || !s) return pintar(`<main><a class="volver" href="#/hoy">‹ Mi lista</a><h1>No encontré esta búsqueda</h1></main>`);

  const esCasa = s.categoria === "casa";
  if (esCasa && s.opciones && !Array.isArray(s.opciones) && s.opciones.tipo === "inmuebles") return pantallaCasasResultado(s);
  if (s.estado === "pendiente" || s.estado === "buscando") {
    const conocidos = esCasa ? "" : await yaVigilados(s.texto, s.categoria);
    pintar(`
      <main>
        <a class="volver" href="#/hoy">‹ Mi lista</a>
        <p class="ceja">Buscando</p>
        <h1>Listo, ya estoy buscando tus mejores opciones</h1>
        <section class="tarjeta">
          <span class="titulo">“${esc(s.texto)}”</span>
          <p class="suave">${esCasa ? "Reviso anuncios en Vivanuncios, Mercado Libre, Lamudi y más, comparo precios por colonia y aparto los sospechosos." : "Reviso modelos, precios en México y Estados Unidos, y si el descuento es real."} ${cuandoLlega(s.creado)}; te aviso en el celular. Puedes cerrar la app.</p>
        </section>
        ${conocidos}
        <a class="boton principal" href="#/hoy">Volver a mi lista</a>
        <button class="boton" id="cancelar">Ya no lo busques</button>
      </main>`);
    activarVigilar(s);
    document.getElementById("cancelar").onclick = async () => {
      await db.from("solicitudes").update({ estado: "cancelada" }).eq("id", s.id);
      location.hash = "#/hoy";
    };
    return;
  }

  const tarjeta = (o, i, recomendada) => `
    <section class="tarjeta opcion-final ${recomendada ? "destacada" : ""}">
      ${o.imagen ? `<a class="foto-grande" href="${esc(o.url || "#")}" target="_blank" rel="noopener"><img src="${esc(o.imagen)}" alt="${esc(o.nombre)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('a').remove()"></a>` : ""}
      ${recomendada ? `<span class="ceja">Recomendada</span>` : ""}
      <span class="cabeza"><span class="titulo">${esc(o.nombre)}</span>${o.veredicto ? insignia(o.veredicto) : ""}</span>
      <p class="precio-grande">${o.precio_hoy != null ? precio(o.precio_hoy, o.moneda, o.precio_mxn) : "Sin precio hoy"}</p>
      ${o.tienda ? `<p class="suave pequeno">en ${esc(o.tienda)} · ${(o.moneda || "").toUpperCase() === "MXN" ? "México" : "Estados Unidos"}</p>` : ""}
      <p>${esc(o.por_que || "")}</p>
      ${notaFranquicia(o)}
      ${s.estado === "lista" && o.producto_id ? `<button class="boton principal vigilar" data-i="${i}">Vigilar esta <span class="costo">· 1 crédito al día</span></button>` : ""}
      <div class="fila-botones">
        ${o.url ? `<a class="boton chico" href="${esc(o.url)}" target="_blank" rel="noopener">Ver en la tienda ↗</a>` : ""}
        ${compartirBoton(`Mira esta opción: ${o.nombre}${o.precio_hoy != null ? ` · ${precio(o.precio_hoy, o.moneda)}` : ""}${o.tienda ? ` en ${o.tienda}` : ""}`, o.url)}
      </div>
      ${(s.opciones || []).length > 1 ? `<label class="comparar"><input type="checkbox" class="cmp" value="${i}"> Comparar</label>` : ""}
    </section>`;
  const opciones = (s.opciones || []).map((o, i) => ({ o, i }));
  let yaRecomendada = false;
  const ops = ["economica", "equilibrada", "mejor"].map((n) => {
    const grupo = opciones.filter(({ o }) => o.nivel === n);
    if (!grupo.length) return "";
    return `<h2 class="nivel">${esc(NIVEL[n])}</h2>` + grupo.map(({ o, i }) => {
      const rec = n === "equilibrada" && !yaRecomendada;
      if (rec) yaRecomendada = true;
      return tarjeta(o, i, rec);
    }).join("");
  }).join("");

  const otraVez = s.estado === "lista" || s.estado === "sin_resultado" || s.estado === "elegida" ? `
      <section class="tarjeta pila">
        <span class="titulo">¿Quieres verlo de otra forma?</span>
        <p class="suave">Busco otra vez con tus mismas respuestas. Llega en unos 15 minutos.</p>
        ${s.lado !== "mx" ? `<button class="boton refinar" data-r="mx">Solo en México</button>` : ""}
        ${s.lado !== "us" ? `<button class="boton refinar" data-r="us">Solo en Estados Unidos</button>` : ""}
        <button class="boton refinar" data-r="mas_baratas">Más baratas</button>
        <button class="boton refinar" data-r="otras_marcas">Otras marcas</button>
      </section>` : "";

  pintar(`
    <main>
      <a class="volver" href="#/hoy">‹ Mi lista</a>
      <p class="ceja">${s.estado === "elegida" ? "Ya elegiste" : s.estado === "sin_resultado" ? "Búsqueda" : "Tus opciones"}</p>
      <h1>“${esc(s.texto)}”</h1>
      ${s.nota ? `<p class="nota">${esc(s.nota)}</p>` : ""}
      ${ops || `<p class="suave">No encontré opciones buenas esta vez.</p>`}
      <div id="comparacion"></div>
      ${otraVez}
      ${s.estado === "lista" ? `<button class="boton" id="ninguna">Ninguna me convence (quitar de mi lista)</button>` : ""}
      ${s.estado === "sin_resultado" ? `<button class="boton" id="ninguna">Quitar de mi lista</button>` : ""}
    </main>
    <div class="barra-comparar" id="barra-cmp" hidden><span id="cmp-n"></span><button class="boton principal chico" id="ver-cmp">Ver lado a lado</button></div>
    ${barra("")}`);
  activarCompartir();
  activarComparar(s);
  document.querySelectorAll(".refinar").forEach((b) => (b.onclick = async () => {
    const r = b.dataset.r;
    const lado = r === "mx" || r === "us" ? r : s.lado;
    const etiqueta = { mx: "solo México", us: "solo Estados Unidos", mas_baratas: "más baratas", otras_marcas: "otras marcas" }[r];
    b.disabled = true; b.textContent = "Buscando…";
    const { data, error } = await db.from("solicitudes").insert({
      texto: `${s.texto} · ${etiqueta}`, categoria: s.categoria, para: s.para, lado,
      respuestas: { ...(s.respuestas || {}), lado, refinar: r, antes: s.id },
    }).select("id").single();
    if (error) { b.disabled = false; b.textContent = "Intentar otra vez"; return aviso(mensajeBase(error, "No se pudo. Intenta otra vez."), "error"); }
    location.hash = `#/solicitud/${data.id}`;
  }));
  activarVigilar(s);
  const ninguna = document.getElementById("ninguna");
  if (ninguna) ninguna.onclick = async () => {
    await db.from("solicitudes").update({ estado: "cancelada" }).eq("id", s.id);
    aviso("Listo, la quité de tu lista. Puedes buscar otra cosa cuando quieras.");
    location.hash = "#/hoy";
  };
}

/** Comparar 2 o 3 opciones lado a lado. */
function activarComparar(s) {
  const marcas = [...document.querySelectorAll(".cmp")];
  const barraC = document.getElementById("barra-cmp"), n = document.getElementById("cmp-n");
  if (!marcas.length || !barraC) return;
  const elegidas = () => marcas.filter((m) => m.checked).map((m) => s.opciones[Number(m.value)]);
  marcas.forEach((m) => (m.onchange = () => {
    if (elegidas().length > 3) { m.checked = false; return aviso("Puedes comparar hasta 3 a la vez."); }
    m.closest(".tarjeta").classList.toggle("marcada", m.checked);
    const k = elegidas().length;
    barraC.hidden = k < 2;
    n.textContent = k === 1 ? "Elige otra para comparar" : `${k} elegidas`;
  }));
  document.getElementById("ver-cmp").onclick = () => {
    const os = elegidas();
    const fila = (titulo, f) => `<tr><th scope="row">${titulo}</th>${os.map((o) => `<td>${f(o)}</td>`).join("")}</tr>`;
    const mxn = (o) => o.precio_mxn ?? ((o.moneda || "").toUpperCase() === "MXN" ? o.precio_hoy : null);
    const minimo = Math.min(...os.map((o) => mxn(o) ?? Infinity));
    document.getElementById("comparacion").innerHTML = `
      <section class="tarjeta pila" id="tabla-cmp" tabindex="-1">
        <span class="titulo">Lado a lado</span>
        <div class="tabla-desliza"><table class="comparar-tabla">
          <thead><tr><th></th>${os.map((o) => `<th scope="col">${foto(o.imagen)}<span>${esc(o.nombre)}</span></th>`).join("")}</tr></thead>
          <tbody>
            ${fila("Precio", (o) => `${o.precio_hoy != null ? precio(o.precio_hoy, o.moneda, o.precio_mxn) : "—"}${mxn(o) != null && mxn(o) === minimo ? `<br><span class="insignia verde">La más barata</span>` : ""}`)}
            ${fila("Nivel", (o) => esc(NIVEL[o.nivel] || ""))}
            ${fila("Tienda", (o) => esc(o.tienda || "—") + `<br><span class="suave pequeno">${(o.moneda || "").toUpperCase() === "MXN" ? "México" : "Estados Unidos"}</span>`)}
            ${fila("¿Conviene hoy?", (o) => (o.veredicto ? insignia(o.veredicto) : "—"))}
            ${fila("Al cruzar", (o) => (o.moneda || "").toUpperCase() !== "USD" ? "No aplica" : o.precio_hoy <= 150 ? "Cabe en la franquicia" : "Hay que declararlo")}
            ${fila("Por qué", (o) => `<span class="pequeno">${esc(o.por_que || "—")}</span>`)}
          </tbody>
        </table></div>
      </section>`;
    barraC.hidden = true;
    const t = document.getElementById("tabla-cmp");
    t.scrollIntoView({ behavior: "smooth", block: "start" }); t.focus({ preventScroll: true });
  };
}

/** Productos del catálogo que ya vigilamos y se parecen a lo que pidió: se pueden elegir al instante. */
async function yaVigilados(texto, categoria) {
  const { data } = await db.from("productos").select("id,nombre,categoria,palabras_clave").eq("activo", true);
  const palabras = quitarAcentos(texto.toLowerCase()).split(/\W+/).filter((p) => p.length >= 4);
  const parecidos = (data || []).filter((p) => {
    const t = quitarAcentos(`${p.nombre} ${p.categoria || ""} ${(p.palabras_clave || []).join(" ")}`.toLowerCase());
    return (categoria && p.categoria === categoria) || palabras.some((w) => t.includes(w));
  });
  if (!parecidos.length) return "";
  return `<p class="ceja">Mientras tanto, ya vigilamos estos</p>` + parecidos.map((p) => `
    <section class="tarjeta"><span class="titulo">${esc(p.nombre)}</span>
      <button class="boton vigilar" data-producto="${esc(p.id)}">Vigilar este también</button></section>`).join("");
}

function activarVigilar(s) {
  document.querySelectorAll(".vigilar").forEach((b) => (b.onclick = async () => {
    const o = b.dataset.i != null ? s.opciones[Number(b.dataset.i)] : { producto_id: b.dataset.producto };
    b.disabled = true; b.textContent = "Guardando…";
    const { data: p } = await db.from("productos").select("*").eq("id", o.producto_id).single();
    const fila = {
      usuario: usuario.id,
      producto_id: o.producto_id,
      para: s.para,
      lado: s.lado || "ambos",
      precio_objetivo: o.objetivo ?? p?.sugerido_objetivo ?? null,
      precio_justo_max: o.justo_max ?? p?.sugerido_justo_max ?? null,
      no_comprar: o.no_comprar ?? p?.sugerido_no_comprar ?? null,
      fecha_limite: o.fecha_limite ?? null,
      activo: true,
    };
    const { error } = await db.from("seguimientos").upsert(fila, { onConflict: "usuario,producto_id" });
    if (error) { b.disabled = false; b.textContent = "Vigilar esta"; return aviso(mensajeBase(error, "No se pudo guardar. Intenta otra vez."), "error"); }
    if (b.dataset.i != null) await db.from("solicitudes").update({ estado: "elegida" }).eq("id", s.id);
    aviso("¡Listo! Ya la vigilamos. Te avisamos cuando convenga comprar.");
    location.hash = "#/hoy";
  }));
}

// ---------- cupos y errores de la base ----------
/** Traduce los avisos de la base (cupos, invitación) a palabras normales. */
function mensajeBase(error, siNo = "No se pudo guardar. Revisa tu internet.") {
  const m = String(error?.message || "");
  const n = (m.match(/:(\d+)/) || [])[1];
  if (m.includes("SIN_INVITACION")) return "Tu correo ya no tiene acceso. Pídele a Mauricio que te vuelva a invitar.";
  if (m.includes("CUPO_PERSONA")) return `Ya usaste tus ${n} búsquedas de este mes. El día 1 se renuevan.`;
  if (m.includes("CUPO_FAMILIA")) return `La familia ya usó las ${n} búsquedas de este mes. El día 1 se renuevan.`;
  if (m.includes("TOPE_PERSONA")) return `Ya vigilas ${n} productos, tu máximo. Deja de vigilar uno para agregar este.`;
  if (m.includes("TOPE_CASAS")) return `Ya guardaste ${n} casas, el máximo. Quita alguna que ya no te interese.`;
  if (m.includes("SIN_CREDITOS")) return `Te faltan créditos: necesitas ${n} y ya no te alcanzan este mes. Pídele créditos extra a Mauricio o espera al día 1.`;
  if (m.includes("PAUSADO")) return "Tu cuenta está en pausa. Habla con Mauricio para reactivarla.";
  if (m.includes("NO_HA_ENTRADO")) return "Esa persona todavía no ha entrado a la app; podrás darle créditos extra cuando entre.";
  if (m.includes("TOPE_FAMILIA")) return `La familia ya vigila ${n} productos, el máximo. Pide que dejen de vigilar alguno.`;
  return siNo;
}
async function leerUso() {
  const { data, error } = await db.rpc("uso_familia");
  return error ? null : data;
}
const barraUso = (usado, total) => {
  const p = total ? Math.min(100, Math.round((usado / total) * 100)) : 0;
  return `<span class="medidor ${p >= 90 ? "lleno" : p >= 70 ? "casi" : ""}" role="img" aria-label="${usado} de ${total}"><i style="width:${p}%"></i></span>`;
};
function tarjetaUso(u) {
  if (!u || !u.invitado) return "";
  if (u.saldo === undefined) return `<section class="tarjeta pila uso">
    <span class="titulo">Tu uso este mes</span>
    <div class="uso-fila"><span>Búsquedas</span><b>${u.mis_busquedas} de ${u.mi_cupo}</b></div>${barraUso(u.mis_busquedas, u.mi_cupo)}
    <div class="uso-fila"><span>Productos vigilando</span><b>${u.mis_vigilados} de ${u.mi_tope}</b></div>${barraUso(u.mis_vigilados, u.mi_tope)}
  </section>`;
  const c = u.costos || { busqueda: 10, vigilancia: 1, casa: 1 };
  const g = u.gastado || {};
  const diario = u.mis_vigilados * c.vigilancia;
  const semanal = u.mis_casas * c.casa;
  const porDia = diario + semanal / 7;
  const dias = porDia ? Math.floor(Math.max(u.saldo, 0) / porDia) : null;
  const nombres = { busqueda: "Búsquedas", vigilancia: "Vigilar productos", casa: "Casas guardadas", ajuste: "Ajustes" };
  const mov = (m) => `<li><span>${esc(m.detalle || nombres[m.concepto] || m.concepto)}<span class="suave pequeno"> · ${new Date(m.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span></span><b class="${m.cantidad > 0 ? "mas" : ""}">${m.cantidad > 0 ? "+" : ""}${m.cantidad}</b></li>`;
  return `<section class="tarjeta pila uso creditos">
    <span class="titulo">Tus créditos</span>
    ${u.pausado ? `<p class="nota">Tu cuenta está en pausa. Habla con Mauricio para reactivarla.</p>` : ""}
    <p class="saldo"><b>${Math.max(u.saldo, 0)}</b> <span>de ${u.mensualidad} este mes</span></p>
    ${barraUso(u.mensualidad - Math.max(u.saldo, 0), u.mensualidad)}
    <p class="suave pequeno">${diario ? `Vigilar tus ${u.mis_vigilados} productos gasta ${diario} al día${dias !== null ? `: te alcanza para unos ${dias} días más` : ""}. ` : ""}${semanal ? `Tus ${u.mis_casas} casas guardadas gastan ${semanal} a la semana. ` : ""}Se renuevan el día 1.</p>
    <ul class="costos">
      <li><span>Una búsqueda</span><b>${c.busqueda}</b></li>
      <li><span>Vigilar un producto, por día</span><b>${c.vigilancia}</b></li>
      <li><span>Una casa guardada, por semana</span><b>${c.casa}</b></li>
    </ul>
    ${Object.keys(g).length ? `<p class="suave pequeno">Este mes: ${Object.entries(g).map(([k, v]) => `${(nombres[k] || k).toLowerCase()} ${v}`).join(" · ")}</p>` : ""}
    ${(u.movimientos || []).length ? `<details class="calculadora"><summary>Ver movimientos</summary><ul class="movimientos">${u.movimientos.map(mov).join("")}</ul></details>` : ""}
  </section>`;
}

// ---------- tallas ----------
const CAMPOS_TALLA = [
  { clave: "pantalon", etiqueta: "Pantalón o jeans", ayuda: "Cintura x largo, ej. 32x30" },
  { clave: "camisa", etiqueta: "Camisa, blusa o playera", ayuda: "Ej. M, G, 15½" },
  { clave: "chamarra", etiqueta: "Chamarra o sudadera", ayuda: "Ej. M, XL" },
  { clave: "vestido", etiqueta: "Vestido o falda", ayuda: "Ej. 8, M" },
  { clave: "zapatos_mx", etiqueta: "Zapatos (talla de México)", ayuda: "Ej. 27" },
  { clave: "zapatos_us", etiqueta: "Zapatos (talla de EE. UU.)", ayuda: "Ej. 9 o 9.5" },
  { clave: "ropa_interior", etiqueta: "Ropa interior o brasier", ayuda: "Ej. M, 34B" },
  { clave: "notas", etiqueta: "Gustos y detalles", ayuda: "Ej. corte slim, colores oscuros, no le gusta el poliéster" },
];
/** La talla que aplica a lo que se busca ("jeans" → pantalón). */
function tallaQueAplica(datos, texto) {
  if (!datos) return null;
  const t = quitarAcentos(String(texto).toLowerCase());
  const reglas = [[/(jean|pantal|short|bermuda)/, ["pantalon"]], [/(camisa|playera|blusa|polo|camiseta)/, ["camisa"]],
    [/(chamarra|chaqueta|abrigo|sudadera|sueter|chaleco)/, ["chamarra"]], [/(vestido|falda)/, ["vestido"]],
    [/(tenis|zapato|bota|sandalia|chancla|calzado)/, ["zapatos_us", "zapatos_mx"]], [/(brasier|ropa interior|calzon|boxer|bra\b)/, ["ropa_interior"]]];
  for (const [re, claves] of reglas) {
    if (!re.test(t)) continue;
    const partes = claves.filter((k) => datos[k]).map((k) => (k === "zapatos_us" ? `${datos[k]} EE. UU.` : k === "zapatos_mx" ? `${datos[k]} MX` : datos[k]));
    return partes.length ? partes.join(" / ") : null;
  }
  return null;
}

async function pantallaTallas() {
  pintar(esqueleto("Tallas", 2) + barra("ajustes"));
  const [mias, fam] = await Promise.all([
    db.from("tallas").select("datos").eq("usuario", usuario.id).maybeSingle(),
    db.rpc("familia"),
  ]);
  if (mias.error && fam.error) return pintar(`<main><a class="volver" href="#/ajustes">‹ Ajustes</a><h1>Tallas</h1><p class="nota">Esta parte todavía no está activada. Mauricio la activa en unos minutos.</p></main>${barra("ajustes")}`);
  const datos = mias.data?.datos || {};
  const familia = fam.data || [];
  const meComparten = familia.filter((f) => f.me_comparte);
  let deOtros = [];
  if (meComparten.length) {
    const { data } = await db.from("tallas").select("usuario,datos").in("usuario", meComparten.map((f) => f.id));
    deOtros = data || [];
  }
  const tablaTallas = (d) => {
    const filas = CAMPOS_TALLA.filter((c) => d?.[c.clave]).map((c) => `<li><span>${esc(c.etiqueta)}</span><b>${esc(d[c.clave])}</b></li>`).join("");
    return filas ? `<ul class="lista-tallas">${filas}</ul>` : `<p class="suave pequeno">Todavía no anota sus tallas.</p>`;
  };
  pintar(`
    <main>
      <a class="volver" href="#/ajustes">‹ Ajustes</a>
      <h1>Tallas</h1>
      <p class="suave">Con tus tallas guardadas, al buscar ropa o zapatos ya no te las pregunto.</p>
      <form id="f-tallas" class="tarjeta pila">
        <span class="titulo">Mis tallas</span>
        ${CAMPOS_TALLA.map((c) => `<label for="t-${c.clave}">${esc(c.etiqueta)}</label>
          ${c.clave === "notas" ? `<textarea id="t-${c.clave}" rows="2" placeholder="${esc(c.ayuda)}">${esc(datos[c.clave] || "")}</textarea>`
            : `<input id="t-${c.clave}" autocomplete="off" placeholder="${esc(c.ayuda)}" value="${esc(datos[c.clave] || "")}">`}`).join("")}
        <button class="boton principal" type="submit">Guardar mis tallas</button>
      </form>
      <section class="tarjeta pila">
        <span class="titulo">¿Quién puede ver tus tallas?</span>
        <p class="suave">Sirve para que te regalen algo de tu talla. Solo las ven las personas que actives.</p>
        ${familia.length ? `<div class="interruptores">${familia.map((f) => `
          <label class="interruptor"><span>${esc(f.nombre)}</span><input type="checkbox" class="permiso" value="${esc(f.id)}" ${f.le_comparto ? "checked" : ""}><i aria-hidden="true"></i></label>`).join("")}</div>`
          : `<p class="suave pequeno">Cuando tus familiares entren a la app, aparecen aquí.</p>`}
      </section>
      ${meComparten.length ? `<h2 class="seccion">Tallas que te compartieron</h2>
        ${meComparten.map((f) => `<section class="tarjeta pila"><span class="titulo">${esc(f.nombre)}</span>${tablaTallas(deOtros.find((x) => x.usuario === f.id)?.datos)}</section>`).join("")}` : ""}
    </main>${barra("ajustes")}`);
  document.getElementById("f-tallas").onsubmit = async (e) => {
    e.preventDefault();
    const nuevos = {};
    for (const c of CAMPOS_TALLA) { const v = document.getElementById(`t-${c.clave}`).value.trim(); if (v) nuevos[c.clave] = v; }
    const { error } = await db.from("tallas").upsert({ usuario: usuario.id, datos: nuevos, actualizado: new Date().toISOString() }, { onConflict: "usuario" });
    aviso(error ? "No se pudieron guardar." : "Listo, tus tallas quedaron guardadas.", error ? "error" : "");
  };
  document.querySelectorAll(".permiso").forEach((c) => (c.onchange = async () => {
    const { error } = c.checked
      ? await db.from("tallas_permisos").upsert({ dueno: usuario.id, lector: c.value }, { onConflict: "dueno,lector" })
      : await db.from("tallas_permisos").delete().eq("dueno", usuario.id).eq("lector", c.value);
    if (error) { c.checked = !c.checked; return aviso("No se pudo cambiar.", "error"); }
    aviso(c.checked ? "Ahora puede ver tus tallas." : "Ya no puede ver tus tallas.");
  }));
}

// ---------- familia y accesos (solo Mauricio) ----------
async function pantallaFamilia() {
  pintar(esqueleto("Familia y accesos", 3) + barra("ajustes"));
  const u = await leerUso();
  if (!u?.admin) return pintar(`<main><a class="volver" href="#/ajustes">‹ Ajustes</a><h1>Familia y accesos</h1><p class="suave">Solo el administrador ve esta parte.</p></main>${barra("ajustes")}`);
  const personas = u.personas || [];
  const creditos = u.saldo !== undefined;
  const sis = u.sistema || {};
  const nombres = { busqueda: "búsquedas", vigilancia: "vigilar", casa: "casas" };
  const sinRepartir = (u.bolsa || 0) - (u.repartido || 0);
  const tarjetaPersona = (p) => {
    const yo = p.email === (usuario.email || "").toLowerCase();
    const gastos = Object.entries(p.gastado || {}).map(([k, v]) => `${nombres[k] || k} ${v}`).join(" · ");
    return `<section class="tarjeta pila persona-acceso ${p.pausado ? "pausada" : ""}" data-email="${esc(p.email)}" data-nombre="${esc(p.nombre || p.email)}">
      <span class="cabeza"><span class="titulo">${esc(p.nombre || p.email)}</span>
        ${p.pausado ? `<span class="insignia rojo">En pausa</span>` : p.entro ? `<span class="insignia verde">Activo</span>` : `<span class="insignia gris">Sin entrar</span>`}</span>
      <span class="suave pequeno">${esc(p.email)}</span>
      ${creditos ? `
        <p class="saldo chico"><b>${Math.max(p.saldo ?? 0, 0)}</b> <span>créditos de ${p.creditos_mes} al mes</span></p>
        ${barraUso(p.creditos_mes - Math.max(p.saldo ?? 0, 0), p.creditos_mes)}
        <p class="suave pequeno">${p.busquedas} búsquedas · vigila ${p.vigilados} · ${p.casas} casas${gastos ? ` · gastó: ${gastos}` : ""}${p.pausados_creditos ? ` · <b>${p.pausados_creditos} pausados por falta de créditos</b>` : ""}</p>
        <div class="ajuste-mes">
          <span>Mensualidad</span>
          <button class="paso menos" aria-label="Quitar 50 a la mensualidad">−</button>
          <b class="mens">${p.creditos_mes}</b>
          <button class="paso mas" aria-label="Sumar 50 a la mensualidad">+</button>
        </div>
        ${p.entro ? `<div class="regalos"><span class="suave pequeno">Dar extra este mes:</span>
          ${[20, 50, 100].map((n) => `<button class="chip regalo" data-n="${n}">+${n}</button>`).join("")}</div>` : ""}
      ` : `<div class="uso-fila"><span>Búsquedas</span><b>${p.busquedas}</b></div>`}
      ${yo ? "" : `<div class="fila-botones">
        <button class="boton chico pausar">${p.pausado ? "Reanudar" : "Pausar"}</button>
        <button class="boton chico quitar">Quitar acceso</button>
      </div>`}
    </section>`;
  };
  pintar(`
    <main>
      <a class="volver" href="#/ajustes">‹ Ajustes</a>
      <h1>Familia y accesos</h1>
      <p class="suave">Solo entran los correos de esta lista. Tú repartes los créditos: cada búsqueda gasta 10, vigilar un producto 1 al día y cada casa guardada 1 a la semana.</p>
      ${creditos ? `
      <section class="tarjeta pila uso">
        <span class="titulo">Bolsa de la familia</span>
        <p class="saldo"><b>${Number(u.bolsa).toLocaleString("es-MX")}</b> <span>créditos al mes</span></p>
        <p class="suave pequeno">Repartidos ${u.repartido}${sinRepartir >= 0 ? ` · sin repartir ${sinRepartir}` : ` · <b class="rojo-t">te pasaste por ${-sinRepartir}</b>`}. La bolsa está calculada para no salir de lo gratis.</p>
        <div class="uso-fila"><span>Búsquedas de la familia</span><b>${u.familia_busquedas} de ${u.familia_cupo}</b></div>${barraUso(u.familia_busquedas, u.familia_cupo)}
        <div class="uso-fila"><span>Productos vigilados</span><b>${u.familia_vigilados} de ${u.familia_tope}</b></div>${barraUso(u.familia_vigilados, u.familia_tope)}
      </section>
      ${sis.lectura_tope ? `<section class="tarjeta pila uso">
        <span class="titulo">Servicios gratis este mes</span>
        <div class="uso-fila"><span>Lectura de tiendas</span><b>${sis.lectura_creditos.toLocaleString("es-MX")} de ${sis.lectura_tope.toLocaleString("es-MX")}</b></div>${barraUso(sis.lectura_creditos, sis.lectura_tope)}
        <div class="uso-fila"><span>Google Shopping</span><b>${sis.google_busquedas} de ${sis.google_tope}</b></div>${barraUso(sis.google_busquedas, sis.google_tope)}
        <p class="suave pequeno">Si alguna barra se pone roja, baja mensualidades o pausa a alguien. Actualizado cada hora.</p>
      </section>` : ""}` : `<p class="nota">Falta activar los créditos (archivo 06_creditos.sql en Supabase).</p>`}
      <h2 class="seccion">Personas</h2>
      ${personas.map(tarjetaPersona).join("")}
      <form id="f-invitar" class="tarjeta pila">
        <span class="titulo">Invitar a alguien</span>
        <label for="inv-nombre">Nombre</label>
        <input id="inv-nombre" required placeholder="Ej. Mamá, Tía Lupita" autocomplete="off">
        <label for="inv-correo">Su correo</label>
        <input id="inv-correo" type="email" inputmode="email" required placeholder="nombre@gmail.com" autocomplete="off">
        <label>Créditos al mes</label>
        <div class="segmentos tres" role="radiogroup" aria-label="Créditos al mes">
          ${[100, 200, 300].map((n) => `<button type="button" class="segmento cupo" role="radio" data-n="${n}" aria-checked="${n === 200}">${n}</button>`).join("")}
        </div>
        <button class="boton principal" type="submit">Invitar</button>
        <p class="suave pequeno">Después mándale la liga de la app. Entra con ese mismo correo.</p>
      </form>
    </main>${barra("ajustes")}`);
  let cupo = 200;
  document.querySelectorAll(".cupo").forEach((b) => (b.onclick = () => {
    cupo = Number(b.dataset.n);
    document.querySelectorAll(".cupo").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  }));
  const tarjetaDe = (b) => b.closest(".persona-acceso");
  document.querySelectorAll(".paso").forEach((b) => (b.onclick = async () => {
    const t = tarjetaDe(b), el = t.querySelector(".mens");
    const nuevo = Math.max(0, Number(el.textContent) + (b.classList.contains("mas") ? 50 : -50));
    const { error } = await db.rpc("admin_mensualidad", { correo: t.dataset.email, creditos: nuevo });
    if (error) return aviso(mensajeBase(error, "No se pudo cambiar."), "error");
    el.textContent = nuevo;
    aviso(`${t.dataset.nombre}: ${nuevo} créditos al mes.`);
  }));
  document.querySelectorAll(".regalo").forEach((b) => (b.onclick = async () => {
    const t = tarjetaDe(b);
    const { error } = await db.rpc("admin_regalar", { correo: t.dataset.email, creditos: Number(b.dataset.n), nota: null });
    if (error) return aviso(mensajeBase(error, "No se pudo."), "error");
    aviso(`Listo: +${b.dataset.n} créditos para ${t.dataset.nombre}.`);
    pantallaFamilia();
  }));
  document.querySelectorAll(".pausar").forEach((b) => (b.onclick = async () => {
    const t = tarjetaDe(b), pausar = b.textContent.trim() === "Pausar";
    if (pausar && !confirm(`¿Pausar a ${t.dataset.nombre}? No podrá buscar y se detiene la vigilancia de sus productos hasta que la reanudes.`)) return;
    const { error } = await db.rpc("admin_pausar", { correo: t.dataset.email, pausar });
    if (error) return aviso(mensajeBase(error, "No se pudo."), "error");
    aviso(pausar ? `${t.dataset.nombre} quedó en pausa.` : `${t.dataset.nombre} ya está activo otra vez.`);
    pantallaFamilia();
  }));
  document.getElementById("f-invitar").onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById("inv-correo").value.trim().toLowerCase();
    const nombre = document.getElementById("inv-nombre").value.trim();
    const fila = creditos ? { email, nombre, creditos_mes: cupo } : { email, nombre, busquedas_mes: cupo / 10, vigilados_max: 4 };
    const { error } = await db.from("invitados").upsert(fila, { onConflict: "email" });
    if (error) return aviso("No se pudo invitar. Revisa el correo.", "error");
    aviso(`Listo. ${nombre} ya puede entrar con ${email}.`);
    const texto = `Hola ${nombre}, te invité a Cazador de Ofertas, la app de la familia para comprar al mejor precio. Ábrela en tu celular, escribe tu correo (${email}) y luego el código de 6 números que te llega por correo: https://msantos4321-bit.github.io/cazador-app/`;
    await pantallaFamilia();
    document.getElementById("f-invitar").insertAdjacentHTML("beforebegin", `<section class="tarjeta pila invitado-listo"><span class="titulo">${esc(nombre)} ya tiene acceso</span><p class="suave">Mándale la liga por WhatsApp:</p>${compartirBoton(texto, "", "Mandar por WhatsApp")}</section>`);
    activarCompartir();
  };
  document.querySelectorAll(".quitar").forEach((b) => (b.onclick = async () => {
    const t = tarjetaDe(b);
    if (!confirm(`¿Quitarle el acceso a ${t.dataset.nombre}? Ya no podrá buscar ni vigilar productos nuevos.`)) return;
    const { error } = await db.from("invitados").delete().eq("email", t.dataset.email);
    if (error) return aviso("No se pudo quitar.", "error");
    aviso("Acceso quitado.");
    pantallaFamilia();
  }));
}

// ---------- ajustes ----------
async function pantallaAjustes() {
  const [{ data: perfil }, uso] = await Promise.all([db.from("perfiles").select("*").eq("id", usuario.id).single(), leerUso()]);
  pintar(`
    <main>
      <p class="ceja">Ajustes</p>
      <h1>Tus datos</h1>
      ${tarjetaUso(uso)}
      <a class="tarjeta enlace-tarjeta" href="#/tallas"><span class="titulo">Tallas</span><span class="suave">Las tuyas y las que te compartió tu familia</span></a>
      ${uso?.admin ? `<a class="tarjeta enlace-tarjeta" href="#/familia"><span class="titulo">Familia y accesos</span><span class="suave">Repartir créditos, pausar o invitar</span></a>
        <a class="tarjeta enlace-tarjeta" href="#/uso"><span class="titulo">Cómo se usa la app</span><span class="suave">Búsquedas de Google que quedan, qué busca la familia y qué abre</span></a>` : ""}
      <form id="f-nombre" class="tarjeta pila">
        <label for="nombre">¿Cómo te llamas?</label>
        <input id="nombre" value="${esc(perfil?.nombre || "")}" autocomplete="name">
        <button class="boton" type="submit">Guardar</button>
      </form>
      <section class="tarjeta pila" id="avisos">
        <span class="titulo">Avisos en este celular</span>
        <p class="suave">Te llega una notificación cuando baja el precio de lo que vigilas o cuando convenga comprar.</p>
        <div id="avisos-estado"><div class="esqueleto" style="height:48px"></div></div>
      </section>
      <section class="tarjeta pila">
        <span class="titulo">Tamaño de la letra</span>
        <div class="segmentos" role="radiogroup" aria-label="Tamaño de la letra">
          <button class="segmento" role="radio" data-letra="normal" aria-checked="${leerLetra() === "normal"}">Normal</button>
          <button class="segmento grande-a" role="radio" data-letra="grande" aria-checked="${leerLetra() === "grande"}">Grande</button>
        </div>
      </section>
      <section class="tarjeta pila">
        <span class="titulo">Ponla en tu pantalla de inicio</span>
        <p class="suave"><b>iPhone:</b> en Safari toca Compartir ⬆︎ y luego "Agregar a inicio".<br><b>Android:</b> en Chrome toca ⋮ y luego "Agregar a la pantalla principal".</p>
      </section>
      <p class="suave pequeno">Entraste como ${esc(usuario.email)}</p>
      <button class="boton" id="salir">Salir</button>
    </main>${barra("ajustes")}`);
  document.querySelectorAll(".segmento").forEach((b) => (b.onclick = () => {
    ponerLetra(b.dataset.letra);
    document.querySelectorAll(".segmento").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  }));
  document.getElementById("f-nombre").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await db.from("perfiles").update({ nombre: document.getElementById("nombre").value.trim() }).eq("id", usuario.id);
    aviso(error ? "No se pudo guardar." : "Guardado.", error ? "error" : "");
  };
  pintarAvisos();
  document.getElementById("salir").onclick = async () => { await db.auth.signOut(); location.hash = ""; arrancar(); };
}

async function pintarAvisos() {
  const caja = document.getElementById("avisos-estado");
  if (!caja) return;
  const estado = await estadoAvisos();
  const textos = {
    activo: `<p><span class="insignia verde">Activados</span></p><button class="boton" id="prueba-aviso">Mandarme un aviso de prueba</button>`,
    apagado: `<button class="boton principal" id="activar-avisos">Activar avisos</button>`,
    bloqueado: `<p class="nota">Los avisos están bloqueados para esta página. Ábrelos en los permisos del navegador (el candado junto a la dirección) y vuelve a intentar.</p>`,
    instalar: `<p class="nota">En iPhone primero pon la app en tu pantalla de inicio: en Safari toca Compartir ⬆︎ y luego «Agregar a inicio». Ábrela desde ahí y vuelve a esta pantalla.</p>`,
    "no-sirve": `<p class="nota">Este navegador no recibe avisos. En Android usa Chrome; en iPhone, instala la app en la pantalla de inicio.</p>`,
  };
  caja.innerHTML = textos[estado];
  const act = document.getElementById("activar-avisos");
  if (act) act.onclick = async () => { act.disabled = true; await activarAvisos(); pintarAvisos(); };
  const prueba = document.getElementById("prueba-aviso");
  if (prueba) prueba.onclick = async () => {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification("Cazador de Ofertas", { body: "Así te van a llegar los avisos de precios.", icon: "icono-192.png", badge: "icono-192.png" });
  };
}

// ---------- panel "Cómo se usa" (solo Mauricio) ----------
async function pantallaUso() {
  pintar(esqueleto("Cómo se usa", 3) + barra("ajustes"));
  const { data: u, error } = await db.rpc("panel_uso");
  if (error || !u) return pintar(`<main><a class="volver" href="#/ajustes">‹ Ajustes</a><h1>Solo para el administrador</h1></main>${barra("ajustes")}`);
  const pct = Math.min(100, Math.round((u.google_usadas / Math.max(1, u.google_tope)) * 100));
  const lista = (filas, f) => filas.length ? `<ul class="lista-tallas">${filas.map(f).join("")}</ul>` : `<p class="suave">Todavía nada este mes.</p>`;
  pintar(`
    <main>
      <a class="volver" href="#/ajustes">‹ Ajustes</a>
      <p class="ceja">Este mes</p>
      <h1>Cómo se usa la app</h1>
      <section class="tarjeta pila">
        <span class="titulo">Búsquedas de Google</span>
        <div class="medidor"><i style="width:${pct}%"></i></div>
        <p><b>${u.google_usadas}</b> de ${u.google_tope} usadas · quedan <b>${Math.max(0, u.google_tope - u.google_usadas)}</b>. Se renuevan el día 1.</p>
        <p class="suave pequeno">${u.de_memoria} búsquedas salieron de la memoria (no gastaron). ${u.ms_promedio ? `Tardan ${(u.ms_promedio / 1000).toFixed(1)} s en promedio.` : ""}${u.fallidas ? ` ${u.fallidas} fallaron.` : ""}</p>
      </section>
      <div class="cifras">
        <div><b>${u.busquedas}</b><span>búsquedas</span></div>
        <div><b>${u.clics}</b><span>ligas abiertas</span></div>
        <div><b>${u.precios_anotados}</b><span>precios anotados</span></div>
        <div><b>${u.analisis}</b><span>análisis a fondo</span></div>
        <div><b>${u.celulares_con_avisos}</b><span>celulares con avisos</span></div>
      </div>
      <h2 class="seccion">Por persona</h2>
      ${lista(u.por_persona, (x) => `<li><b>${esc(x.nombre)}</b> · ${x.busquedas} búsquedas · ${x.anotados} precios · ${x.clics} ligas</li>`)}
      <h2 class="seccion">Lo más buscado</h2>
      ${lista(u.lo_mas_buscado, (x) => `<li>${esc(x.texto)} <span class="suave">· ${x.veces}</span></li>`)}
      <h2 class="seccion">Tiendas que más abren</h2>
      ${lista(u.tiendas_abiertas, (x) => `<li>${esc(x.tienda)} <span class="suave">· ${x.veces}</span></li>`)}
    </main>${barra("ajustes")}`);
}

// ---------- rutas ----------
async function enrutar() {
  document.querySelectorAll(".hoja-fondo").forEach((h) => h.remove());   // ninguna hoja se queda abierta al cambiar de pantalla
  if (!usuario) return pantallaEntrar();
  const [, ruta, id] = (location.hash || "#/hoy").split("/");
  if (ruta === "producto" && id) return pantallaProducto(id);
  if (ruta === "agregar") return pantallaAgregar(flujo?.texto || "");
  if (ruta === "afinar") return pantallaAfinar();
  if (ruta === "resultados" && id) return pantallaResultados(decodeURIComponent(location.hash.slice("#/resultados/".length)));
  if (ruta === "escanear") return pantallaEscanear();
  if (ruta === "foto") return pantallaFoto();
  if (ruta === "autos" && id) return pantallaAutos(decodeURIComponent(location.hash.slice("#/autos/".length)));
  if (ruta === "precio" && id) return pantallaPrecio(id.replace(/\D/g, ""));
  if (ruta === "super") return pantallaSuper();
  if (ruta === "liga" && id) return pantallaLiga(decodeURIComponent(location.hash.slice("#/liga/".length)));
  if (ruta === "solicitud" && id) return pantallaSolicitud(id);
  if (ruta === "ajustes") return pantallaAjustes();
  if (ruta === "tallas") return pantallaTallas();
  if (ruta === "casas") return pantallaCasas();
  if (ruta === "familia") return pantallaFamilia();
  if (ruta === "uso") return pantallaUso();
  return pantallaHoy();
}

async function arrancar() {
  const { data } = await db.auth.getSession();
  usuario = data.session?.user || null;
  enrutar();
}

db.auth.onAuthStateChange((_evento, sesion) => {
  const antes = usuario?.id;
  usuario = sesion?.user || null;
  if (antes !== usuario?.id) enrutar();
});
window.addEventListener("hashchange", enrutar);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
arrancar();
