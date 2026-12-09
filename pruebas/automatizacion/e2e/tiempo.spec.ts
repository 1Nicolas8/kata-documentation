import { expect, test, type Page, type Route } from '@playwright/test';
import {
  claveAleatoria,
  cerrarSesion,
  credencialesAdmin,
  elegirLenguaje,
  enviarHasta,
  escribirCodigo,
  ingresar,
  pausa,
  prepararRecorrido,
} from './soporte';

/**
 * Toma corta: una evaluación de 2 minutos.
 * Cubre TC-035 (al llegar a cero se cierra sola y conserva lo enviado)
 * y TC-036 (en pantalla queda el aviso y Ejecutar/Enviar se inhabilitan).
 * No corre con `npm run evidencia` salvo que KATA_TOMA=tiempo.
 * TC-004 no entra: la sesión dura 60 minutos.
 * TC-078 no entra: el aviso de lista vacía exige que no haya ningún resultado.
 */

const SUMA = [
  'import sys',
  '',
  '',
  'def solution(entrada):',
  '    a, b = entrada.split()',
  '    return str(int(a) + int(b))',
  '',
  '',
  'print(solution(sys.stdin.read().strip()))',
  '',
].join('\n');

const AVISO_TIEMPO = 'El tiempo del assessment terminó.';

test('evaluación de 2 minutos: tiempo agotado', async ({ page }) => {
  test.skip(process.env.KATA_TOMA !== 'tiempo', 'Solo la toma del tiempo.');
  test.setTimeout(0);
  await prepararRecorrido(page);
  const admin = credencialesAdmin();
  const marca = Date.now();
  const correoCandidato = `candidato.tiempo.${marca}@ejemplo.com`;
  const claveCandidato = claveAleatoria();
  const nombre = `Tiempo 2 min ${marca}`;
  console.log(`Candidato de esta corrida: ${correoCandidato}`);
  console.log(`Assessment de esta corrida: ${nombre}`);

  let frenarCierre = false;
  await page.route('**/api/presentacion/asignaciones/*', async (route: Route) => {
    const url = route.request().url();
    const esDetalle = /\/asignaciones\/[0-9a-f-]{36}\/?$/i.test(url);
    if (frenarCierre && esDetalle && route.request().method() === 'GET') {
      await new Promise((resolver) => setTimeout(resolver, 6_500));
    }
    await route.continue();
  });

  await ingresar(page, admin.correo, admin.clave);
  await expect(page).toHaveURL(/\/administracion$/);
  await prepararExamen(page, correoCandidato, claveCandidato, nombre);
  await page.goto(`/administracion/assessments/${await idPorNombre(page, nombre)}`);
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible();
  await expect(page.getByText('2 min', { exact: true })).toBeVisible();
  pie('TC-035', 'La evaluación queda creada con un límite de 2 minutos.');
  await pausa(page, 'TC-035', 'La evaluación queda creada con un límite de 2 minutos.');

  await cerrarSesion(page);
  await ingresar(page, correoCandidato, claveCandidato);
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible();
  await expect(page.getByText('Pendiente')).toBeVisible();
  pie('TC-035', 'El candidato ve la evaluación pendiente.');
  await pausa(page, 'TC-035', 'El candidato ve la evaluación pendiente.');

  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(page.getByRole('heading', { name: 'Aviso de grabación' })).toBeVisible();
  await page
    .getByRole('checkbox', { name: 'He leído este aviso y autorizo la grabación de mi sesión de evaluación' })
    .check();
  await page.getByRole('button', { name: 'Aceptar e iniciar' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.getByRole('timer')).toContainText(/0[12]:/);
  pie('TC-035', 'El cronómetro arranca cerca de 2 minutos.');
  await pausa(page, 'TC-035', 'El cronómetro arranca cerca de 2 minutos.');

  await elegirLenguaje(page, 'Python');
  await escribirCodigo(page, SUMA);
  await enviarHasta(page, 'Puntaje obtenido: 20');
  await expect(page.getByText('Respondida').first()).toBeVisible();
  pie('TC-035', 'La respuesta de Suma quedó enviada antes de que se acabe el tiempo.');
  await pausa(page, 'TC-035', 'La respuesta de Suma quedó enviada antes de que se acabe el tiempo.');

  await esperarCero(page, () => {
    frenarCierre = true;
  });
  await page.getByRole('timer').scrollIntoViewIfNeeded();
  await expect(page.getByRole('timer')).toHaveText('00:00');
  await expect(page.getByText(AVISO_TIEMPO)).toBeVisible();
  pie('TC-036', 'El cronómetro queda en cero y la pantalla informa que el tiempo terminó.');
  await pausa(page, 'TC-036', 'El cronómetro queda en cero y la pantalla informa que el tiempo terminó.');
  await page.getByRole('button', { name: 'Ejecutar', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Ejecutar', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeDisabled();
  pie('TC-036', 'Ejecutar y Enviar quedan inhabilitados.');
  await pausa(page, 'TC-036', 'Ejecutar y Enviar quedan inhabilitados.');

  await expect(page).toHaveURL(/\/resultados$/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: `Resultados: ${nombre}` })).toBeVisible();
  await expect(page.getByRole('row', { name: /Suma/ })).toContainText('Respondida');
  pie('TC-035', 'El examen se cerró solo y la respuesta enviada sigue en los resultados.');
  await pausa(page, 'TC-035', 'El examen se cerró solo y la respuesta enviada sigue en los resultados.');
  await page.waitForTimeout(2_000);
});

function pie(caso: string, texto: string): void {
  console.log(`PIE\t${Date.now()}\t${caso}\t${texto}`);
}

async function esperarCero(page: Page, alAcercarse: () => void): Promise<void> {
  const limite = Date.now() + 150_000;
  let ultimo = '';
  let armado = false;
  let enVista = false;
  while (Date.now() < limite) {
    const texto = (await page.getByRole('timer').innerText().catch(() => '')).trim();
    if (texto !== '' && texto !== ultimo) {
      console.log(`cronometro ${texto}`);
      ultimo = texto;
    }
    if (!enVista && /^00:1[0-5]$/.test(texto)) {
      enVista = true;
      await page.getByRole('timer').scrollIntoViewIfNeeded();
    }
    if (!armado && /^00:0[0-8]$/.test(texto)) {
      armado = true;
      alAcercarse();
      await page.getByRole('timer').scrollIntoViewIfNeeded();
    }
    if (await page.getByText(AVISO_TIEMPO).isVisible().catch(() => false)) return;
    await page.waitForTimeout(250);
  }
  throw new Error('El cronómetro no llegó a cero.');
}

async function prepararExamen(
  page: Page,
  correo: string,
  clave: string,
  nombre: string,
): Promise<void> {
  const candidato = await pedir<{ id?: string }>(page, '/api/administracion/candidatos', 'POST', {
    nombre: 'Candidato evidencia',
    correo,
    clave,
  });
  if (typeof candidato.id !== 'string') throw new Error('La respuesta no trajo el id del candidato.');

  const assessment = await pedir<{ id?: string }>(page, '/api/administracion/assessments', 'POST', {
    nombre,
    descripcion: 'Suma de dos enteros. Límite de 2 minutos.',
    tiempoLimiteMin: 2,
    preguntas: [
      {
        titulo: 'Suma',
        descripcion: 'Lee dos enteros y escribe su suma.',
        puntaje: 20,
        lenguajes: [{ id: 3 }],
        casos: [
          { entrada: '2 3', salidaEsperada: '5', esOculto: false },
          { entrada: '10 20', salidaEsperada: '30', esOculto: true },
        ],
      },
    ],
  });
  if (typeof assessment.id !== 'string') throw new Error('La respuesta no trajo el id del assessment.');

  await pedir(page, `/api/administracion/assessments/${assessment.id}/asignaciones`, 'POST', {
    idsCandidatos: [candidato.id],
  });
}

async function idPorNombre(page: Page, nombre: string): Promise<string> {
  const cuerpo = await pedir<{ assessments?: { id: string; nombre: string }[] }>(
    page,
    '/api/administracion/assessments',
    'GET',
  );
  const encontrado = cuerpo.assessments?.find((assessment) => assessment.nombre === nombre);
  if (encontrado === undefined) throw new Error('No se encontró el assessment de 2 minutos.');
  return encontrado.id;
}

async function pedir<T>(page: Page, ruta: string, method: string, body?: unknown): Promise<T> {
  return page.evaluate(
    async (pedido: { ruta: string; method: string; body?: unknown }) => {
      const crudo = sessionStorage.getItem('kata.sesion');
      if (crudo === null) throw new Error('No hay sesión de administrador.');
      const sesion = JSON.parse(crudo) as { token?: string };
      if (typeof sesion.token !== 'string' || sesion.token === '') throw new Error('La sesión no tiene token.');
      const respuesta = await fetch(pedido.ruta, {
        method: pedido.method,
        headers: {
          Authorization: `Bearer ${sesion.token}`,
          ...(pedido.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: pedido.body === undefined ? undefined : JSON.stringify(pedido.body),
      });
      if (!respuesta.ok) throw new Error(`${pedido.method} ${pedido.ruta} respondió ${respuesta.status}.`);
      return (await respuesta.json()) as T;
    },
    { ruta, method, body },
  );
}
