# Fast Menú

App para preparar el menú del día, menús personalizados, la carta de postres y los platos fuera de carta de El Portillo. Es una app web instalable: el mismo proyecto funciona en Android y en iPhone, sin tiendas de aplicaciones, y también sin conexión una vez abierta.

## Dirección de la app

https://victorgutierrezsego.github.io/FastMenu/

Para publicar un cambio, sube el número de versión (`fastmenu-v17` en `sw.js` y todos los `?v=17` de `index.html`, `sw.js` y `js/`) y después sube los archivos modificados a este repositorio. GitHub Pages actualiza la app en uno o dos minutos, y los móviles se ponen al día solos: la versión nueva se ve la siguiente vez que se abre la app, o la segunda.

Son públicos el código, el logo y los diseños. Los platos y las cuentas no están aquí, sino en la nube (Cloudflare): para verlos hay que entrar con un usuario creado por el administrador.

## Instalarla en el móvil

- **Android:** abre la dirección en Chrome, menú ⋮ → **Añadir a pantalla de inicio** → **Instalar**.
- **iPhone:** abre la dirección en Safari, botón Compartir → **Añadir a pantalla de inicio**.

Después ábrela y entra con tu usuario y contraseña. Solo hace falta una vez en cada móvil.

## Uso

- **Editar**, el botón verde con un lápiz, lleva directamente a la edición: las pestañas cambian de apartado y, encima de los platos, está el precio (o el título, precio y texto del menú personalizado).
- **☰** abre las demás opciones: diseño, colores, impresión mixta y descargar.
- Los platos marcados salen en el menú. Los desmarcados se conservan para otro día.
- La papelera, que solo ve el administrador, elimina el plato de la lista. Se puede recuperar durante 30 días en **Personal** → **Papelera**.
- Los postres y las tartas son los mismos en el menú del día y en la carta.
- Escribe las tartas con el nombre completo («Tarta de queso»). En el menú, bajo «Tartas», sale solo «Queso».
- **Menú personalizado** es otro menú, con su título, precio, primeros, segundos y un texto para indicar qué incluye. Tiene sus propios platos, aparte de los del día, y los mismos diseños. El precio y el texto pueden quedar vacíos. Solo se descarga: en PDF, un folio A4 vertical entero, o en foto JPG del mismo tamaño.
- **Fuera de carta** es una hoja aparte: cada plato lleva su propio precio, que puede quedar vacío. El apartado «Por raciones o medias raciones» lleva dos precios, entera y media. En esta hoja no sale el símbolo del euro.
- **Diseño** (encima de la hoja, o en ☰) elige entre ocho diseños para cada documento. Filete, Olivo, Gaceta y Azulejo fino van sobre papel blanco y gastan poca tinta. Todos menos el Original están en `js/designs.js`.
- **Colores** (encima de la hoja, o en ☰) elige una paleta para cada documento, con cualquier diseño. «Verde» es la original. Las paletas están en `PALETTES`, en `js/document.js`.
- En los demás documentos, el PDF es un folio A4 apaisado con dos copias A5 y una guía para cortar por la mitad. Imprime en horizontal y al 100 %.
- **Impresión mixta** (en Imprimir o en ☰) une en un folio dos documentos distintos, por ejemplo el menú del día y «Fuera de carta».
- En iPhone, **Imprimir** abre el menú de compartir; ahí se elige «Imprimir» (hace falta una impresora AirPrint).
- **Buscar**, en cada apartado de edición con ocho platos o más, filtra la lista por nombre, sin distinguir tildes ni mayúsculas.
- **Ordenar**, en cada apartado de edición, permite arrastrar los platos para cambiar su orden.
- **Instagram** prepara una imagen JPG vertical (1080 × 1920), con la fecha en el menú del día y en «Fuera de carta», y abre el menú de compartir para publicarla en una historia.
- La letra se reduce sola si hay muchos platos, para que todo quepa.
- La carta de postres se reparte en dos columnas.

## Cuentas y nube

- Los platos, los precios, los diseños y los colores son los mismos en todos los móviles.
- El **administrador** crea las cuentas en **Personal**, y desde ahí las bloquea, las borra o les pone otra contraseña. También ve el **historial** de 90 días y la **papelera**.
- El **personal** puede añadir, editar, marcar y ordenar platos, y cambiar el precio, el diseño y los colores. Borrar platos y gestionar cuentas, no. Estos permisos los comprueba la nube, no la app.
- Sin conexión se puede ver, editar e imprimir. Los cambios se envían al recuperarla; si dos personas cambian lo mismo, vale lo último que se cambió.
- `js/cloud.js` habla con la nube y `js/account.js` tiene las pantallas de las cuentas. La contraseña no sale del móvil: se envía una clave calculada a partir de ella.

## Probarla en el ordenador

Desde esta carpeta, ejecuta `python -m http.server 8137` y abre `http://localhost:8137`. Abrir `index.html` con doble clic no funciona.

## Tipografías

DM Sans, Crimson Text, Cardo y Oooh Baby, de Google Fonts, con licencia SIL Open Font License 1.1.
