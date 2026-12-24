(function () {
  const cfg = window.CONFIG;
  const L_ = window.L;
  const Lg = window.Logic;
  const $ = (id) => document.getElementById(id);

  const lugares = cfg.lugares;
  const usaNube = !!(cfg.supabase && cfg.supabase.url && cfg.supabase.anonKey);
  const LS_REPORTES = "sub_reportes_v1";
  const LS_RUTA = "sub_ruta_v1";
  const LS_ULTIMO = "sub_ultimo_envio";

  let route = null;
  let lugarD = [];
  let reportes = [];
  let dirSel = 1;
  let marcadores = [];
  let rutaLinea = null;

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
  function firma() { return JSON.stringify(lugares.map((l) => [l.lat, l.lng])); }

  // ---------- Almacenamiento ----------
  function cabeceras(extra) {
    const k = cfg.supabase.anonKey;
    const h = { apikey: k };
    if (k.indexOf("eyJ") === 0) h.Authorization = "Bearer " + k; // solo claves JWT antiguas
    return Object.assign(h, extra || {});
  }
  async function leerReportes() {
    if (usaNube) {
      try {
        const desde = new Date(Date.now() - cfg.vigenciaMin * 60000).toISOString();
        const res = await fetch(cfg.supabase.url + "/rest/v1/reportes?select=creado,lugar,dir&creado=gte." + desde + "&order=creado.asc", {
          headers: cabeceras()
        });
        if (res.ok) {
          const rows = await res.json();
          return rows.map((r) => ({ ts: new Date(r.creado).getTime(), lugar: r.lugar, dir: r.dir }));
        }
      } catch (e) { /* caer a local */ }
    }
    try { return JSON.parse(localStorage.getItem(LS_REPORTES) || "[]"); } catch (e) { return []; }
  }

  async function guardarReporte(r) {
    if (usaNube) {
      const res = await fetch(cfg.supabase.url + "/rest/v1/reportes", {
        method: "POST",
        headers: cabeceras({ "Content-Type": "application/json", Prefer: "return=minimal" }),
        body: JSON.stringify({ lugar: r.lugar, dir: r.dir })
      });
      if (!res.ok) throw new Error("No se pudo enviar");
      return;
    }
    const cur = await leerReportes();
    cur.push(r);
    const recientes = cur.filter((x) => Date.now() - x.ts < 3 * 3600000);
    localStorage.setItem(LS_REPORTES, JSON.stringify(recientes));
  }

  // ---------- Render ----------
  function textoDir(d) { return d === 1 ? "hacia Tecate / El Hongo" : "hacia Tijuana"; }
  function haceMin(m) { return m < 1 ? "hace menos de 1 min" : "hace " + Math.round(m) + " min"; }

  function render() {
    if (!route) return;
    const units = Lg.buildUnits(reportes, lugarD, route, cfg, Date.now());
    marcadores.forEach((m) => map.removeLayer(m));
    marcadores = [];

    units.forEach((u) => {
      const icon = L_.divIcon({ className: "", html: '<div class="bus">' + (u.dir === 1 ? "🚌➡️" : "⬅️🚌") + "</div>", iconSize: [44, 24], iconAnchor: [22, 12] });
      const c = L_.circle(u.pos, { radius: u.radioKm * 1000, color: "#14b8a6", weight: 1, fillOpacity: 0.1 }).addTo(map);
      const m = L_.marker(u.pos, { icon }).addTo(map).bindPopup(
        "<b>Unidad " + u.id + "</b><br>" + textoDir(u.dir) + "<br>Último reporte " + haceMin(u.minutos) +
        " en " + lugares[u.lugar].nombre + "<br><small>Posición estimada, no en tiempo real.</small>"
      );
      marcadores.push(c, m);
    });

    $("cuenta").textContent = units.length ? "(" + units.length + ")" : "";
    const ul = $("lista");
    ul.innerHTML = "";
    if (!units.length) {
      ul.innerHTML = '<li style="cursor:default">Sin reportes recientes. Sé el primero en reportar.</li>';
    }
    units.forEach((u) => {
      const li = document.createElement("li");
      li.innerHTML = "<b>Unidad " + u.id + "</b> " + textoDir(u.dir) +
        "<small>Último reporte " + haceMin(u.minutos) + " en " + lugares[u.lugar].nombre +
        ". Ahora estimada cerca de " + cercano(u.d) + ".</small>";
      li.onclick = () => { map.setView(u.pos, 12); };
      ul.appendChild(li);
    });
  }

  function cercano(d) {
    let best = 0, bd = Infinity;
    lugarD.forEach((x, i) => { const dd = Math.abs(x - d); if (dd < bd) { bd = dd; best = i; } });
    return lugares[best].nombre;
  }

  async function refrescar() {
    reportes = await leerReportes();
    render();
  }

  // ---------- UI ----------
  const sel = $("lugar");
  lugares.forEach((l, i) => {
    const o = document.createElement("option");
    o.value = i; o.textContent = l.nombre; sel.appendChild(o);
  });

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
    const btn = $("enviar");
    btn.disabled = true;
    try {
      await guardarReporte({ ts: Date.now(), lugar: Number(sel.value), dir: dirSel });
      localStorage.setItem(LS_ULTIMO, String(Date.now()));
      aviso("Gracias, reporte enviado.", true);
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
    if (r.lugar !== null) sel.value = r.lugar;
    if (r.dir !== null) marcarDir(r.dir);
    aviso("Detecté: " + (r.lugar !== null ? lugares[r.lugar].nombre : "lugar sin detectar") + ", " +
      (r.dir !== null ? textoDir(r.dir) : "dirección sin detectar") + ". Revisa y presiona Enviar reporte.", true);
  };

  $("compartir").onclick = () => {
    const txt = "Mapa comunitario del camión Tijuana, Tecate y El Hongo. Reporta dónde viste el camión: " + location.href;
    window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
  };

  $("modo").textContent = usaNube ? "Reportes compartidos" : "Modo local (demo)";

  // ---------- Inicio ----------
  (async function init() {
    const pts = await cargarRuta();
    route = Lg.buildRoute(pts);
    lugarD = lugares.map((l) => Lg.projectOnRoute(route, l.lat, l.lng));
    rutaLinea = L_.polyline(pts, { color: "#0f766e", weight: 4, opacity: 0.6 }).addTo(map);
    map.fitBounds(rutaLinea.getBounds(), { padding: [20, 20] });
    await refrescar();
    setInterval(render, 10000);
    setInterval(refrescar, 20000);
  })();
})();
