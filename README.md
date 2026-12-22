# Cielo de noche

Un mapa del cielo en directo para que dos personas, estén donde estén, miren la misma estrella a la vez.

- El mapa muestra siempre el cielo de este momento, desde la ciudad que elijas o desde tu ubicación.
- Hay una sola sesión: quien abre la web entra en ella. No hacen falta cuentas ni instalar nada.
- Lo que marca una aparece al instante en el mapa de la otra. Cuando coinciden, suena la historia de esa estrella.

## Publicarlo con GitHub Pages

En **Settings > Pages**, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`. La web estará en `https://TU-USUARIO.github.io/cielo-de-noche/`.

Para probarlo en local: `python3 -m http.server` y abre `http://localhost:8000`.

## Conexión y privacidad

La sesión es única y abierta: el nombre, la ciudad y lo que marca cada persona los ve cualquiera que tenga la web abierta a la vez. No hay nada guardado en un servidor.

Los datos viajan por servidores MQTT públicos y gratuitos (EMQX, HiveMQ y Mosquitto), que ven la dirección IP de quien se conecta. El cifrado usa un código que está en `sala.js`, así que no los hace privados. La ubicación se redondea a unos 10 km.

Son servidores de prueba, sin garantía de servicio. La lista está al principio de `sala.js`, por si quieres usar uno propio.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `app.js` | Mapa, fichas y cálculo de posiciones |
| `sala.js` | Conexión en directo entre personas |
| `apuntar.js`, `declinacion.js` | Modo de apuntar con el móvil y desvío magnético de cada lugar |
| `juntos.js` | Marcas compartidas, voz y elección de lugar |
| `textos.js` | Textos de las fichas y la guía |
| `historias.js`, `voz/` | Historias que se cuentan al coincidir y sus grabaciones |
| `datos/`, `zonas.js` | Estrellas, dibujos, ciudades y zonas horarias |

Las fuentes y licencias de los datos están en [AVISOS.md](AVISOS.md).
