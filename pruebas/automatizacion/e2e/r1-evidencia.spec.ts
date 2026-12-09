import { expect, test, type Page } from '@playwright/test';
import { NOMBRE_CANDIDATO, recorrerDesdeEdicion } from './cierre-r2';
import {
  claveAleatoria,
  cerrarSesion,
  crearAssessmentIncompleto,
  credencialesAdmin,
  ejecutarHasta,
  elegirLenguaje,
  enviarHasta,
  escribirCodigo,
  senalarArriba,
  idAssessmentPorNombre,
  idCandidatoPorCorreo,
  ingresar,
  marcarOculto,
  pausa,
  prepararRecorrido,
} from './soporte';

/**
 * Recorrido visible de R1 y R2 para que una persona tome las capturas.
 * La contraseña del administrador sale de KATA_ADMIN_CORREO y KATA_ADMIN_CLAVE.
 * La del candidato se genera en memoria y no se imprime.
 *
 * No cubre TC-004 (la sesión dura 60 minutos y no se falsifica el token),
 * TC-019 (el tope es 50 preguntas), ni TC-035 y TC-036 (habría que esperar a que se acabe el tiempo).
 * TC-078 tampoco: «Aún no hay resultados» solo aparece si el listado está vacío y sin filtros,
 * y esta corrida ya dejó un resultado de R1.
 * El puntero es pequeño y se mueve rápido. Cada clic se queda un instante.
 * Al cambiar de página se queda un momento más.
 * Los campos se escriben letra por letra, más rápido que una persona.
 * Cada resultado se queda 1,6 segundos. El nombre del caso no va en la página:
 * se agrega después, sobre el Dock, y se queda hasta que empieza el caso siguiente.
 * Con KATA_PAUSA=0 el recorrido no se detiene ni anima el puntero.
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

const SUMA_INCORRECTA = [
  'import sys',
  '',
  '',
  'def solution(entrada):',
  "    return '0'",
  '',
  '',
  'print(solution(sys.stdin.read().strip()))',
  '',
].join('\n');

const DIVISION_CERO = ['import sys', 'print(1 / 0)', ''].join('\n');
const BUCLE = ['while True:', '    pass', ''].join('\n');
const AISLAMIENTO = ["open('/archivo.txt', 'w').write('x')", "print('escrito')", ''].join('\n');
const MEMORIA = ['datos = bytearray(600 * 1024 * 1024)', 'print(len(datos))', ''].join('\n');

test('recorrido de evidencia R1 y R2', async ({ page }) => {
  test.setTimeout(0);
  await prepararRecorrido(page);
  const admin = credencialesAdmin();
  const marca = Date.now();
  const correoCandidato = `candidato.r1.${marca}@ejemplo.com`;
  const claveCandidato = claveAleatoria();
  const claveIncorrecta = `no-es-${marca}`;
  const nombreAssessment = `Suma evidencia ${marca}`;
  console.log(`Candidato de esta corrida: ${correoCandidato}`);
  console.log(`Assessment de esta corrida: ${nombreAssessment}`);

  await page.goto('/inicio-sesion');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByText('Ingresa tu correo electrónico.')).toBeVisible();
  await expect(page.getByText('Ingresa tu contraseña.')).toBeVisible();
  await pausa(page, 'TC-003', 'Campos obligatorios: el envío vacío informa correo y contraseña.');

  await page.locator('#correo').fill(admin.correo);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByText('Ingresa tu contraseña.')).toBeVisible();
  await pausa(page, 'TC-003', 'Campos obligatorios: falta solo la contraseña.');

  await page.locator('#correo').fill('');
  await page.locator('#clave').fill(claveIncorrecta);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByText('Ingresa tu correo electrónico.')).toBeVisible();
  await pausa(page, 'TC-003', 'Campos obligatorios: falta solo el correo.');

  await page.locator('#correo').fill(admin.correo);
  await page.locator('#clave').fill(claveIncorrecta);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByText('Las credenciales son inválidas.')).toBeVisible();
  await pausa(
    page,
    'TC-002',
    'Credenciales inválidas: el aviso no dice si falló el correo o la contraseña.',
  );

  await ingresar(page, admin.correo, admin.clave);
  await expect(page).toHaveURL(/\/administracion$/);
  await expect(
    page.getByText('Administra tus evaluaciones y candidatos desde un solo lugar.'),
  ).toBeVisible();
  await pausa(page, 'TC-001', 'Inicio de sesión del administrador: queda en /administracion.');

  await page.goto('/presentacion');
  await expect(page.getByRole('heading', { name: 'Acceso denegado' })).toBeVisible();
  await expect(page.getByText('No cuentas con permisos para realizar esta acción.')).toBeVisible();
  await senalarArriba(page);
  await pausa(page, 'TC-005', 'El administrador no puede entrar a la pantalla del candidato.');
  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(page).toHaveURL(/\/administracion$/);
  if (process.env.KATA_MUESTRA === '1') return;

  await cerrarSesion(page);
  await pausa(page, 'TC-006', 'Cierre de sesión: vuelve al inicio de sesión.');

  await page.goto('/administracion');
  await expect(page).toHaveURL(/\/inicio-sesion/);
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await pausa(page, 'TC-007', 'Sin sesión, /administracion vuelve al inicio de sesión.');

  await ingresar(page, admin.correo, admin.clave);
  await expect(page).toHaveURL(/\/administracion$/);

  await page.goto('/administracion/candidatos/nuevo');
  await page.getByRole('button', { name: 'Registrar candidato' }).click();
  await expect(page.getByText('Ingresa el nombre.')).toBeVisible();
  await expect(page.getByText('Ingresa el correo electrónico.')).toBeVisible();
  await expect(page.getByText('Ingresa una contraseña inicial.')).toBeVisible();
  await pausa(page, 'TC-009', 'Registrar candidato: los tres campos vacíos se informan.');

  await page.locator('#nombre').fill('Candidato evidencia');
  await page.locator('#correo').fill('lucia.gomez');
  await page.locator('#clave').fill('Abcdefg');
  await page.getByRole('button', { name: 'Registrar candidato' }).click();
  await expect(page.getByText('El correo no tiene un formato válido.')).toBeVisible();
  await expect(page.getByText('La contraseña debe tener al menos 8 caracteres.')).toBeVisible();
  await pausa(page, 'TC-011', 'Correo sin formato válido y contraseña de 7 caracteres.');

  await page.locator('#correo').fill(correoCandidato);
  await page.locator('#clave').fill(claveCandidato);
  await page.getByRole('button', { name: 'Registrar candidato' }).click();
  await expect(page).toHaveURL(/\/administracion\/candidatos$/);
  await expect(page.getByRole('cell', { name: correoCandidato })).toBeVisible();
  await pausa(page, 'TC-008', 'El candidato quedó en el listado, con estado Activo.');

  await page.goto('/administracion/candidatos/nuevo');
  await page.locator('#nombre').fill('Candidato evidencia');
  await page.locator('#correo').fill(correoCandidato);
  await page.locator('#clave').fill(claveAleatoria());
  await page.getByRole('button', { name: 'Registrar candidato' }).click();
  await expect(page.getByText('El correo ya está registrado.')).toBeVisible();
  await pausa(page, 'TC-010', 'El mismo correo no se puede registrar otra vez.');

  await cerrarSesion(page);
  await ingresar(page, correoCandidato, claveCandidato);
  await expect(page).toHaveURL(/\/presentacion$/);
  await expect(page.getByText('No tienes evaluaciones asignadas.')).toBeVisible();
  await pausa(page, 'TC-028', 'El candidato todavía no tiene evaluaciones.');
  await pausa(page, 'TC-001', 'Inicio de sesión del candidato: queda en /presentacion.');

  await cerrarSesion(page);
  await ingresar(page, admin.correo, admin.clave);
  await expect(page).toHaveURL(/\/administracion$/);

  const idIncompleto = await crearAssessmentIncompleto(page, `Incompleto ${marca}`);
  await page.goto(`/administracion/assessments/${idIncompleto}`);
  await expect(page.getByRole('heading', { name: 'El assessment está incompleto' })).toBeVisible();
  await page.locator('#busqueda-candidatos').fill(correoCandidato);
  await page.getByRole('checkbox', { name: correoCandidato }).check();
  await page.getByRole('button', { name: 'Asignar assessment' }).click();
  await expect(page.getByText('El assessment está incompleto y no puede asignarse.')).toBeVisible();
  await pausa(page, 'TC-026', 'Un assessment sin preguntas no se puede asignar.');

  await page.goto('/administracion/assessments/nuevo');
  await descartarBorrador(page);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Ingresa el nombre.')).toBeVisible();
  await expect(page.getByText('Ingresa la descripción.')).toBeVisible();
  await expect(page.getByText('Ingresa el tiempo límite en minutos.')).toBeVisible();
  await pausa(page, 'TC-013', 'Datos básicos vacíos: no deja pasar al siguiente paso.');

  await page.locator('#nombre').fill(nombreAssessment);
  await page.locator('#descripcion').fill('Suma dos enteros separados por un espacio.');
  await page.locator('#tiempoLimiteMin').fill('0');
  await expect(page.getByText('Ingresa un número entero entre 1 y 600.')).toBeVisible();
  await pausa(page, 'TC-014', 'El tiempo límite 0 no es válido.');
  await page.getByRole('button', { name: '30 min' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'Preguntas' })).toBeVisible();
  await pausa(page, 'TC-012', 'Datos básicos aceptados: nombre, descripción y 30 minutos.');

  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'Revisión y guardado' })).toBeVisible();
  await expect(page.getByText('Agrega al menos una pregunta.')).toBeVisible();
  await pausa(page, 'TC-017', 'Sin preguntas, la revisión bloquea el guardado.');
  await page.getByRole('button', { name: 'Anterior' }).click();

  await page.locator('#agregar-pregunta').click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Pregunta 1: falta el título.')).toBeVisible();
  await pausa(page, 'TC-017', 'La pregunta vacía lista lo que falta para poder guardar.');
  await page.getByRole('button', { name: 'Anterior' }).click();

  await page.locator('#pregunta-puntaje').fill('0');
  await expect(page.getByText('El puntaje debe ser un entero entre 1 y 32767.')).toBeVisible();
  await pausa(page, 'TC-018', 'El puntaje 0 no es válido.');

  await page.locator('#pregunta-titulo').fill('Suma');
  await page
    .locator('#pregunta-descripcion')
    .fill('Lee dos enteros separados por un espacio y devuelve su suma.');
  await page.locator('#pregunta-puntaje').fill('20');
  await page.locator('#lenguaje-3').click();
  await expect(page.locator('#plantilla-3')).toBeVisible();
  await expect(page.locator('#plantilla-3')).toHaveValue(/def solution/);
  await pausa(page, 'TC-091', 'Al activar Python aparece su plantilla de código.');

  await page.locator('#lenguaje-1').click();
  await expect(
    page.getByText('Falta: al menos un caso visible, al menos un caso oculto.'),
  ).toBeVisible();
  await pausa(page, 'TC-023', 'Falta un caso visible y un caso oculto.');

  await page.getByRole('button', { name: 'Caso visible' }).click();
  await page.getByRole('textbox', { name: 'Entrada del caso 1' }).fill('2 3');
  await expect(page.getByText('salida esperada en todos los casos')).toBeVisible();
  await pausa(page, 'TC-022', 'El caso visible no tiene salida esperada.');

  await page.getByRole('textbox', { name: 'Salida esperada del caso 1' }).fill('5');
  await page.getByRole('button', { name: 'Agregar caso' }).click();
  await page.getByRole('textbox', { name: 'Entrada del caso 2' }).fill('10 20');
  await page.getByRole('textbox', { name: 'Salida esperada del caso 2' }).fill('30');
  await expect(page.getByText('al menos un caso oculto')).toBeVisible();
  await marcarOculto(page, 1);
  await expect(page.getByText('al menos un caso oculto')).toBeHidden();
  await expect(page.getByText('La pregunta está completa.')).toBeVisible();
  await pausa(page, 'TC-020', 'Caso visible 2 3 → 5 y caso oculto 10 20 → 30.');
  await pausa(page, 'TC-021', 'El segundo caso quedó marcado como oculto.');
  await pausa(page, 'TC-016', 'La pregunta Suma quedó completa, con Java y Python.');

  await page.locator('#agregar-pregunta').click();
  await expect(page.getByRole('button', { name: /Pregunta 2/ })).toBeVisible();
  await expect(page.locator('#pregunta-titulo')).toHaveValue('');
  await page.locator('#pregunta-titulo').fill('Resta');
  await page.locator('#pregunta-descripcion').fill('Lee dos enteros y devuelve su resta.');
  await page.locator('#pregunta-puntaje').fill('10');
  await page.locator('#lenguaje-3').click();
  await page.getByRole('button', { name: 'Caso visible' }).click();
  await page.getByRole('textbox', { name: 'Entrada del caso 1' }).fill('8 3');
  await page.getByRole('textbox', { name: 'Salida esperada del caso 1' }).fill('5');
  await page.getByRole('button', { name: 'Agregar caso' }).click();
  await page.getByRole('textbox', { name: 'Entrada del caso 2' }).fill('9 1');
  await page.getByRole('textbox', { name: 'Salida esperada del caso 2' }).fill('8');
  await expect(page.getByText('al menos un caso oculto')).toBeVisible();
  await marcarOculto(page, 1);
  await expect(page.getByText('al menos un caso oculto')).toBeHidden();
  await expect(page.getByText('La pregunta está completa.')).toBeVisible();

  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Todo listo para guardar.')).toBeVisible();
  await expect(page.getByText(nombreAssessment)).toBeVisible();
  await pausa(page, 'TC-090', 'Revisión: dos preguntas completas y el botón Guardar assessment.');

  await page.getByRole('button', { name: 'Guardar assessment' }).click();
  await expect(page.getByRole('heading', { name: 'Assessment creado' })).toBeVisible();
  await pausa(page, 'TC-012', 'El assessment se guardó completo y ofrece asignarlo.');

  await page.getByRole('link', { name: 'Volver al listado' }).click();
  await expect(page.getByRole('link', { name: nombreAssessment })).toBeVisible();
  await pausa(
    page,
    'TC-015',
    'El listado muestra el assessment nuevo, activo y con 2 de 2 preguntas.',
  );

  await page.getByRole('button', { name: `Asignar ${nombreAssessment}`, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Asignar a candidatos' })).toBeVisible();
  await page.locator('#busqueda-candidatos').fill(correoCandidato);
  await page.getByRole('checkbox', { name: correoCandidato }).check();
  await page.getByRole('button', { name: 'Asignar assessment' }).click();
  await expect(
    page.getByText(
      'Assessment asignado. Queda en estado Pendiente para los candidatos seleccionados.',
    ),
  ).toBeVisible();
  await pausa(page, 'TC-024', 'La asignación quedó pendiente para el candidato de esta corrida.');

  await expect(page.getByText('Ya asignado')).toBeVisible();
  await page.getByRole('button', { name: 'Asignar assessment' }).click();
  await expect(page.getByText('Selecciona al menos un candidato.')).toBeVisible();
  await pausa(page, 'TC-025', 'El candidato ya asignado no se puede volver a marcar.');

  await cerrarSesion(page);
  await ingresar(page, correoCandidato, claveCandidato);
  await expect(page.getByRole('heading', { name: nombreAssessment })).toBeVisible();
  await expect(page.getByText('Pendiente')).toBeVisible();
  await pausa(page, 'TC-027', 'El candidato ve solo el assessment que se le asignó.');
  await pausa(page, 'TC-029', 'En el listado no aparece ningún assessment de otra persona.');

  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(page.getByRole('heading', { name: 'Aviso de grabación' })).toBeVisible();
  await page
    .getByRole('checkbox', { name: 'He leído este aviso y autorizo la grabación de mi sesión de evaluación' })
    .check();
  await page.getByRole('button', { name: 'Aceptar e iniciar' }).click();
  await expect(page.getByRole('heading', { name: nombreAssessment })).toBeVisible();
  await expect(page.getByText('Puntaje acumulado: 0')).toBeVisible();
  await expect(page.getByText('Sin responder').first()).toBeVisible();
  await pausa(
    page,
    'TC-030',
    'Al iniciar: puntaje 0, preguntas sin responder y el tiempo completo.',
  );
  await pausa(page, 'TC-032', 'Las dos preguntas figuran Sin responder, con 0 puntos.');
  await expect(page.getByRole('timer')).toBeVisible();
  await pausa(page, 'TC-034', 'El cronómetro muestra el tiempo restante.');
  await pausa(page, 'TC-037', 'El selector de lenguaje ofrece Java y Python.');

  await page.goto('/presentacion');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await expect(page.getByText('En curso')).toBeVisible();
  await pausa(
    page,
    'TC-031',
    'Al volver al listado, el assessment sigue en curso y ofrece Continuar.',
  );
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: '1. Suma' })).toBeVisible();

  await elegirLenguaje(page, 'Python');
  await escribirCodigo(page, '');
  await page.getByRole('button', { name: 'Ejecutar', exact: true }).click();
  await expect(
    page.getByText('Debes escribir una solución antes de ejecutar o enviar.'),
  ).toBeVisible();
  await pausa(page, 'TC-042', 'Sin código, Ejecutar no llama al evaluador.');

  await elegirLenguaje(page, 'Java');
  await escribirCodigo(page, 'esto no es java\n');
  await ejecutarHasta(page, 'Error de compilación');
  await pausa(page, 'TC-039', 'Java con código inválido: error de compilación.');

  await elegirLenguaje(page, 'Python');
  await escribirCodigo(page, DIVISION_CERO);
  await ejecutarHasta(page, 'Fallido');
  await pausa(page, 'TC-040', 'La división por cero queda como caso fallido.');

  await escribirCodigo(page, BUCLE);
  await ejecutarHasta(page, 'Tiempo excedido');
  await pausa(
    page,
    'TC-041',
    'El bucle infinito corta al llegar al límite de 5 segundos por caso.',
  );

  await escribirCodigo(page, AISLAMIENTO);
  await ejecutarHasta(page, 'Fallido');
  await expect(page.locator('app-execution-result')).not.toContainText('escrito');
  await pausa(
    page,
    'TC-049',
    'No puede escribir /archivo.txt: el caso falla y la salida no es «escrito».',
  );

  await escribirCodigo(page, MEMORIA);
  await ejecutarHasta(page, 'Memoria excedida');
  await pausa(
    page,
    'TC-050',
    'Reservar 600 MB supera el límite de Python y muestra memoria excedida.',
  );

  await escribirCodigo(page, SUMA);
  await ejecutarHasta(page, 'Compilación exitosa');
  await expect(page.getByText('Aprobado').first()).toBeVisible();
  await pausa(page, 'TC-038', 'Ejecutar la suma muestra el caso visible 2 3 aprobado.');
  await pausa(page, 'TC-047', 'La salida obtenida coincide con la esperada: 5.');

  await elegirLenguaje(page, 'Java');
  await escribirCodigo(page, 'esto no es java\n');
  await enviarHasta(page, 'Error de compilación');
  await pausa(page, 'TC-046', 'Enviar código Java inválido informa el error de compilación.');

  await elegirLenguaje(page, 'Python');
  await escribirCodigo(page, SUMA_INCORRECTA);
  await enviarHasta(page, 'Puntaje obtenido: 0');
  await pausa(
    page,
    'TC-045',
    'Un envío incorrecto deja la pregunta en 0. El siguiente envío lo reemplaza.',
  );

  await escribirCodigo(page, SUMA);
  await enviarHasta(page, 'Casos ocultos exitosos: 1 de 1');
  await expect(page.getByText('Puntaje obtenido: 20')).toBeVisible();
  await expect(page.getByText('Porcentaje de casos exitosos: 100 %')).toBeVisible();
  await pausa(page, 'TC-043', 'El envío correcto califica la pregunta.');
  await pausa(
    page,
    'TC-044',
    'Los casos ocultos se informan solo como 1 de 1, sin mostrar su entrada.',
  );
  await pausa(page, 'TC-045', 'Este envío reemplazó al anterior: ahora el puntaje es 20.');
  await pausa(page, 'TC-048', '2 de 2 casos sobre 20 puntos: puntaje obtenido 20.');

  await expect(page.getByRole('button', { name: /1\. Suma/ })).toContainText('Respondida');
  await expect(page.getByRole('button', { name: /2\. Resta/ })).toContainText('Sin responder');
  await pausa(page, 'TC-032', 'Suma quedó respondida. Resta sigue sin responder.');

  await page.getByRole('button', { name: 'Finalizar assessment' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toContainText(
    'Tienes 1 pregunta sin responder. Si finalizas ahora, obtendrá puntaje cero.',
  );
  await pausa(page, 'TC-052', 'El diálogo advierte la pregunta sin responder.');
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(page.getByRole('heading', { name: nombreAssessment })).toBeVisible();
  await pausa(page, 'TC-052', 'Cancelar deja el assessment en curso.');

  await page.getByRole('button', { name: 'Finalizar assessment' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Finalizar de todos modos' }).click();
  await expect(page).toHaveURL(/\/resultados$/);
  await expect(
    page.getByRole('heading', { name: new RegExp(`Resultados: ${nombreAssessment}`) }),
  ).toBeVisible();
  await pausa(page, 'TC-051', 'Al confirmar, el assessment finaliza y abre los resultados.');

  await expect(page.getByText('20 / 30')).toBeVisible();
  await expect(page.getByText('Tiempo consumido')).toBeVisible();
  await pausa(page, 'TC-054', 'Resumen: 20 de 30 puntos y el tiempo consumido.');
  await pausa(page, 'TC-055', 'Suma está correcta. Resta, sin responder, no lo está.');
  await expect(page.getByRole('row', { name: /1\. Suma/ })).toContainText('2 / 2');
  await expect(page.getByRole('row', { name: /2\. Resta/ })).toContainText('Sin responder');
  await pausa(page, 'TC-056', 'Detalle por pregunta: estado, casos, porcentaje y puntaje.');

  const urlResultados = page.url();
  await page.goto(urlResultados.replace(/\/resultados$/, ''));
  await expect(page).toHaveURL(/\/resultados$/);
  await expect(
    page.getByRole('heading', { name: new RegExp(`Resultados: ${nombreAssessment}`) }),
  ).toBeVisible();
  await pausa(page, 'TC-033', 'Abrir la evaluación ya finalizada vuelve a los resultados.');
  await pausa(page, 'TC-053', 'La evaluación finalizada no vuelve a la pantalla de resolución.');

  await recorrerR2(page, {
    admin,
    correoCandidato,
    claveCandidato,
    nombreAssessment,
    marca,
  });
});

interface DatosR2 {
  admin: { correo: string; clave: string };
  correoCandidato: string;
  claveCandidato: string;
  nombreAssessment: string;
  marca: number;
}

async function abrirSeccion(page: Page, nombre: 'Candidatos' | 'Resultados' | 'Assessments'): Promise<void> {
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: nombre, exact: true }).click();
  await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeVisible();
}

async function recorrerR2(page: Page, datos: DatosR2): Promise<void> {
  const { admin, correoCandidato, claveCandidato, nombreAssessment, marca } = datos;
  const filaCandidato = () => page.getByRole('row', { name: correoCandidato });

  await cerrarSesion(page);
  await ingresar(page, admin.correo, admin.clave);
  await expect(page).toHaveURL(/\/administracion$/);

  await abrirSeccion(page, 'Candidatos');
  await filaCandidato().scrollIntoViewIfNeeded();
  await expect(filaCandidato()).toContainText(NOMBRE_CANDIDATO);
  await expect(filaCandidato()).toContainText('Activo');
  await expect(filaCandidato().locator('[data-label="Assessments asignados"]')).toHaveText('1');
  await pausa(
    page,
    'TC-069',
    'El listado muestra nombre, correo, estado Activo y la cantidad de assessments asignados.',
  );

  await page.locator('#busqueda').fill(NOMBRE_CANDIDATO);
  await expect(filaCandidato()).toBeVisible();
  await pausa(page, 'TC-070', 'La búsqueda por nombre deja visible al candidato de esta corrida.');

  await page.locator('#busqueda').fill(correoCandidato);
  await expect(filaCandidato()).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await pausa(page, 'TC-070', 'La búsqueda por correo deja solo la fila de ese correo.');

  await page.locator('#busqueda').fill('zeta.sin.cuenta@ejemplo.com');
  await expect(page.getByText('No se encontraron candidatos')).toBeVisible();
  await pausa(page, 'TC-071', 'Ningún candidato coincide: el listado lo dice.');
  await page.locator('#busqueda').fill('');
  await expect(filaCandidato()).toBeVisible();

  const idSuma = await idAssessmentPorNombre(page, nombreAssessment);
  const idCandidato = await idCandidatoPorCorreo(page, correoCandidato);

  await abrirSeccion(page, 'Resultados');
  const filaResultado = () => page.getByRole('row', { name: nombreAssessment });
  await expect(filaResultado()).toContainText(NOMBRE_CANDIDATO);
  await expect(filaResultado()).toContainText('Finalizada');
  await expect(filaResultado()).toContainText('20 / 30');
  await pausa(
    page,
    'TC-075',
    'La fila muestra candidato, assessment, estado Finalizada, puntaje 20/30, tiempo y fecha.',
  );

  await page.locator('#filtro-assessment').selectOption({ label: nombreAssessment });
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(filaResultado()).toBeVisible();
  await pausa(page, 'TC-076', 'El filtro por assessment deja solo el resultado de esta corrida.');
  await page.locator('#filtro-assessment').selectOption({ label: 'Todos' });

  await page.locator('#filtro-candidato').selectOption({ value: idCandidato });
  await expect(filaResultado()).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await pausa(page, 'TC-076', 'El filtro por candidato deja solo sus resultados.');
  await page.locator('#filtro-candidato').selectOption({ label: 'Todos' });

  await filaResultado().getByRole('button', { name: `Ver detalle del resultado de ${NOMBRE_CANDIDATO}` }).click();
  await expect(page.getByRole('heading', { name: 'Detalle del resultado' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Suma/ })).toContainText('Python');
  await expect(page.getByRole('row', { name: /Suma/ })).toContainText('2 / 2');
  await expect(page.getByRole('row', { name: /Suma/ })).toContainText('20 / 20');
  await expect(page.getByRole('row', { name: /Resta/ })).toContainText('Sin envíos');
  await expect(page.getByRole('row', { name: /Resta/ })).toContainText('0 / 10');
  await pausa(page, 'TC-077', 'Por pregunta: lenguaje, casos exitosos y puntaje. Resta no tiene envíos.');

  await page.getByRole('button', { name: 'Ver código de Suma' }).click();
  await expect(page.getByRole('heading', { name: 'Código del envío' })).toBeVisible();
  await expect(page.getByText('Python').first()).toBeVisible();
  await expect(page.getByText('Exitoso').first()).toBeVisible();
  await expect(page.getByText('Oculto').first()).toBeVisible();
  await page.locator('.monaco-editor').waitFor();
  await expect(page.locator('.view-lines')).toContainText('def solution', { timeout: 30_000 });
  await pausa(page, 'TC-079', 'El código calificado se ve con lenguaje, fecha y el resultado de cada caso.');

  await page.getByRole('link', { name: 'Detalle' }).click();
  await expect(page.getByRole('heading', { name: 'Detalle del resultado' })).toBeVisible();
  await page.getByRole('button', { name: 'Ver historial de Suma' }).click();
  await expect(page.getByRole('heading', { name: 'Historial de envíos' })).toBeVisible();
  await expect(page.getByText('Calificado').first()).toBeVisible();
  const puntajes = page.locator('td[data-label="Puntaje"]');
  await expect(puntajes.getByText('20', { exact: true })).toBeVisible();
  await expect(puntajes.getByText('0', { exact: true }).first()).toBeVisible();
  await expect.poll(async () => page.locator('tbody tr').count()).toBeGreaterThan(1);
  await pausa(page, 'TC-080', 'El historial lista los envíos y marca cuál quedó calificado.');

  await page.getByRole('link', { name: 'Detalle' }).click();
  await expect(page.getByRole('button', { name: 'Ver historial de Resta' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Ver código de Resta' })).toBeDisabled();
  await expect(page.getByRole('row', { name: /Resta/ })).toContainText('Sin envíos');
  await pausa(page, 'TC-081', 'Resta no tiene envíos: el detalle lo indica y no deja abrir código ni historial.');

  if (process.env.KATA_SOLO_INICIO === '1') return;

  await recorrerDesdeEdicion(page, {
    admin,
    correoCandidato,
    claveCandidato,
    nombreAssessment,
    marca,
    idSuma,
  });
}

async function descartarBorrador(page: Page): Promise<void> {
  const boton = page.getByRole('button', { name: 'Descartar borrador' });
  if (await boton.isVisible()) await boton.click();
}
