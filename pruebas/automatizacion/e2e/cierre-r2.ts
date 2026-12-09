import { expect, type Page } from '@playwright/test';
import { crearAssessmentCompleto, cerrarSesion, ingresar, pausa, type PreguntaNueva } from './soporte';

export const NOMBRE_CANDIDATO = 'Candidato evidencia';

export interface DatosCierre {
  admin: { correo: string; clave: string };
  correoCandidato: string;
  claveCandidato: string;
  nombreAssessment: string;
  marca: number;
  idSuma: string;
}

/**
 * Lo que la primera toma no alcanzó a grabar.
 * Editar ya no es un formulario con «Guardar cambios»: es el mismo asistente de tres pasos.
 * La cantidad de preguntas ya no se pide. El guardado está en el paso 3.
 */
export async function recorrerDesdeEdicion(page: Page, datos: DatosCierre): Promise<void> {
  const { admin, correoCandidato, claveCandidato, nombreAssessment, marca, idSuma } = datos;
  const nombreEdicion = `Edición evidencia ${marca}`;
  const nombrePendiente = `Pendiente evidencia ${marca}`;
  const nombreRevisado = `${nombreAssessment} revisado`;
  const filaCandidato = () => page.getByRole('row', { name: correoCandidato });

  const idEdicion = await crearAssessmentCompleto(page, {
    nombre: nombreEdicion,
    descripcion: 'Ejercicios de lógica.',
    tiempoLimiteMin: 60,
    preguntas: [
      preguntaDeEdicion('Suma de dos números', 'Lee dos enteros y escribe su suma.', 20, [
        { entrada: '2 3', salidaEsperada: '4', esOculto: false },
        { entrada: '0 0', salidaEsperada: '0', esOculto: false },
        { entrada: '10 20', salidaEsperada: '30', esOculto: true },
      ]),
      preguntaDeEdicion('Número par', 'Indica si el número es par.', 10, [
        { entrada: '4', salidaEsperada: 'par', esOculto: false },
        { entrada: '3', salidaEsperada: 'impar', esOculto: true },
      ]),
    ],
  });

  await page.goto(`/administracion/assessments/${idEdicion}/editar`);
  await expect(page.getByRole('heading', { name: 'Editar assessment' })).toBeVisible();
  await descartarSiHayBorrador(page);
  await page.locator('#descripcion').fill('');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Ingresa la descripción.')).toBeVisible();
  await expect(page).toHaveURL(/\/editar$/);
  await pausa(page, 'TC-058', 'Sin descripción no avanza e informa el campo obligatorio.');

  await page.locator('#descripcion').fill('Ejercicios de lógica.');
  await page.locator('#tiempoLimiteMin').fill('0');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Ingresa un número entero entre 1 y 600.')).toBeVisible();
  await expect(page).toHaveURL(/\/editar$/);
  await pausa(page, 'TC-058', 'El tiempo 0 no deja seguir: pide un entero entre 1 y 600.');

  await page.locator('#descripcion').fill('Ejercicios de lógica actualizados.');
  await page.getByRole('button', { name: '45 min' }).click();
  await guardarCambios(page);
  await expect(page.getByRole('heading', { name: nombreEdicion })).toBeVisible();
  await expect(page.getByText('Ejercicios de lógica actualizados.')).toBeVisible();
  await expect(page.getByText('45 min')).toBeVisible();
  await pausa(page, 'TC-057', 'Guardó la descripción nueva y 45 minutos.');

  await page.getByRole('button', { name: 'Editar la pregunta 1' }).click();
  await expect(page.getByRole('heading', { name: 'Editar assessment' })).toBeVisible();
  await expect(page.locator('#pregunta-titulo')).toHaveValue('Suma de dos números');
  await page.locator('#pregunta-titulo').fill('Suma de enteros');
  await page.locator('#pregunta-descripcion').fill('Lea dos enteros y escriba su suma.');
  await page.locator('#pregunta-puntaje').fill('25');
  await expect(page.getByText('Suma de enteros').first()).toBeVisible();
  await pausa(page, 'TC-065', 'La pregunta muestra el título, el enunciado y el puntaje nuevos.');

  await expect(page.getByRole('textbox', { name: 'Entrada del caso 2' })).toHaveValue('0 0');
  await page.getByRole('textbox', { name: 'Salida esperada del caso 1' }).fill('5');
  await page.getByRole('button', { name: 'Quitar caso 2' }).click();
  await page.getByRole('button', { name: 'Agregar caso' }).click();
  await page.getByRole('textbox', { name: 'Entrada del caso 3' }).fill('1 1');
  await page.getByRole('textbox', { name: 'Salida esperada del caso 3' }).fill('2');
  await pausa(page, 'TC-066', 'Cambió la salida de 2 3 a 5, quitó el caso 0 0 y agregó 1 1 → 2.');

  await page.getByRole('button', { name: 'Eliminar pregunta 2' }).click();
  const dialogoPregunta = page.getByRole('dialog');
  await expect(dialogoPregunta).toContainText('Eliminar pregunta 2');
  await expect(dialogoPregunta).toContainText('Número par');
  await pausa(page, 'TC-067', 'El diálogo pide confirmar que se elimina Número par con sus casos.');
  await dialogoPregunta.getByRole('button', { name: 'Eliminar pregunta' }).click();
  await expect(page.getByText('Número par')).toHaveCount(0);
  await expect(page.getByText('Suma de enteros').first()).toBeVisible();
  await pausa(page, 'TC-067', 'La pregunta y sus casos ya no están en el assessment.');
  await guardarCambios(page);
  await expect(page.getByRole('heading', { name: /Suma de enteros/ })).toBeVisible();
  await expect(page.getByText('1 1')).toBeVisible();
  await expect(page.getByText('0 0')).toHaveCount(0);
  await expect(page.getByText('El assessment está incompleto y no puede asignarse.')).toHaveCount(0);

  await page.locator('#busqueda-candidatos').fill(correoCandidato);
  await page.getByRole('checkbox', { name: correoCandidato }).check();
  await page.getByRole('button', { name: 'Asignar assessment' }).click();
  await expect(
    page.getByText('Assessment asignado. Queda en estado Pendiente para los candidatos seleccionados.'),
  ).toBeVisible();

  await abrirSeccion(page, 'Assessments');
  await page.getByRole('button', { name: `Eliminar ${nombreEdicion}` }).click();
  const dialogoBorrar = page.getByRole('dialog');
  await expect(dialogoBorrar).toContainText('Eliminar assessment');
  await expect(dialogoBorrar).toContainText(nombreEdicion);
  await pausa(page, 'TC-061', 'Confirma eliminar el assessment, sus preguntas, casos y la asignación.');
  await dialogoBorrar.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page.getByText('Assessment eliminado.')).toBeVisible();
  await expect(page.getByRole('link', { name: nombreEdicion })).toHaveCount(0);
  await pausa(page, 'TC-061', 'El assessment ya no aparece en el listado.');

  await page.goto(`/administracion/assessments/${idSuma}/editar`);
  await expect(page.getByRole('heading', { name: 'Editar assessment' })).toBeVisible();
  await descartarSiHayBorrador(page);
  await expect(page.getByText('Con envíos registrados solo puedes editar el nombre y la descripción.')).toBeVisible();
  await expect(page.locator('#tiempoLimiteMin')).toBeDisabled();
  await expect(page.locator('#tiempoLimiteMin')).toHaveValue('30');
  await expect(page.getByRole('button', { name: '30 min' })).toBeDisabled();
  await expect(page.locator('#cantidadPreguntas')).toHaveCount(0);
  await pausa(page, 'TC-060', 'Con envíos, el tiempo queda bloqueado en 30 minutos.');

  await page.locator('#nombre').fill(nombreRevisado);
  await page.locator('#descripcion').fill('Ejercicios actualizados.');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.locator('#pregunta-titulo')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Guardar pregunta' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Agregar caso' })).toHaveCount(0);
  await pausa(page, 'TC-068', 'La pregunta y sus casos no se pueden cambiar: no hay botón para guardar la pregunta.');

  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Assessment actualizado.')).toBeVisible();
  await expect(page.getByRole('heading', { name: nombreRevisado })).toBeVisible();
  await expect(page.getByText('30 min')).toBeVisible();
  await pausa(page, 'TC-060', 'Sí guardó el nombre y la descripción. El tiempo sigue en 30 minutos.');

  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  const dialogoEnvios = page.getByRole('dialog');
  await expect(dialogoEnvios).toContainText('No se puede eliminar el assessment');
  await expect(dialogoEnvios).toContainText('tiene envíos registrados y no puede eliminarse');
  await expect(dialogoEnvios.getByRole('button', { name: 'Desactivar' })).toBeVisible();
  await pausa(page, 'TC-062', 'No deja eliminarlo y ofrece desactivarlo para conservar los resultados.');
  await dialogoEnvios.getByRole('button', { name: 'Desactivar' }).click();
  await expect(dialogoEnvios).toHaveCount(0);

  await abrirSeccion(page, 'Resultados');
  await expect(page.getByRole('row', { name: nombreRevisado })).toContainText('20 / 30');
  await pausa(page, 'TC-062', 'Después de desactivarlo, el resultado 20/30 sigue en el listado.');

  await page.goto(`/administracion/assessments/${idSuma}`);
  await expect(
    page.getByText(
      'Este assessment está inactivo: no se puede asignar ni los candidatos lo ven. Los resultados se conservan.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Asignar a candidatos' })).toHaveCount(0);
  await pausa(page, 'TC-063', 'Inactivo: informa que no se puede asignar y no muestra el formulario.');

  const idPendiente = await crearAssessmentCompleto(page, {
    nombre: nombrePendiente,
    descripcion: 'Asignado y desactivado antes de que el candidato lo inicie.',
    tiempoLimiteMin: 30,
    preguntas: [
      preguntaDeEdicion('Lectura', 'Lee un texto y repítelo.', 10, [
        { entrada: 'hola', salidaEsperada: 'hola', esOculto: false },
        { entrada: 'kata', salidaEsperada: 'kata', esOculto: true },
      ]),
    ],
  });
  await page.goto(`/administracion/assessments/${idPendiente}`);
  await page.locator('#busqueda-candidatos').fill(correoCandidato);
  await page.getByRole('checkbox', { name: correoCandidato }).check();
  await page.getByRole('button', { name: 'Asignar assessment' }).click();
  await expect(
    page.getByText('Assessment asignado. Queda en estado Pendiente para los candidatos seleccionados.'),
  ).toBeVisible();

  await abrirSeccion(page, 'Assessments');
  await page.getByRole('button', { name: `Desactivar ${nombrePendiente}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click();
  await expect(page.getByText('Assessment desactivado.')).toBeVisible();

  await cerrarSesion(page);
  await ingresar(page, correoCandidato, claveCandidato);
  await expect(page).toHaveURL(/\/presentacion$/);
  await expect(page.getByRole('heading', { name: nombreRevisado })).toBeVisible();
  await expect(page.getByText('Finalizada')).toBeVisible();
  await expect(page.getByText(nombrePendiente)).toHaveCount(0);
  await pausa(
    page,
    'TC-064',
    'El candidato sigue viendo el assessment ya iniciado y no ve el desactivado que nunca abrió.',
  );

  await cerrarSesion(page);
  await ingresar(page, admin.correo, admin.clave);
  await abrirSeccion(page, 'Candidatos');
  await page.locator('#busqueda').fill(correoCandidato);
  await expect(filaCandidato()).toBeVisible();
  await filaCandidato().getByRole('button', { name: `Desactivar a ${NOMBRE_CANDIDATO}` }).click();
  const dialogoCuenta = page.getByRole('dialog');
  await expect(dialogoCuenta).toContainText(`Desactivar a ${NOMBRE_CANDIDATO}`);
  await expect(dialogoCuenta).toContainText('No podrá iniciar sesión. Se conservan sus asignaciones y resultados.');
  await pausa(page, 'TC-072', 'Confirma desactivar la cuenta y avisa que se conservan asignaciones y resultados.');
  await dialogoCuenta.getByRole('button', { name: 'Desactivar' }).click();
  await expect(filaCandidato()).toContainText('Inactivo');
  await pausa(page, 'TC-072', 'La fila del candidato quedó en estado Inactivo.');

  await cerrarSesion(page);
  await ingresar(page, correoCandidato, claveCandidato);
  await expect(page.getByText('La cuenta está inactiva. Contacta al administrador.')).toBeVisible();
  await expect(page).toHaveURL(/\/inicio-sesion/);
  await pausa(page, 'TC-073', 'Con la cuenta inactiva no entra e informa que contacte al administrador.');

  await ingresar(page, admin.correo, admin.clave);
  await abrirSeccion(page, 'Candidatos');
  await page.locator('#busqueda').fill(correoCandidato);
  await filaCandidato().getByRole('button', { name: `Reactivar a ${NOMBRE_CANDIDATO}` }).click();
  const dialogoReactivar = page.getByRole('dialog');
  await expect(dialogoReactivar).toContainText(`Reactivar a ${NOMBRE_CANDIDATO}`);
  await expect(dialogoReactivar).toContainText(
    'Podrá volver a iniciar sesión. Se conservan sus asignaciones y resultados.',
  );
  await pausa(page, 'TC-074', 'Confirma reactivar la cuenta.');
  await dialogoReactivar.getByRole('button', { name: 'Reactivar' }).click();
  await expect(filaCandidato()).toContainText('Activo');

  await cerrarSesion(page);
  await ingresar(page, correoCandidato, claveCandidato);
  await expect(page).toHaveURL(/\/presentacion$/);
  await expect(page.getByRole('heading', { name: nombreRevisado })).toBeVisible();
  await pausa(page, 'TC-074', 'Con la cuenta reactivada, el candidato vuelve a entrar y ve su assessment.');
}

function preguntaDeEdicion(
  titulo: string,
  descripcion: string,
  puntaje: number,
  casos: PreguntaNueva['casos'],
): PreguntaNueva {
  return { titulo, descripcion, puntaje, lenguajes: [{ id: 3 }], casos };
}

async function abrirSeccion(page: Page, nombre: 'Candidatos' | 'Resultados' | 'Assessments'): Promise<void> {
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: nombre, exact: true }).click();
  await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeVisible();
}

async function descartarSiHayBorrador(page: Page): Promise<void> {
  const boton = page.getByRole('button', { name: 'Descartar borrador' });
  if (await boton.isVisible()) await boton.click();
}

/**
 * Desde el paso 1 o el 2 llega a la revisión y guarda. «Guardar cambios» solo existe en el paso 3.
 * Al pasar de preguntas a revisión, «Siguiente» desaparece en el mismo clic y Playwright lo reintenta
 * hasta agotar el tiempo, aunque la revisión ya esté en pantalla.
 */
async function guardarCambios(page: Page): Promise<void> {
  const revision = page.getByRole('heading', { name: 'Revisión y guardado' });
  for (let i = 0; i < 2 && !(await revision.isVisible()); i += 1) {
    const siguiente = page.getByRole('button', { name: 'Siguiente' });
    await siguiente.click({ force: true }).catch(async (error: unknown) => {
      if (await revision.isVisible()) return;
      throw error;
    });
    await expect(page.getByRole('heading', { name: /Preguntas|Revisión y guardado/ })).toBeVisible();
  }
  await expect(revision).toBeVisible();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Assessment actualizado.')).toBeVisible();
}
