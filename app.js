(function () {
  const cfg = window.CONFIG;
  const L_ = window.L;
  const Lg = window.Logic;
  const $ = (id) => document.getElementById(id);

  const lugares = cfg.lugares;
  const usaNube = !!(cfg.supabase && cfg.supabase.url && cfg.supabase.anonKey);
  const LS_REPORTES = "sub_reportes_v1";
  const LS_VIVAS = "sub_vivas_v1";
  const LS_RUTA = "sub_ruta_v1";
  const LS_ULTIMO = "sub_ultimo_envio";

  let route = null;
  let lugarD = [];
  let reportes = [];
  let vivas = [];
  let dirSel = 1;
  let sdirSel = 1;
  let marcadores = [];
  let puntoOtro = null;
  let marcaOtro = null;

  // ---------- Mapa ----------
  const map = L_.map("map", { zoomControl: true }).setView([32.55, -116.85], 10);
  L_.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);

  lugares.forEach((l) => {
    L_.circleMarker([l.lat, l.lng], { radius: 6, color: "#0f766e", weight: 2, fillColor: "#fff", fillOpacity: 1 })
      .addTo(map).bindTooltip(l.nombre, { direction: "top" });
  });

  // ---------- Ruta ----------
  function firma() { return JSON.stringify(lugares.map((l) => [l.lat, l.lng])); }

  async function cargarRuta() {
    try {
      const cache = JSON.parse(localStorage.getItem(LS_RUTA) || "null");
      if (cache && cache.firma === firma() && cache.pts && cache.pts.length > 10) return cache.pts;
    } catch (e) { /* ignorar */ }
    try {
      const coords = lugares.map((l) => l.lng + "," + l.lat).join(";");
      const url = "https://router.project-osrm.org/route/v1/driving/" + coords + "?overview=full&geometries=geojson";
      const res = await fetch(url);
      const data = await res.json();
      if (data.routes && data.routes[0]) {
        const pts = data.routes[0].geometry.coordinates.map((c) => [c[1], c[0]]);
        try { localStorage.setItem(LS_RUTA, JSON.stringify({ firma: firma(), pts })); } catch (e) { /* ignorar */ }
        return pts;
      }
    } catch (e) { /* usar respaldo */ }
    return lugares.map((l) => [l.lat, l.lng]); // respaldo: línea recta entre lugares
  }

  // ---------- Almacenamiento ----------
  function cabeceras(extra) {
    const k = cfg.supabase.anonKey;
    const h = { apikey: k };
    if (k.indexOf("eyJ") === 0) h.Authorization = "Bearer " + k; // solo claves JWT antiguas
    return Object.assign(h, extra || {});
  }
  function api(ruta) { return cfg.supabase.url + "/rest/v1/" + ruta; }

  async function leerReportes() {
    if (usaNube) {
      try {
        const desde = new Date(Date.now() - cfg.vigenciaMin * 60000).toISOString();
        const res = await fetch(api("reportes?select=creado,lugar,dir,lat,lng&creado=gte." + desde + "&order=creado.asc"), { headers: cabeceras() });
        if (res.ok) {
          const rows = await res.json();
          return rows.map((r) => ({ ts: new Date(r.creado).getTime(), lugar: r.lugar, dir: r.dir, lat: r.lat, lng: r.lng }));
        }
      } catch (e) { /* caer a local */ }
    }
    try { return JSON.parse(localStorage.getItem(LS_REPORTES) || "[]"); } catch (e) { return []; }
  }

  async function guardarReporte(r) {
    if (usaNube) {
      const res = await fetch(api("reportes"), {
        method: "POST",
        headers: cabeceras({ "Content-Type": "application/json", Prefer: "return=minimal" }),
        body: JSON.stringify({ lugar: r.lugar, dir: r.dir, lat: r.lat, lng: r.lng })
      });
      if (!res.ok) throw new Error("No se pudo enviar");
      return;
    }
    const cur = await leerReportes();
    cur.push(r);
    localStorage.setItem(LS_REPORTES, JSON.stringify(cur.filter((x) => Date.now() - x.ts < 3 * 3600000)));
  }

  async function leerVivas() {
    if (usaNube) {
      try {
        const desde = new Date(Date.now() - cfg.vigenciaMin * 60000).toISOString();
        const res = await fetch(api("ubicaciones_vivas?select=sesion,creado,lat,lng,dir&creado=gte." + desde + "&order=creado.asc"), { headers: cabeceras() });
        if (res.ok) {
          const rows = await res.json();
          return rows.map((r) => ({ sesion: r.sesion, ts: new Date(r.creado).getTime(), lat: r.lat, lng: r.lng, dir: r.dir }));
        }
      } catch (e) { /* caer a local */ }
    }
    try { return JSON.parse(localStorage.getItem(LS_VIVAS) || "[]"); } catch (e) { return []; }
  }

  async function guardarViva(v) {
    if (usaNube) {
      const res = await fetch(api("ubicaciones_vivas"), {
        method: "POST",
        headers: cabeceras({ "Content-Type": "application/json", Prefer: "return=minimal" }),
        body: JSON.stringify({ sesion: v.sesion, lat: v.lat, lng: v.lng, dir: v.dir })
      });
      if (!res.ok) throw new Error("No se pudo enviar");
      return;
    }
    const cur = (await leerVivas()).filter((x) => x.sesion !== v.sesion);
    cur.push(v);
    localStorage.setItem(LS_VIVAS, JSON.stringify(cur));
  }

  function limpiarViejos() {
    if (!usaNube) return;
    fetch(api("").replace("/rest/v1/", "/rest/v1/rpc/limpiar_viejos"), {
      method: "POST",
      headers: cabeceras({ "Content-Type": "application/json" }),
      body: "{}"
    }).catch(() => {});
  }

  // ---------- Procesamiento ----------
  function cercano(d) {
    let best = 0, bd = Infinity;
    lugarD.forEach((x, i) => { const dd = Math.abs(x - d); if (dd < bd) { bd = dd; best = i; } });
    return lugares[best].nombre;
  }

  function enriquecer(r) {
    if (r.lugar !== null && r.lugar !== undefined && lugares[r.lugar]) {
      return { ts: r.ts, lugar: r.lugar, dir: r.dir, d: lugarD[r.lugar], etiqueta: lugares[r.lugar].nombre };
    }
    if (typeof r.lat === "number" && typeof r.lng === "number") {
      const n = Lg.nearest(route, r.lat, r.lng);
      if (n.dist > 3) return null;
      return { ts: r.ts, lugar: null, dir: r.dir, d: n.d, etiqueta: "cerca de " + cercano(n.d) };
    }
    return null;
  }

  function procesarVivas() {
    const porSesion = {};
    vivas.forEach((v) => { if (!porSesion[v.sesion] || v.ts > porSesion[v.sesion].ts) porSesion[v.sesion] = v; });
    const ahora = Date.now();
    const tol = Lg.separacionKm(cfg, new Date(ahora));
    const out = [];
    const perdidas = []; // sesiones que dejaron de enviar: se siguen estimando desde su último punto
    Object.keys(porSesion).forEach((k) => {
      const v = porSesion[k];
      const edad = ahora - v.ts;
      if (edad > cfg.vigenciaMin * 60000) return;
      const n = Lg.nearest(route, v.lat, v.lng);
      if (n.dist > 1.5) return; // lejos de la ruta: no se publica
      if (edad <= cfg.vigenciaVivaMin * 60000) {
        out.push({ dir: v.dir, pos: [v.lat, v.lng], d: n.d, seg: edad / 1000 });
      } else {
        perdidas.push({ ts: v.ts, lugar: null, dir: v.dir, d: n.d, etiqueta: "última ubicación compartida, cerca de " + cercano(n.d) });
      }
    });
    out.sort((a, b) => a.seg - b.seg);
    const unicos = [];
    out.forEach((v) => {
      if (!unicos.some((u) => u.dir === v.dir && Math.abs(u.d - v.d) < tol)) unicos.push(v);
    });
    return { vivas: unicos, perdidas, tol };
  }

  // ---------- Render ----------
  function textoDir(d) { return d === 1 ? "hacia Tecate / El Hongo" : "hacia Tijuana"; }
  function haceMin(m) { return m < 1 ? "hace menos de 1 min" : "hace " + Math.round(m) + " min"; }
  function haceSeg(s) { return s < 60 ? "hace " + Math.max(1, Math.round(s)) + " s" : haceMin(s / 60); }

  function render() {
    if (!route) return;
    const pv = procesarVivas();
    const live = pv.vivas;
    const rep = reportes.map(enriquecer).filter(Boolean).concat(pv.perdidas);
    const estimadas = Lg.buildUnits(rep, lugarD, route, cfg, Date.now())
      .filter((u) => !live.some((v) => v.dir === u.dir && Math.abs(v.d - u.d) < pv.tol));

    marcadores.forEach((m) => map.removeLayer(m));
    marcadores = [];
    const items = [];

    live.forEach((v, i) => {
      const icon = L_.divIcon({ className: "", html: '<div class="bus live">' + (v.dir === 1 ? "🚌➡️" : "⬅️🚌") + "</div>", iconSize: [44, 24], iconAnchor: [22, 12] });
      const m = L_.marker(v.pos, { icon }).addTo(map).bindPopup(
        "<b>Camión con ubicación compartida</b><br>" + textoDir(v.dir) + "<br>Actualizado " + haceSeg(v.seg) +
        "<br><small>Un pasajero comparte su ubicación.</small>"
      );
      marcadores.push(m);
      items.push({
        html: "<b>Camión " + (i + 1) + " 📍 ubicación compartida</b> " + textoDir(v.dir) +
          "<small>Actualizado " + haceSeg(v.seg) + ", cerca de " + cercano(v.d) + ".</small>",
        pos: v.pos
      });
    });

    estimadas.forEach((u, i) => {
      const icon = L_.divIcon({ className: "", html: '<div class="bus">' + (u.dir === 1 ? "🚌➡️" : "⬅️🚌") + "</div>", iconSize: [44, 24], iconAnchor: [22, 12] });
      const c = L_.circle(u.pos, { radius: u.radioKm * 1000, color: "#14b8a6", weight: 1, fillOpacity: 0.1 }).addTo(map);
      const m = L_.marker(u.pos, { icon }).addTo(map).bindPopup(
        "<b>Camión (estimado)</b><br>" + textoDir(u.dir) + "<br>Último reporte " + haceMin(u.minutos) +
        ": " + u.etiqueta + "<br><small>Posición estimada, no en tiempo real.</small>"
      );
      marcadores.push(c, m);
      items.push({
        html: "<b>Camión " + (live.length + i + 1) + " (estimado)</b> " + textoDir(u.dir) +
          "<small>Último reporte " + haceMin(u.minutos) + ": " + u.etiqueta + ". Ahora estimado cerca de " + cercano(u.d) + ".</small>",
        pos: u.pos
      });
    });

    $("cuenta").textContent = items.length ? "(" + items.length + ")" : "";
    const ul = $("lista");
    ul.innerHTML = "";
    if (!items.length) ul.innerHTML = '<li style="cursor:default">Sin reportes recientes. Sé el primero en reportar.</li>';
    items.forEach((it) => {
      const li = document.createElement("li");
      li.innerHTML = it.html;
      li.onclick = () => map.setView(it.pos, 12);
      ul.appendChild(li);
    });
  }

  async function refrescar() {
    const [r, v] = await Promise.all([leerReportes(), leerVivas()]);
    reportes = r;
    vivas = v;
    render();
  }

  // ---------- Reporte manual ----------
  const sel = $("lugar");
  lugares.forEach((l, i) => {
    const o = document.createElement("option");
    o.value = i; o.textContent = l.nombre; sel.appendChild(o);
  });
  const oo = document.createElement("option");
  oo.value = "otro"; oo.textContent = "Otro lugar (escribir o marcar en el mapa)";
  sel.appendChild(oo);

  sel.onchange = () => {
    $("otroBox").hidden = sel.value !== "otro";
    if (sel.value !== "otro") quitarPunto();
  };

  function quitarPunto() {
    puntoOtro = null;
    if (marcaOtro) { map.removeLayer(marcaOtro); marcaOtro = null; }
    $("otroInfo").textContent = "";
  }

  function ponerPunto(lat, lng) {
    const n = Lg.nearest(route, lat, lng);
    if (n.dist > 3) {
      $("otroInfo").textContent = "Ese punto queda lejos de la ruta. Elige uno sobre la ruta.";
      return false;
    }
    puntoOtro = { lat: +lat.toFixed(4), lng: +lng.toFixed(4) };
    if (marcaOtro) map.removeLayer(marcaOtro);
    marcaOtro = L_.marker([lat, lng]).addTo(map);
    $("otroInfo").textContent = "Punto marcado cerca de " + cercano(n.d) + ".";
    return true;
  }

  map.on("click", (e) => { if (sel.value === "otro") ponerPunto(e.latlng.lat, e.latlng.lng); });

  $("btnBuscar").onclick = async () => {
    const q = $("buscar").value.trim();
    if (!q) return;
    $("otroInfo").textContent = "Buscando...";
    try {
      const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=mx&bounded=1" +
        "&viewbox=-117.2,32.7,-116.3,32.3&q=" + encodeURIComponent(q + ", Baja California");
      const res = await fetch(url, { headers: { "Accept-Language": "es" } });
      const data = await res.json();
      if (!data.length) { $("otroInfo").textContent = "No encontré ese lugar. Intenta con otro nombre o toca el mapa."; return; }
      const lat = parseFloat(data[0].lat), lng = parseFloat(data[0].lon);
      if (ponerPunto(lat, lng)) map.setView([lat, lng], 13);
    } catch (e) {
      $("otroInfo").textContent = "No se pudo buscar. Toca el mapa para marcar el punto.";
    }
  };

  function marcarDir(d) {
    dirSel = d;
    $("dirIda").classList.toggle("on", d === 1);
    $("dirVuelta").classList.toggle("on", d === -1);
  }
  $("dirIda").onclick = () => marcarDir(1);
  $("dirVuelta").onclick = () => marcarDir(-1);
  marcarDir(1);

  function aviso(t, ok) { const m = $("msg"); m.textContent = t; m.style.color = ok ? "#0f766e" : "#b91c1c"; }

  $("enviar").onclick = async () => {
    const ultimo = Number(localStorage.getItem(LS_ULTIMO) || 0);
    const falta = cfg.esperaEntreReportesSeg - (Date.now() - ultimo) / 1000;
    if (falta > 0) { aviso("Espera " + Math.ceil(falta) + " s antes de enviar otro reporte.", false); return; }

    let reporte;
    if (sel.value === "otro") {
      if (!puntoOtro) { aviso("Escribe un lugar y presiona Buscar, o toca el mapa para marcar el punto.", false); return; }
      reporte = { ts: Date.now(), lugar: null, dir: dirSel, lat: puntoOtro.lat, lng: puntoOtro.lng };
    } else {
      reporte = { ts: Date.now(), lugar: Number(sel.value), dir: dirSel, lat: null, lng: null };
    }

    const btn = $("enviar");
    btn.disabled = true;
    try {
      await guardarReporte(reporte);
      localStorage.setItem(LS_ULTIMO, String(Date.now()));
      aviso("Gracias, reporte enviado.", true);
      if (sel.value === "otro") quitarPunto();
      await refrescar();
    } catch (e) {
      aviso("No se pudo enviar el reporte. Intenta de nuevo.", false);
    } finally {
      btn.disabled = false;
    }
  };

  $("detectar").onclick = () => {
    const r = Lg.parseMensaje($("wpp").value, lugares);
    if (r.lugar === null && r.dir === null) { aviso("No pude detectar lugar ni dirección. Elígelos manualmente.", false); return; }
    if (r.lugar !== null) { sel.value = r.lugar; sel.onchange(); }
    if (r.dir !== null) marcarDir(r.dir);
    aviso("Detecté: " + (r.lugar !== null ? lugares[r.lugar].nombre : "lugar sin detectar") + ", " +
      (r.dir !== null ? textoDir(r.dir) : "dirección sin detectar") + ". Revisa y presiona Enviar reporte.", true);
  };

  $("compartir").onclick = () => {
    const txt = "Mapa comunitario del camión Tijuana, Tecate y El Hongo. Reporta dónde viste el camión: " + location.href;
    window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
  };

  // ---------- Compartir ubicación en vivo ----------
  let watchId = null;
  let sesion = null;
  let ultimoEnvio = 0;
  let wakeLock = null;
  let timerMax = null;

  function avisoGPS(t, ok) { const m = $("msgGPS"); m.textContent = t; m.style.color = ok ? "#0f766e" : "#b91c1c"; }

  function marcarSDir(d) {
    sdirSel = d;
    $("sdirIda").classList.toggle("on", d === 1);
    $("sdirVuelta").classList.toggle("on", d === -1);
  }
  $("sdirIda").onclick = () => marcarSDir(1);
  $("sdirVuelta").onclick = () => marcarSDir(-1);
  marcarSDir(1);

  function nuevaSesion() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  async function pedirPantalla() {
    try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) { wakeLock = null; }
  }

  function alRecibirPosicion(p) {
    const ahora = Date.now();
    if (ahora - ultimoEnvio < cfg.intervaloGPSSeg * 1000) return;
    const lat = +p.coords.latitude.toFixed(4);
    const lng = +p.coords.longitude.toFixed(4);
    const n = Lg.nearest(route, lat, lng);
    if (n.dist > 1.5) {
      avisoGPS("Estás lejos de la ruta, por ahora no se publica tu ubicación.", false);
      return;
    }
    ultimoEnvio = ahora;
    const v = { sesion, ts: ahora, lat, lng, dir: sdirSel };
    guardarViva(v).then(() => {
      avisoGPS("Compartiendo tu ubicación. Mantén esta pantalla abierta.", true);
      vivas = vivas.filter((x) => x.sesion !== sesion).concat([v]);
      render();
    }).catch(() => avisoGPS("No se pudo enviar tu ubicación. Reintentando.", false));
  }

  function alFallarGPS(err) {
    if (err && err.code === 1) {
      avisoGPS("No diste permiso de ubicación. Actívalo en el navegador para compartir.", false);
      detenerCompartir();
    } else {
      avisoGPS("No se pudo obtener tu ubicación. Intentando de nuevo.", false);
    }
  }

  function iniciarCompartir() {
    if (!navigator.geolocation) { avisoGPS("Tu navegador no permite compartir ubicación.", false); return; }
    if (!$("confirmo").checked) { avisoGPS("Marca la casilla para confirmar que vas a bordo del camión.", false); return; }
    if (watchId !== null) return;
    sesion = nuevaSesion();
    ultimoEnvio = 0;
    watchId = navigator.geolocation.watchPosition(alRecibirPosicion, alFallarGPS, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
    pedirPantalla();
    timerMax = setTimeout(() => { avisoGPS("Se detuvo el uso compartido por límite de tiempo.", true); detenerCompartir(true); }, cfg.maxCompartirMin * 60000);
    $("banner").hidden = false;
    $("shareOff").hidden = true;
    avisoGPS("Buscando tu ubicación...", true);
  }

  function detenerCompartir(conservarAviso) {
    if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    if (timerMax) { clearTimeout(timerMax); timerMax = null; }
    if (wakeLock) { try { wakeLock.release(); } catch (e) { /* ignorar */ } wakeLock = null; }
    sesion = null;
    $("banner").hidden = true;
    $("shareOff").hidden = false;
    $("confirmo").checked = false;
    if (!conservarAviso) avisoGPS("Dejaste de compartir tu ubicación.", true);
  }

  $("btnCompartirGPS").onclick = iniciarCompartir;
  $("detener").onclick = () => detenerCompartir();
  window.addEventListener("pagehide", () => detenerCompartir(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && watchId !== null) pedirPantalla();
  });

  $("modo").textContent = usaNube ? "Reportes compartidos" : "Modo local (demo)";

  // ---------- Aviso de derechos ----------
  $("derechos").textContent = "© " + (cfg.anio || new Date().getFullYear()) + " " + (cfg.autor || "") +
    ". Todos los derechos reservados. Mapa © colaboradores de OpenStreetMap.";

  // ---------- Tema claro / oscuro ----------
  function aplicarTema(t, guardar) {
    document.documentElement.setAttribute("data-tema", t);
    $("tema").textContent = t === "dark" ? "☀️" : "🌙";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#0b3b38" : "#0f766e");
    if (guardar) { try { localStorage.setItem("tema", t); } catch (e) { /* ignorar */ } }
  }
  aplicarTema(document.documentElement.getAttribute("data-tema") || "light", false);
  $("tema").onclick = () => aplicarTema(document.documentElement.getAttribute("data-tema") === "dark" ? "light" : "dark", true);

  // ---------- Instalar como app ----------
  let promptInstalar = null;
  const yaInstalada = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptInstalar = e;
    if (!yaInstalada) $("instalar").hidden = false;
  });
  $("instalar").onclick = async () => {
    if (!promptInstalar) return;
    promptInstalar.prompt();
    await promptInstalar.userChoice;
    promptInstalar = null;
    $("instalar").hidden = true;
  };
  window.addEventListener("appinstalled", () => { $("instalar").hidden = true; });
  if (!yaInstalada && /iphone|ipad|ipod/i.test(navigator.userAgent)) $("instalarIOS").hidden = false;
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- Inicio ----------
  (async function init() {
    const pts = await cargarRuta();
    route = Lg.buildRoute(pts);
    lugarD = lugares.map((l) => Lg.projectOnRoute(route, l.lat, l.lng));
    const linea = L_.polyline(pts, { color: "#0f766e", weight: 4, opacity: 0.6 }).addTo(map);
    map.fitBounds(linea.getBounds(), { padding: [20, 20] });
    limpiarViejos();
    await refrescar();
    setInterval(render, 10000);
    setInterval(refrescar, 15000);
  })();
})();
