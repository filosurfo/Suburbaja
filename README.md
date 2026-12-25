# Camión Tijuana, Tecate y El Hongo

Mapa comunitario para ubicar de forma aproximada el camión entre Tijuana, Tecate y El Hongo, alimentado por reportes de los propios usuarios.

## Cómo funciona

1. Una persona reporta dónde vio una unidad y hacia dónde va.
2. La app calcula la ruta por carretera (OSRM sobre OpenStreetMap) y estima dónde debería ir la unidad ahora, avanzando desde el último reporte con una velocidad ajustada por el tráfico esperado según la hora.
3. Si llegan nuevos reportes cerca de la posición estimada, se toman como la misma unidad y se corrige su posición.
4. Los reportes caducan a los 45 minutos. El círculo alrededor de cada unidad crece con el tiempo para mostrar la incertidumbre.

Las ubicaciones son estimaciones. El aviso legal está al final de la página.

## Publicar en GitHub Pages

1. Crea un repositorio y sube todos estos archivos a la raíz.
2. En el repositorio: Settings, Pages, Source: Deploy from a branch, rama `main`, carpeta `/ (root)`.
3. En unos minutos queda en `https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/`.

## Reportes compartidos entre usuarios (importante)

GitHub Pages solo sirve archivos estáticos. Sin backend, cada persona solo vería sus propios reportes (modo demo local). Para que todos vean los mismos:

1. Crea un proyecto gratis en supabase.com.
2. En SQL Editor ejecuta el contenido de `supabase.sql`.
3. En `config.js` pega la URL del proyecto y la clave `anon` (es pública por diseño; la protección está en las políticas del SQL).

## Ubicación manual y ubicación compartida en vivo

- **Otro lugar:** en el formulario de reporte se puede elegir "Otro lugar", escribir una referencia (se busca con OpenStreetMap) o tocar el mapa. El punto debe quedar a menos de 3 km de la ruta.
- **Voy a bordo del camión:** un pasajero puede compartir su GPS. La app muestra un aviso rojo mientras comparte, pide confirmar que va a bordo, usa solo posición aproximada y anónima (sin nombre ni cuenta), y se detiene al presionar Detener, al cerrar la app o tras 2 horas. Si el GPS queda a más de 1.5 km de la ruta, no se publica.
- Una página web no puede rastrear en segundo plano: si el celular se bloquea o cambia de app, se pausa el envío. La app intenta mantener la pantalla encendida mientras se comparte.
- Los datos se muestran pocos minutos y se borran automáticamente después de 1 día.
- Para activarlo hay que correr `supabase_v2.sql` una vez en el SQL Editor (después de `supabase.sql`).

## Regla de horario

Como los camiones salen aproximadamente cada hora, dos camiones en la misma dirección no pueden estar a menos de `minSeparacionMin` minutos de recorrido (20 por defecto, unos 11 km). Si los reportes o ubicaciones compartidas indican dos camiones más cerca que eso, la app los considera el mismo y conserva el dato más reciente. Los reportes en direcciones opuestas nunca se mezclan. Ajusta el valor en `config.js` si el servicio cambia de frecuencia.

## Ajustes en `config.js`

- `lugares`: puntos de la ruta en orden Tijuana, Tecate, El Hongo. Las coordenadas son aproximadas, verifícalas en Google Maps. Si el camión usa la carretera libre y no la cuota, agrega puntos intermedios para que la ruta calculada siga el camino real.
- `velocidadBaseKmh`: velocidad promedio con paradas.
- `vigenciaMin`: minutos de vida de un reporte.

## Sobre WhatsApp

La app no lee el grupo de WhatsApp. WhatsApp no ofrece una forma oficial de leer los mensajes de un grupo desde una página web. Para facilitar la transición, la app incluye un cuadro para pegar un mensaje del grupo, detecta lugar y dirección, y el usuario confirma antes de enviar. También tiene un botón para compartir el enlace en el grupo.

## Sobre el tráfico de Google Maps

La estimación usa un factor de tráfico por horario (`trafficFactor` en `logic.js`). Usar tráfico real de Google requiere la Routes API con clave y facturación activa; la clave quedaría visible en una página estática, así que habría que restringirla por dominio o usar un pequeño servidor intermedio.

## Moderación

Cualquiera puede enviar reportes. La app limita a un reporte cada 30 segundos por dispositivo, y las políticas del SQL impiden editar o borrar. Si hay abuso, se puede agregar una verificación (por ejemplo Cloudflare Turnstile) o un administrador del grupo que apruebe reportes.

## Derechos

Copyright 2026 Jesus McKay. Todos los derechos reservados. Consulta el archivo `LICENSE`. Leaflet y los datos de OpenStreetMap conservan sus propias licencias.
