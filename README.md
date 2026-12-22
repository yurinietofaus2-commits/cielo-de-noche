# Cielo de noche

Un mapa del cielo en directo para que dos personas, estén donde estén, miren la misma estrella a la vez.

- El mapa muestra siempre el cielo de este momento, desde la ciudad que elijas o desde tu ubicación.
- Una persona envía su enlace a otra. No hacen falta cuentas ni instalar nada.
- Lo que marca una aparece al instante en el mapa de la otra. Cuando coinciden, suena la historia de esa estrella.

## Publicarlo con GitHub Pages

En **Settings > Pages**, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`. La web estará en `https://TU-USUARIO.github.io/cielo-de-noche/`.

Para probarlo en local: `python3 -m http.server` y abre `http://localhost:8000`.

## Conexión y privacidad

El nombre, la ciudad y lo marcado viajan por servidores MQTT públicos y gratuitos (EMQX, HiveMQ y Mosquitto). Van cifrados con una clave que sale del enlace de invitación, así que esos servidores no pueden leerlos, aunque sí ven la dirección IP de quien se conecta. Quien tenga el enlace puede entrar en la sala. La ubicación se redondea a unos 10 km.

Son servidores de prueba, sin garantía de servicio. La lista está al principio de `sala.js`, por si quieres usar uno propio.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `app.js` | Mapa, fichas y cálculo de posiciones |
| `sala.js` | Conexión cifrada entre personas |
| `juntos.js` | Marcas compartidas, voz y elección de lugar |
| `textos.js` | Todos los textos e historias |
| `datos/`, `zonas.js` | Estrellas, dibujos, ciudades y zonas horarias |

Las fuentes y licencias de los datos están en [AVISOS.md](AVISOS.md).
