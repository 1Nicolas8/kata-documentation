import { randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

const ESPERA_EJECUCION_MS = 45_000;
const PASOS_PUNTERO = 8;
const DEMORA_PASO_MS = 14;
const DEMORA_TRAS_CLIC_MS = 200;
const DEMORA_TRAS_PAGINA_MS = 450;
const DEMORA_TECLA_MS = 35;
const DEMORA_CODIGO_MS = 18;

let posicionPuntero = { x: 72, y: 64 };

/** Chrome no muestra el mouse de la automatización: el puntero se dibuja en la página. */
async function pintarPuntero(page: Page, x: number, y: number, clic: boolean): Promise<void> {
  await page
    .evaluate(
      ({ x: px, y: py, clic: pulsar }) => {
        const flecha =
          '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M1.6 1 L1.6 14 L5 11.2 L7.4 16 L9.5 15.1 L7.1 10.3 L11.8 10 Z" fill="#0b1a4d" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>';
        if (!document.getElementById('kata-puntero-estilo')) {
          const estilo = document.createElement('style');
          estilo.id = 'kata-puntero-estilo';
          estilo.textContent = [
            '#kata-puntero{position:fixed;z-index:2147483647;width:18px;height:18px;margin:0;pointer-events:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.65))}',
            '.kata-clic{position:fixed;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #f5a524;background:rgba(245,165,36,.45);pointer-events:none;z-index:2147483647;animation:kata-clic 420ms ease-out forwards}',
            '@keyframes kata-clic{from{transform:scale(.3);opacity:1}to{transform:scale(1.35);opacity:0}}',
          ].join('');
          (document.head ?? document.documentElement).appendChild(estilo);
        }
        let puntero = document.getElementById('kata-puntero');
        if (!puntero) {
          puntero = document.createElement('div');
          puntero.id = 'kata-puntero';
          puntero.innerHTML = flecha;
          document.documentElement.appendChild(puntero);
        }
        puntero.style.left = `${px}px`;
        puntero.style.top = `${py}px`;
        if (!pulsar) return;
        const anillo = document.createElement('div');
        anillo.className = 'kata-clic';
        anillo.style.left = `${px}px`;
        anillo.style.top = `${py}px`;
        document.documentElement.appendChild(anillo);
        anillo.addEventListener('animationend', () => anillo.remove());
      },
      { x, y, clic },
    )
    .catch(() => undefined);
}

function pausaActiva(): boolean {
  return process.env.KATA_PAUSA !== '0';
}

/** La demo se queda en cada clic para que se vea dónde cae. La evidencia conserva el ritmo corto. */
function demoras(): { paso: number; trasClic: number; trasPagina: number; tecla: number } {
  if (process.env.KATA_DEMO === '1' && process.env.KATA_DEMO_RITMO !== 'rapido') {
    return { paso: 36, trasClic: 800, trasPagina: 1_000, tecla: 40 };
  }
  return {
    paso: DEMORA_PASO_MS,
    trasClic: DEMORA_TRAS_CLIC_MS,
    trasPagina: DEMORA_TRAS_PAGINA_MS,
    tecla: DEMORA_TECLA_MS,
  };
}

async function acercarPuntero(page: Page, x: number, y: number): Promise<void> {
  const origenX = posicionPuntero.x;
  const origenY = posicionPuntero.y;
  for (let paso = 1; paso <= PASOS_PUNTERO; paso += 1) {
    const nx = origenX + ((x - origenX) * paso) / PASOS_PUNTERO;
    const ny = origenY + ((y - origenY) * paso) / PASOS_PUNTERO;
    await page.mouse.move(nx, ny);
    await pintarPuntero(page, nx, ny, false);
    await page.waitForTimeout(demoras().paso);
  }
  posicionPuntero = { x, y };
}

interface Caja {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface LocatorVisible {
  fill: (valor: string, opciones?: { timeout?: number }) => Promise<void>;
  click: (opciones?: { position?: { x: number; y: number }; timeout?: number }) => Promise<void>;
  check: (opciones?: { position?: { x: number; y: number }; timeout?: number }) => Promise<void>;
  press: (tecla: string, opciones?: { timeout?: number }) => Promise<void>;
  pressSequentially: (texto: string, opciones?: { delay?: number; timeout?: number }) => Promise<void>;
  scrollIntoViewIfNeeded: () => Promise<void>;
  boundingBox: () => Promise<Caja | null>;
  page: () => Page;
}

type PrototipoLocator = LocatorVisible & { __kataListo?: boolean };

/**
 * Maximiza sin tapar el Dock. En esta pantalla el menú mide 34 pt y el Dock 67.
 * El pie con el caso se agrega después, sobre el Dock, y dura hasta el caso siguiente.
 */
async function ampliarVentana(page: Page): Promise<void> {
  const sesion = await page.context().newCDPSession(page);
  const { windowId } = await sesion.send('Browser.getWindowForTarget');
  await sesion.send('Browser.setWindowBounds', {
    windowId,
    bounds: { left: 0, top: 34, width: 1710, height: 1006, windowState: 'normal' },
  });
}

/** Hace que cada clic y cada campo se vean como los de una persona. */
export async function prepararRecorrido(page: Page): Promise<void> {
  await ampliarVentana(page);
  const ir = page.goto.bind(page);
  page.goto = (async (url: string, opciones?: Parameters<Page['goto']>[1]) => {
    const resultado = await ir(url, opciones);
    if (pausaActiva()) await page.waitForTimeout(demoras().trasPagina);
    return resultado;
  }) as typeof page.goto;
  const prototipo = Object.getPrototypeOf(page.locator('body')) as PrototipoLocator;
  if (prototipo.__kataListo) return;
  prototipo.__kataListo = true;
  const fillOriginal = prototipo.fill;
  const clickOriginal = prototipo.click;
  const checkOriginal = prototipo.check;

  async function mostrarPuntero(locator: LocatorVisible, opciones: { position?: { x: number; y: number } }): Promise<void> {
    if (!pausaActiva()) return;
    await locator.scrollIntoViewIfNeeded();
    const caja = await locator.boundingBox();
    if (!caja || caja.width <= 0 || caja.height <= 0) return;
    const x = caja.x + (opciones.position?.x ?? caja.width / 2);
    const y = caja.y + (opciones.position?.y ?? caja.height / 2);
    await acercarPuntero(locator.page(), x, y);
    await pintarPuntero(locator.page(), x, y, true);
  }

  prototipo.click = async function (this: LocatorVisible, opciones = {}) {
    const pagina = this.page();
    const urlAntes = pagina.url();
    await mostrarPuntero(this, opciones);
    await clickOriginal.call(this, opciones);
    if (!pausaActiva()) return;
    await pagina.waitForTimeout(demoras().trasClic);
    if (pagina.url() !== urlAntes) await pagina.waitForTimeout(demoras().trasPagina);
  };

  prototipo.check = async function (this: LocatorVisible, opciones = {}) {
    const pagina = this.page();
    await mostrarPuntero(this, opciones);
    await checkOriginal.call(this, opciones);
    if (!pausaActiva()) return;
    await pagina.waitForTimeout(demoras().trasClic);
  };

  prototipo.fill = async function (this: LocatorVisible, valor: string, opciones = {}) {
    if (!pausaActiva()) return fillOriginal.call(this, valor, opciones);
    await this.click({ timeout: opciones.timeout });
    await this.press('ControlOrMeta+A', { timeout: opciones.timeout });
    await this.press('Backspace', { timeout: opciones.timeout });
    if (valor !== '') {
      await this.pressSequentially(valor, { delay: demoras().tecla, timeout: opciones.timeout });
    }
  };
}

/** Durante el recorrido de opciones el puntero sigue viéndose, pero no se queda en cada clic. */
export async function ritmoRapido<T>(accion: () => Promise<T>): Promise<T> {
  const previo = process.env.KATA_DEMO_RITMO;
  process.env.KATA_DEMO_RITMO = 'rapido';
  try {
    return await accion();
  } finally {
    if (previo === undefined) delete process.env.KATA_DEMO_RITMO;
    else process.env.KATA_DEMO_RITMO = previo;
  }
}

export function credencialesAdmin(): { correo: string; clave: string } {
  const correo = process.env.KATA_ADMIN_CORREO?.trim() ?? '';
  const clave = process.env.KATA_ADMIN_CLAVE ?? '';
  if (correo === '' || clave === '') {
    throw new Error(
      'Definí KATA_ADMIN_CORREO y KATA_ADMIN_CLAVE en el entorno antes de correr el recorrido. No las escribas en este archivo.',
    );
  }
  return { correo, clave };
}

/** Contraseña de la cuenta de candidato que se crea en esta corrida. No se imprime ni se guarda. */
export function claveAleatoria(): string {
  return `R1${randomBytes(9).toString('base64url')}`;
}

const ESPERA_PAUSA_MS = 1_600;

export async function pausa(page: Page, caso: string, queMirar: string): Promise<void> {
  console.log(`\n${caso}\n${queMirar}\n`);
  if (process.env.KATA_PAUSA === '0') return;
  await page.waitForTimeout(ESPERA_PAUSA_MS);
}

/**
 * El interruptor solo cambia el dato con un «change» de verdad.
 * Se pulsa la etiqueta para que el puntero se vea y el modelo reciba ese evento una sola vez.
 */
export async function marcarOculto(page: Page, indice: number): Promise<void> {
  const interruptor = page.getByRole('switch', { name: 'Oculto' }).nth(indice);
  await interruptor.scrollIntoViewIfNeeded();
  const id = await interruptor.getAttribute('id');
  if (id === null || id === '') throw new Error('El interruptor de caso oculto no tiene id.');
  await page.locator(`label[for="${id}"]`).click();
}

/**
 * Recorre el borde de arriba de lado a lado y se queda ahí.
 * La barra de dirección queda justo encima: el movimiento señala el salto.
 */
export async function senalarArriba(page: Page): Promise<void> {
  if (!pausaActiva()) return;
  const ancho = await page.evaluate(() => window.innerWidth).catch(() => 1600);
  const y = 14;
  const izquierda = 72;
  const derecha = Math.max(izquierda + 240, ancho - 72);
  for (const x of [derecha, izquierda, derecha, izquierda]) {
    await barrerPuntero(page, x, y);
  }
  await page.waitForTimeout(2_800);
}

async function barrerPuntero(page: Page, x: number, y: number): Promise<void> {
  const origenX = posicionPuntero.x;
  const origenY = posicionPuntero.y;
  const pasos = 24;
  for (let paso = 1; paso <= pasos; paso += 1) {
    const nx = origenX + ((x - origenX) * paso) / pasos;
    const ny = origenY + ((y - origenY) * paso) / pasos;
    await page.mouse.move(nx, ny);
    await pintarPuntero(page, nx, ny, false);
    await page.waitForTimeout(24);
  }
  posicionPuntero = { x, y };
}

export async function ingresar(page: Page, correo: string, clave: string): Promise<void> {
  await page.goto('/inicio-sesion');
  await page.locator('#correo').fill(correo);
  await page.locator('#clave').fill(clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

export async function cerrarSesion(page: Page): Promise<void> {
  // En administración hay dos menús: el de la barra móvil está oculto en pantalla ancha.
  await page.locator('button[aria-haspopup="menu"]:visible').click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/inicio-sesion/);
}

export async function esperarEditor(page: Page): Promise<void> {
  await expect(page.getByText('Cargando editor…')).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('.monaco-editor textarea')).toBeAttached();
}

export async function escribirCodigo(page: Page, codigo: string): Promise<void> {
  await esperarEditor(page);
  await page.locator('.monaco-editor').first().scrollIntoViewIfNeeded();
  await vaciarEditor(page);
  if (codigo === '') {
    await expect(page.locator('.monaco-editor .view-lines')).not.toContainText('solution');
    return;
  }
  await escribirRespetandoIndent(page, codigo);
}

/**
 * Escribe el código tal cual, de a un carácter.
 * Pulsar Enter en Monaco agrega sangrado de más y la segunda línea deja de ser Python válido.
 */
async function escribirRespetandoIndent(page: Page, codigo: string): Promise<void> {
  for (let i = 1; i <= codigo.length; i += 1) {
    const escrito = await fijarCodigo(page, codigo.slice(0, i));
    if (!escrito) throw new Error('No se pudo escribir en el editor.');
    if (pausaActiva()) await page.waitForTimeout(DEMORA_CODIGO_MS);
  }
}

async function fijarCodigo(page: Page, codigo: string): Promise<boolean> {
  return page.evaluate((texto) => {
    const ng = (window as unknown as {
      ng?: {
        getComponent: (el: Element) => {
          instancia?: () => { fijarCodigo: (c: string) => void } | null;
        };
      };
    }).ng;
    const host = document.querySelector('app-code-editor');
    const instancia = host !== null && ng !== undefined ? ng.getComponent(host).instancia?.() : null;
    if (instancia == null) return false;
    instancia.fijarCodigo(texto);
    return true;
  }, codigo);
}

/**
 * El clic a 48 px del borde no cae en el número ni en el código, y el atajo de seleccionar todo no marca el texto.
 * Un clic en el número de la primera línea y otro, con Mayús, al final del margen, sí selecciona todo.
 */
async function vaciarEditor(page: Page): Promise<void> {
  const editor = page.locator('.monaco-editor').first();
  const cajaEditor = await editor.boundingBox();
  const cajaLineas = await page.locator('.monaco-editor .view-lines').boundingBox();
  if (cajaEditor === null || cajaLineas === null) throw new Error('No está el texto del editor.');
  const arriba = { x: cajaEditor.x + 36, y: cajaLineas.y + 16 };
  const abajo = { x: cajaEditor.x + 36, y: cajaLineas.y + cajaLineas.height - 14 };
  if (pausaActiva()) await acercarPuntero(page, arriba.x, arriba.y);
  await pintarPuntero(page, arriba.x, arriba.y, true);
  await page.mouse.click(arriba.x, arriba.y);
  await page.keyboard.down('Shift');
  if (pausaActiva()) await acercarPuntero(page, abajo.x, abajo.y);
  await pintarPuntero(page, abajo.x, abajo.y, true);
  await page.mouse.click(abajo.x, abajo.y);
  await page.keyboard.up('Shift');
  await page.keyboard.press('Backspace');
  if (pausaActiva()) await page.waitForTimeout(DEMORA_TRAS_CLIC_MS);
}

export async function elegirLenguaje(page: Page, nombre: string): Promise<void> {
  await page.locator('#lenguaje').selectOption({ label: nombre });
  await esperarEditor(page);
}

async function textoVisible(bloque: ReturnType<Page['locator']>): Promise<string> {
  if ((await bloque.count()) === 0) return '';
  return bloque.evaluate((nodo) => nodo.textContent ?? '');
}

async function actuarHasta(
  page: Page,
  accion: 'Ejecutar' | 'Enviar',
  ruta: string,
  texto: string,
): Promise<void> {
  const bloque = page.locator(accion === 'Ejecutar' ? 'app-execution-result' : 'app-envio-result');
  const previo = await textoVisible(bloque);
  const respuesta = page.waitForResponse(
    (peticion) => peticion.url().includes(ruta) && peticion.request().method() === 'POST',
    { timeout: ESPERA_EJECUCION_MS },
  );
  await page.getByRole('button', { name: accion, exact: true }).click();
  try {
    await respuesta;
    await expect
      .poll(() => textoVisible(bloque), { timeout: ESPERA_EJECUCION_MS })
      .not.toBe(previo);
    await expect(bloque).toContainText(texto, { timeout: 5_000 });
  } catch (error) {
    await pausa(
      page,
      'Resultado distinto',
      `Se esperaba «${texto}». Captura lo que se ve; al continuar, el recorrido se detiene.`,
    );
    throw error;
  }
  await bloque.scrollIntoViewIfNeeded();
}

export async function ejecutarHasta(page: Page, texto: string): Promise<void> {
  await actuarHasta(page, 'Ejecutar', '/ejecutar', texto);
}

export async function enviarHasta(page: Page, texto: string): Promise<void> {
  await actuarHasta(page, 'Enviar', '/enviar', texto);
}

export async function crearAssessmentIncompleto(page: Page, nombre: string): Promise<string> {
  return page.evaluate(async (nombreAssessment) => {
    const crudo = sessionStorage.getItem('kata.sesion');
    if (crudo === null) throw new Error('No hay sesión de administrador.');
    const sesion = JSON.parse(crudo) as { token?: string };
    if (typeof sesion.token !== 'string' || sesion.token === '')
      throw new Error('La sesión no tiene token.');
    const respuesta = await fetch('/api/administracion/assessments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sesion.token}`,
      },
      body: JSON.stringify({
        nombre: nombreAssessment,
        descripcion: 'Sin preguntas, para mostrar que no se puede asignar.',
        tiempoLimiteMin: 30,
        cantidadPreguntas: 1,
      }),
    });
    if (!respuesta.ok)
      throw new Error(`No se pudo crear el assessment incompleto (${respuesta.status}).`);
    const cuerpo = (await respuesta.json()) as { id?: string };
    if (typeof cuerpo.id !== 'string')
      throw new Error('La respuesta no trajo el id del assessment.');
    return cuerpo.id;
  }, nombre);
}

interface PeticionAutorizada {
  ruta: string;
  method?: string;
  body?: unknown;
}

/** Llama a la API con el token de la sesión abierta. No imprime el token. */
async function pedirJson<T>(page: Page, peticion: PeticionAutorizada): Promise<T> {
  return page.evaluate(async (pedido) => {
    const crudo = sessionStorage.getItem('kata.sesion');
    if (crudo === null) throw new Error('No hay sesión de administrador.');
    const sesion = JSON.parse(crudo) as { token?: string };
    if (typeof sesion.token !== 'string' || sesion.token === '')
      throw new Error('La sesión no tiene token.');
    const respuesta = await fetch(pedido.ruta, {
      method: pedido.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${sesion.token}`,
        ...(pedido.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: pedido.body === undefined ? undefined : JSON.stringify(pedido.body),
    });
    if (!respuesta.ok) throw new Error(`La petición a ${pedido.ruta} respondió ${respuesta.status}.`);
    return (await respuesta.json()) as T;
  }, peticion);
}

export interface PreguntaNueva {
  titulo: string;
  descripcion: string;
  puntaje: number;
  lenguajes: { id: number }[];
  casos: { entrada: string; salidaEsperada: string; esOculto: boolean }[];
}

/** Crea un assessment completo para preparar una pantalla de R2. La evidencia se toma en la interfaz. */
export async function crearAssessmentCompleto(
  page: Page,
  solicitud: {
    nombre: string;
    descripcion: string;
    tiempoLimiteMin: number;
    preguntas: PreguntaNueva[];
  },
): Promise<string> {
  const cuerpo = await pedirJson<{ id?: string }>(page, {
    ruta: '/api/administracion/assessments',
    method: 'POST',
    body: solicitud,
  });
  if (typeof cuerpo.id !== 'string') throw new Error('La respuesta no trajo el id del assessment.');
  return cuerpo.id;
}

export async function idCandidatoPorCorreo(page: Page, correo: string): Promise<string> {
  const cuerpo = await pedirJson<{ candidatos?: { id: string; correo: string }[] }>(page, {
    ruta: `/api/administracion/candidatos?busqueda=${encodeURIComponent(correo)}`,
  });
  const encontrado = cuerpo.candidatos?.find((candidato) => candidato.correo === correo);
  if (encontrado === undefined) throw new Error('No se encontró el candidato de esta corrida.');
  return encontrado.id;
}

export async function idAssessmentPorNombre(page: Page, nombre: string): Promise<string> {
  const cuerpo = await pedirJson<{ assessments?: { id: string; nombre: string }[] }>(page, {
    ruta: '/api/administracion/assessments',
  });
  const encontrado = cuerpo.assessments?.find((assessment) => assessment.nombre === nombre);
  if (encontrado === undefined) throw new Error('No se encontró el assessment de esta corrida.');
  return encontrado.id;
}
