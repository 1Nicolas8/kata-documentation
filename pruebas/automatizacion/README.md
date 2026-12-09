# Recorrido de pantalla

Dos comandos, desde esta carpeta. Los dos abren el navegador. Ninguno guarda la clave: la leen del entorno.

La aplicación de Docker de la presentación tiene que estar en el puerto 4300. El recorrido largo de evidencia usa, si no se indica otra, `http://localhost:4200`.

```bash
npm install
npx playwright install chromium
```

Definí en la terminal `KATA_ADMIN_CORREO` y `KATA_ADMIN_CLAVE`. No las escribas en estos archivos.

## Demo de la presentación

Dura cerca de 2 minutos y medio. Entra como administrador, registra un candidato y crea una evaluación de suma. Al armar la pregunta recorre Java, JavaScript y Python, la plantilla de cada uno, el caso visible, el caso oculto y las acciones de la lista; en ese tramo el mouse va más rápido. Después se la asigna y, en el examen, solo ejecuta Python: primero falla, después aprueba y entonces envía. El candidato finaliza y ve sus resultados. El administrador vuelve a entrar, abre el listado general, filtra esa evaluación y mira el código enviado. Esa pantalla se queda un momento antes de cerrar el navegador. Como ya hay un envío, la evaluación no se borra: queda inactiva, igual que el candidato, para poder repetirla.

```bash
npm run demo
```

En la consola sale `HABLA (Ns):` cada vez que la pantalla se queda quieta. Ese es el momento para explicar lo que se ve. Entre esas pausas, cada clic se queda un momento para que se vea dónde cae.

## Recorrido de evidencia

Recorre las pantallas de Release 1 y Release 2. No incluye la demo ni la toma del tiempo agotado, salvo que se pidan aparte.

```bash
npm run evidencia
```

La toma de una evaluación de 2 minutos, para ver el cronómetro en cero, se lanza con `KATA_TOMA=tiempo` sobre `e2e/tiempo.spec.ts`. La sesión de login dura 60 minutos, así que ese caso no se espera en pantalla.
