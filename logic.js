// Lógica pura (sin DOM) para estimar la posición de las unidades.
(function (root) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;

  function haversine(a, b) {
    const dLat = rad(b[0] - a[0]);
    const dLng = rad(b[1] - a[1]);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  // pts: [[lat,lng],...] en orden Tijuana -> El Hongo
  function buildRoute(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine(pts[i - 1], pts[i]));
    return { pts, cum, total: cum[cum.length - 1] };
  }

  // Punto de la ruta más cercano a lat,lng: {d: km desde el inicio, dist: km de separación}
  function nearest(route, lat, lng) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < route.pts.length; i++) {
      const d = haversine(route.pts[i], [lat, lng]);
      if (d < bestD) { bestD = d; best = i; }
    }
    return { d: route.cum[best], dist: bestD };
  }

  // Distancia (km) desde el inicio de la ruta hasta el punto más cercano a lat,lng
  function projectOnRoute(route, lat, lng) {
    return nearest(route, lat, lng).d;
  }

  function pointAt(route, d) {
    d = Math.max(0, Math.min(route.total, d));
    let lo = 0, hi = route.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (route.cum[mid] <= d) lo = mid; else hi = mid;
    }
    const seg = route.cum[hi] - route.cum[lo] || 1;
    const t = (d - route.cum[lo]) / seg;
    const a = route.pts[lo], b = route.pts[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  // Factor de tráfico esperado según hora local. 1 = normal. Menor = más lento.
  // Es una aproximación por horario; se puede reemplazar por datos reales de tráfico.
  function trafficFactor(date) {
    const h = date.getHours() + date.getMinutes() / 60;
    const dow = date.getDay();
    const weekend = dow === 0 || dow === 6;
    if (h < 5 || h >= 22) return 1.1;
    if (weekend) return 0.9;
    if ((h >= 6 && h < 9.5) || (h >= 16.5 && h < 20)) return 0.65;
    return 0.85;
  }

  function speedKmh(cfg, date) {
    return cfg.velocidadBaseKmh * trafficFactor(date);
  }

  // Distancia mínima (km) que debe haber entre dos camiones de la misma dirección
  function separacionKm(cfg, date) {
    return Math.max(2.5, speedKmh(cfg, date) * ((cfg.minSeparacionMin || 0) / 60));
  }

  // Avanza d0 (km) desde t0 hasta t1 (ms) en dirección dir (+1 / -1), integrando por minuto
  function advance(route, cfg, d0, dir, t0, t1) {
    let d = d0;
    let t = t0;
    while (t < t1) {
      const step = Math.min(60000, t1 - t);
      const v = speedKmh(cfg, new Date(t)); // km/h
      d += dir * v * (step / 3600000);
      t += step;
      if (d <= 0) return 0;
      if (d >= route.total) return route.total;
    }
    return d;
  }

  // reportes: [{ts, lugar, dir}]  lugarD: km de cada lugar sobre la ruta
  function buildUnits(reportes, lugarD, route, cfg, now) {
    const vig = cfg.vigenciaMin * 60000;
    const dOf = (r) => (r.d !== undefined ? r.d : lugarD[r.lugar]);
    const sorted = reportes.filter((r) => now - r.ts <= vig && dOf(r) !== undefined)
      .sort((a, b) => a.ts - b.ts);
    const units = [];
    const tol = separacionKm(cfg, new Date(now));
    for (const r of sorted) {
      const d = dOf(r);
      let match = null, mejor = Infinity;
      for (const u of units) {
        if (u.dir !== r.dir || r.ts - u.t0 > vig) continue;
        const est = advance(route, cfg, u.d0, u.dir, u.t0, r.ts);
        const dif = Math.abs(est - d);
        if (dif <= tol && dif < mejor) { match = u; mejor = dif; }
      }
      if (match) {
        match.d0 = d; match.t0 = r.ts; match.lugar = r.lugar; match.etiqueta = r.etiqueta; match.reportes++;
      } else {
        units.push({ dir: r.dir, d0: d, t0: r.ts, lugar: r.lugar, etiqueta: r.etiqueta, reportes: 1 });
      }
    }
    // Regla de horario: dos camiones de la misma dirección no pueden estar demasiado cerca.
    // Si pasa, se conserva el que tiene el reporte más reciente.
    const calc = units.map((u) => ({ u, d: advance(route, cfg, u.d0, u.dir, u.t0, now) }));
    const conservados = [];
    calc.sort((a, b) => b.u.t0 - a.u.t0);
    for (const c of calc) {
      if (!conservados.some((k) => k.u.dir === c.u.dir && Math.abs(k.d - c.d) < tol)) conservados.push(c);
    }
    units.length = 0;
    conservados.forEach((c) => units.push(c.u));
    return units.map((u, i) => {
      const dEst = advance(route, cfg, u.d0, u.dir, u.t0, now);
      const minutos = Math.max(0, (now - u.t0) / 60000);
      const llego = u.dir === 1 ? dEst >= route.total : dEst <= 0;
      return {
        id: i + 1,
        dir: u.dir,
        lugar: u.lugar,
        etiqueta: u.etiqueta,
        reportes: u.reportes,
        minutos,
        d: dEst,
        pos: pointAt(route, dEst),
        radioKm: Math.min(4, 0.4 + minutos * 0.08),
        llego
      };
    }).filter((u) => !u.llego || u.minutos < 5);
  }

  function norm(s) {
    return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  // Intenta detectar lugar y dirección en un texto de WhatsApp
  function parseMensaje(texto, lugares) {
    let t = norm(texto);
    let dir = null;
    const re = /(rumbo|hacia|para|direccion a|va a|vamos a|con destino a)\s+(a\s+)?(la\s+|el\s+)?(tecate|hongo|tijuana)/;
    const m = t.match(re);
    if (m) {
      dir = m[4] === "tijuana" ? -1 : 1;
      t = t.replace(m[0], " ");
    }
    let lugar = null, bestPos = -1;
    lugares.forEach((l, i) => {
      const nombres = [norm(l.nombre), ...(l.alias || []).map(norm)];
      for (const n of nombres) {
        const p = t.lastIndexOf(n);
        if (p > bestPos || (p === bestPos && p >= 0 && n.length > 0)) {
          if (p >= 0) { bestPos = p; lugar = i; }
        }
      }
    });
    return { lugar, dir };
  }

  const api = { haversine, buildRoute, nearest, projectOnRoute, separacionKm, pointAt, trafficFactor, speedKmh, advance, buildUnits, parseMensaje };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== "undefined" ? window : globalThis);
