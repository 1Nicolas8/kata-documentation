import { expect, test, type Page } from '@playwright/test';
import { NOMBRE_CANDIDATO, recorrerDesdeEdicion } from './cierre-r2';
import { claveAleatoria, credencialesAdmin, ingresar, prepararRecorrido } from './soporte';

/**
 * Segunda toma: solo lo que la primera no llegó a grabar.
 * Prepara el candidato y un assessment ya finalizado por la API, sin repetir R1 en pantalla.
 * No corre con `npm run evidencia` salvo que KATA_TOMA=resto.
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

test('resto de evidencia R2', async ({ page }) => {
  test.skip(process.env.KATA_TOMA !== 'resto', 'Solo la segunda toma.');
  test.setTimeout(0);
  await prepararRecorrido(page);
  const admin = credencialesAdmin();
  const marca = Date.now();
  const correoCandidato = `candidato.r2.${marca}@ejemplo.com`;
  const claveCandidato = claveAleatoria();
  const nombreAssessment = `Suma evidencia ${marca}`;
  console.log(`Candidato de esta corrida: ${correoCandidato}`);
  console.log(`Assessment de esta corrida: ${nombreAssessment}`);

  await ingresar(page, admin.correo, admin.clave);
  await expect(page).toHaveURL(/\/administracion$/);

  const idSuma = await dejarAssessmentFinalizado(page, {
    correoCandidato,
    claveCandidato,
    nombreAssessment,
  });

  await recorrerDesdeEdicion(page, {
    admin,
    correoCandidato,
    claveCandidato,
    nombreAssessment,
    marca,
    idSuma,
  });
});

async function dejarAssessmentFinalizado(
  page: Page,
  datos: { correoCandidato: string; claveCandidato: string; nombreAssessment: string },
): Promise<string> {
  const candidato = await pedir<{ id?: string }>(page, '/api/administracion/candidatos', 'POST', {
    nombre: NOMBRE_CANDIDATO,
    correo: datos.correoCandidato,
    clave: datos.claveCandidato,
  });
  if (typeof candidato.id !== 'string') throw new Error('La respuesta no trajo el id del candidato.');

  const assessment = await pedir<{ id?: string; preguntas?: { id: string }[] }>(
    page,
    '/api/administracion/assessments',
    'POST',
    {
      nombre: datos.nombreAssessment,
      descripcion: 'Suma de dos enteros.',
      tiempoLimiteMin: 30,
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
        {
          titulo: 'Resta',
          descripcion: 'Lee dos enteros y escribe su resta.',
          puntaje: 10,
          lenguajes: [{ id: 3 }],
          casos: [
            { entrada: '5 2', salidaEsperada: '3', esOculto: false },
            { entrada: '9 4', salidaEsperada: '5', esOculto: true },
          ],
        },
      ],
    },
  );
  if (typeof assessment.id !== 'string' || assessment.preguntas?.[0]?.id === undefined) {
    throw new Error('La respuesta no trajo el assessment o su pregunta.');
  }

  await pedir(page, `/api/administracion/assessments/${assessment.id}/asignaciones`, 'POST', {
    idsCandidatos: [candidato.id],
  });

  const token = await tokenCandidato(page, datos.correoCandidato, datos.claveCandidato);
  const listado = await pedidoCandidato<{ asignaciones?: { id: string }[] }>(
    page,
    token,
    '/api/presentacion/asignaciones',
    'GET',
  );
  const idAsignacion = listado.asignaciones?.[0]?.id;
  if (idAsignacion === undefined) throw new Error('El candidato no tiene la asignación.');

  await pedidoCandidato(page, token, `/api/presentacion/asignaciones/${idAsignacion}/iniciar`, 'POST', {
    aceptaGrabacion: true,
  });
  await pedidoCandidato(
    page,
    token,
    `/api/presentacion/asignaciones/${idAsignacion}/preguntas/${assessment.preguntas[0].id}/enviar`,
    'POST',
    { idLenguaje: 3, codigo: SUMA },
  );
  await pedidoCandidato(page, token, `/api/presentacion/asignaciones/${idAsignacion}/finalizar`, 'POST', {
    confirmar: true,
  });
  return assessment.id;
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

async function tokenCandidato(page: Page, correo: string, clave: string): Promise<string> {
  const respuesta = await page.request.post('/api/autenticacion/inicio-sesion', {
    data: { correo, clave },
    timeout: 30_000,
  });
  if (!respuesta.ok()) throw new Error(`El candidato no pudo entrar (${respuesta.status()}).`);
  const cuerpo = (await respuesta.json()) as { token?: string };
  if (typeof cuerpo.token !== 'string' || cuerpo.token === '') throw new Error('La respuesta no trajo token.');
  return cuerpo.token;
}

async function pedidoCandidato<T>(page: Page, token: string, ruta: string, method: string, body?: unknown): Promise<T> {
  const respuesta = await page.request.fetch(ruta, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    data: body,
    timeout: 90_000,
  });
  if (!respuesta.ok()) throw new Error(`${method} ${ruta} respondió ${respuesta.status()}.`);
  const texto = await respuesta.text();
  return (texto === '' ? null : JSON.parse(texto)) as T;
}
