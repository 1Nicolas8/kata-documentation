import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  claveAleatoria,
  cerrarSesion,
  credencialesAdmin,
  elegirLenguaje,
  ejecutarHasta,
  ingresar,
  marcarOculto,
  prepararRecorrido,
} from './soporte';

/**
 * Demo de la presentación, contra la app de Docker en http://127.0.0.1:4300.
 * Dura cerca de 2 minutos y medio. Unos 70 s son pausas para hablar.
 * Entre ellas cada clic se queda 0,8 s, y cada cambio de pantalla 1 s,
 * para que se vea dónde cae. No corre con `npm run evidencia`.
 * Se lanza con `npm run demo`, con KATA_ADMIN_CORREO y KATA_ADMIN_CLAVE en el entorno.
 * Al terminar borra la evaluación. La plataforma no deja borrar un candidato:
 * lo deja inactivo y el correo cambia en cada corrida, así se puede repetir.
 * No envía la respuesta: un envío impediría borrar la evaluación.
 */

const PENDIENTE = join(process.cwd(), '.demo-pendiente.json');
const URL_DEMO = 'http://127.0.0.1:4300';

const RESPUESTA = '    return str(sum(int(parte) for parte in entrada.split()))';

interface Pendiente {
  idCandidato?: string;
  idAssessment?: string;
}

test('demo de la presentación', async ({ page }) => {
  test.skip(process.env.KATA_DEMO !== '1', 'Solo la demo. Usa npm run demo.');
  test.setTimeout(0);
  if ((process.env.KATA_URL ?? '') !== URL_DEMO) {
    throw new Error('La demo abre la app de Docker en el puerto 4300. Corre npm run demo.');
  }

  await prepararRecorrido(page);
  const admin = credencialesAdmin();
  const marca = Date.now();
  const correo = `candidato.demo.${marca}@ejemplo.com`;
  const clave = claveAleatoria();
  const nombre = `Suma demo ${marca}`;
  const pendiente: Pendiente = {};
  let tokenAdmin = '';

  try {
    await ingresar(page, admin.correo, admin.clave);
    await expect(page).toHaveURL(/\/administracion$/);
    tokenAdmin = await tokenDe(page);
    await limpiarPendiente(page, tokenAdmin);
    await hablar(page, 8, 'El administrador ya entró. Desde aquí se administran las evaluaciones.');

    await page.goto('/administracion/candidatos/nuevo');
    await page.locator('#nombre').fill('Candidato demo');
    await page.locator('#correo').fill(correo);
    await page.locator('#clave').fill(clave);
    await page.getByRole('button', { name: 'Registrar candidato' }).click();
    await expect(page).toHaveURL(/\/administracion\/candidatos$/);
    await expect(page.getByText(correo)).toBeVisible();
    pendiente.idCandidato = await idCandidato(page, correo);
    guardarPendiente(pendiente);
    await hablar(page, 6, 'El candidato quedó registrado. Cada demo usa un correo nuevo.');

    await page.goto('/administracion/assessments/nuevo');
    const descartar = page.getByRole('button', { name: 'Descartar borrador' });
    if (await descartar.isVisible()) await descartar.click();
    await page.locator('#nombre').fill(nombre);
    await page.locator('#descripcion').fill('Lee dos enteros y escribe su suma.');
    await page.getByRole('button', { name: '30 min' }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('button', { name: 'Agregar pregunta' }).click();
    await expect(page.locator('#pregunta-titulo')).toBeVisible();

    await page.locator('#pregunta-titulo').fill('Suma');
    await page.locator('#pregunta-descripcion').fill('Lee dos enteros y escribe su suma.');
    await page.locator('#pregunta-puntaje').fill('20');
    await page.locator('#lenguaje-3').click();
    await page.getByRole('button', { name: 'Caso visible' }).click();
    await page.getByRole('textbox', { name: 'Entrada del caso 1' }).fill('2 3');
    await page.getByRole('textbox', { name: 'Salida esperada del caso 1' }).fill('5');
    await page.getByRole('button', { name: 'Agregar caso' }).click();
    await page.getByRole('textbox', { name: 'Entrada del caso 2' }).fill('10 20');
    await page.getByRole('textbox', { name: 'Salida esperada del caso 2' }).fill('30');
    await marcarOculto(page, 1);
    await expect(page.getByText('La pregunta está completa.')).toBeVisible();
    await irARevision(page);
    await expect(page.getByText('Todo listo para guardar.')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar assessment' }).click();
    await expect(page.getByRole('heading', { name: 'Assessment creado' })).toBeVisible();
    pendiente.idAssessment = await idAssessment(page, nombre);
    guardarPendiente(pendiente);
    await hablar(page, 12, 'La evaluación quedó completa: una pregunta, un caso visible y uno oculto, 30 minutos.');

    await page.getByRole('link', { name: 'Asignar a candidatos' }).click();
    await page.locator('#busqueda-candidatos').fill(correo);
    const casilla = page.getByRole('checkbox', { name: correo });
    await expect(casilla).toBeVisible();
    await casilla.check();
    await page.getByRole('button', { name: 'Asignar assessment' }).click();
    await expect(
      page.getByText('Assessment asignado. Queda en estado Pendiente para los candidatos seleccionados.'),
    ).toBeVisible();
    await hablar(page, 8, 'Quedó asignada. El candidato la ve en Pendiente hasta que la inicia.');

    await cerrarSesion(page);
    await ingresar(page, correo, clave);
    await expect(page.getByRole('heading', { name: nombre })).toBeVisible();
    await page.getByRole('button', { name: 'Iniciar' }).click();
    await page
      .getByRole('checkbox', { name: 'He leído este aviso y autorizo la grabación de mi sesión de evaluación' })
      .check();
    await page.getByRole('button', { name: 'Aceptar e iniciar' }).click();
    await expect(page.getByRole('timer')).toBeVisible();
    await hablar(page, 8, 'El candidato ya está en la pregunta. El cronómetro sale del tiempo que definió el administrador.');

    await elegirLenguaje(page, 'Python');
    await reemplazarPalabra(page, 'pass', "return '0'");
    await ejecutarHasta(page, 'Fallido');
    await hablar(page, 12, 'Ese código corre en el sandbox y el caso visible no coincide: queda fallido.');

    await reemplazarLinea(page, "return '0'", RESPUESTA);
    await ejecutarHasta(page, 'Aprobado');
    await hablar(page, 16, 'La solución correcta aprueba el caso visible. El caso oculto no se muestra. No se envía, para poder borrar la evaluación al terminar.');
    console.log('\nLISTO. Se borra la evaluación y se desactiva el candidato.\n');
  } finally {
    if (tokenAdmin !== '') await limpiar(page, tokenAdmin, pendiente);
  }
});

/** La imagen de Docker no trae el depurador de Angular. Un doble clic marca la palabra y el texto la sustituye. */
async function reemplazarPalabra(page: Page, palabra: string, por: string): Promise<void> {
  const token = page.locator('.monaco-editor .view-line span').filter({ hasText: new RegExp(`^${palabra}$`) });
  await token.first().click({ clickCount: 2 });
  await page.keyboard.insertText(por);
  await expect(page.locator('.monaco-editor .view-lines')).toContainText(por);
}

/** Un clic en el número de la línea la selecciona entera. */
async function reemplazarLinea(page: Page, contiene: string, linea: string): Promise<void> {
  const fila = page.locator('.monaco-editor .view-line', { hasText: contiene });
  const indice = await fila.evaluate((nodo) => {
    const hermanas = [...(nodo.parentElement?.querySelectorAll('.view-line') ?? [])];
    return hermanas.indexOf(nodo);
  });
  if (indice < 0) throw new Error('No está la línea que hay que cambiar.');
  await page.locator('.monaco-editor .line-numbers').nth(indice).click();
  await page.keyboard.insertText(linea);
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('entrada.split()');
}

async function hablar(page: Page, segundos: number, frase: string): Promise<void> {
  console.log(`\nHABLA (${segundos}s): ${frase}\n`);
  await page.waitForTimeout(segundos * 1_000);
}

async function irARevision(page: Page): Promise<void> {
  const revision = page.getByRole('heading', { name: 'Revisión y guardado' });
  for (let i = 0; i < 2 && !(await revision.isVisible()); i += 1) {
    await page.getByRole('button', { name: 'Siguiente' }).click({ force: true }).catch(() => undefined);
  }
  await expect(revision).toBeVisible();
}

async function tokenDe(page: Page): Promise<string> {
  const token = await page.evaluate(() => {
    const crudo = sessionStorage.getItem('kata.sesion');
    if (crudo === null) return '';
    const sesion = JSON.parse(crudo) as { token?: string };
    return typeof sesion.token === 'string' ? sesion.token : '';
  });
  if (token === '') throw new Error('La sesión del administrador no tiene token.');
  return token;
}

async function idCandidato(page: Page, correo: string): Promise<string> {
  const cuerpo = await pedir<{ candidatos?: { id: string; correo: string }[] }>(
    page,
    `/api/administracion/candidatos?busqueda=${encodeURIComponent(correo)}`,
  );
  const encontrado = cuerpo.candidatos?.find((candidato) => candidato.correo === correo);
  if (encontrado === undefined) throw new Error('No se encontró el candidato de la demo.');
  return encontrado.id;
}

async function idAssessment(page: Page, nombre: string): Promise<string> {
  const cuerpo = await pedir<{ assessments?: { id: string; nombre: string }[] }>(
    page,
    '/api/administracion/assessments',
  );
  const encontrado = cuerpo.assessments?.find((assessment) => assessment.nombre === nombre);
  if (encontrado === undefined) throw new Error('No se encontró la evaluación de la demo.');
  return encontrado.id;
}

async function pedir<T>(page: Page, ruta: string): Promise<T> {
  return page.evaluate(async (pedido) => {
    const crudo = sessionStorage.getItem('kata.sesion');
    if (crudo === null) throw new Error('No hay sesión de administrador.');
    const sesion = JSON.parse(crudo) as { token?: string };
    if (typeof sesion.token !== 'string' || sesion.token === '') throw new Error('La sesión no tiene token.');
    const respuesta = await fetch(pedido, { headers: { Authorization: `Bearer ${sesion.token}` } });
    if (!respuesta.ok) throw new Error(`La consulta respondió ${respuesta.status}.`);
    return (await respuesta.json()) as T;
  }, ruta);
}

async function limpiarPendiente(page: Page, token: string): Promise<void> {
  const previo = leerPendiente();
  if (previo === null) return;
  await limpiar(page, token, previo);
}

async function limpiar(page: Page, token: string, pendiente: Pendiente): Promise<void> {
  const encabezado = { Authorization: `Bearer ${token}` };
  if (pendiente.idAssessment !== undefined) {
    const borrado = await page.request.delete(`/api/administracion/assessments/${pendiente.idAssessment}`, {
      headers: encabezado,
    });
    if (borrado.status() === 409) {
      await page.request.patch(`/api/administracion/assessments/${pendiente.idAssessment}/estado`, {
        headers: { ...encabezado, 'Content-Type': 'application/json' },
        data: { activo: false },
      });
      console.log('La evaluación tiene envíos y la plataforma no deja borrarla. Quedó inactiva.');
    } else if (borrado.status() !== 204 && borrado.status() !== 404) {
      throw new Error(`No se pudo borrar la evaluación (${borrado.status()}).`);
    }
  }
  if (pendiente.idCandidato !== undefined) {
    const estado = await page.request.patch(`/api/administracion/candidatos/${pendiente.idCandidato}/estado`, {
      headers: { ...encabezado, 'Content-Type': 'application/json' },
      data: { activo: false },
    });
    if (estado.status() !== 200 && estado.status() !== 404) {
      throw new Error(`No se pudo desactivar el candidato (${estado.status()}).`);
    }
  }
  borrarPendiente();
}

function leerPendiente(): Pendiente | null {
  try {
    return JSON.parse(readFileSync(PENDIENTE, 'utf8')) as Pendiente;
  } catch {
    return null;
  }
}

function guardarPendiente(pendiente: Pendiente): void {
  writeFileSync(PENDIENTE, JSON.stringify(pendiente));
}

function borrarPendiente(): void {
  try {
    unlinkSync(PENDIENTE);
  } catch {
    // Ya no estaba.
  }
}
