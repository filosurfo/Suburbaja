// Configuración de la app. Edita solo este archivo.
window.CONFIG = {
  // Nombre que aparece en el aviso de derechos al final de la página
  autor: "Jesus McKay",
  anio: 2026,

  // Velocidad promedio del camión en km/h con tráfico normal (incluye paradas)
  velocidadBaseKmh: 40,

  // Minutos que un reporte sigue siendo válido
  vigenciaMin: 45,

  // Los camiones salen aproximadamente cada hora de su origen. Dos camiones en la misma dirección
  // no pueden estar a menos de estos minutos de recorrido uno del otro: si la app los ve más cerca,
  // los considera el mismo camión.
  minSeparacionMin: 20,

  // Ubicación compartida en vivo por pasajeros
  vigenciaVivaMin: 3,        // minutos sin recibir señal para dejar de mostrar al camión
  intervaloGPSSeg: 15,       // cada cuántos segundos se envía la ubicación
  maxCompartirMin: 120,      // tiempo máximo que se puede compartir de corrido

  // Segundos mínimos entre reportes del mismo dispositivo (anti spam)
  esperaEntreReportesSeg: 30,

  // Backend compartido (opcional). Sin esto, los reportes solo se guardan en tu propio navegador.
  // Crea un proyecto gratis en supabase.com, corre supabase.sql y pega aquí la URL y la clave anon.
  supabase: {
    url: "https://buvmhfevtrdqrqtdfasz.supabase.co",
    anonKey: "sb_publishable_CECXF5TiktEVpzLRHda3mw_aLOi1Vv2"
  },

  // Puntos de la ruta, en orden Tijuana -> Tecate -> El Hongo.
  // Las coordenadas son aproximadas: verifícalas en Google Maps y ajústalas.
  // "alias" sirve para detectar el lugar en mensajes pegados de WhatsApp.
  lugares: [
    { nombre: "Centro de Tijuana",       lat: 32.5340, lng: -117.0370, alias: ["centro", "calle primera", "central"] },
    { nombre: "Zona Río",                lat: 32.5282, lng: -117.0190, alias: ["zona rio", "rio", "cruz roja"] },
    { nombre: "Aeropuerto / Otay",       lat: 32.5440, lng: -116.9700, alias: ["aeropuerto", "otay", "garita"] },
    { nombre: "Presa Rodríguez",         lat: 32.4560, lng: -116.9100, alias: ["presa", "la presa"] },
    { nombre: "Entrada a Tecate",        lat: 32.5600, lng: -116.6700, alias: ["entrada", "las cabañas", "cabanas"] },
    { nombre: "Centro de Tecate",        lat: 32.5726, lng: -116.6269, alias: ["centro tecate", "garita tecate", "tecate centro"] },
    { nombre: "El Hongo",                lat: 32.5600, lng: -116.4800, alias: ["hongo", "el hongo"] }
  ]
};
