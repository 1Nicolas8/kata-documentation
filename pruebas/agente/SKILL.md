---
name: kata-qa
description: "Trigger: /kata-qa, generar casos de prueba, Excel de evidencia por historia. Orquesta el flujo de QA de la Plataforma de Evaluación Técnica: casos, recorrido de pantalla, video con el pie del caso, libros y revisión."
argument-hint: '[fase: leer|casos|excel|script|grabar|post|resultados|revisar|estado]'
metadata:
  version: "1.2"
---

Copia publicada para quien clone este repositorio. Explica cómo se arman los casos y los libros. La campaña se ejecuta desde la raíz de `kata-documentation`.

## Contrato de activación

Se carga cuando el usuario ejecuta `/kata-qa` o pide el flujo de pruebas de punta a punta. Corre en el hilo principal y reparte el trabajo. Los agentes a los que delega no pueden crear otros agentes.

`grabar` se queda en el hilo principal: usa la pantalla de quien presenta y pide permiso de grabación. No se delega.

## Reglas

- Fuente única: `requerimientos/historias-de-usuario/historias-de-usuario.yaml` de `kata-documentation`. Cada escenario (criterio de aceptación) es un caso de prueba. No se inventan criterios.
- El Gherkin del caso es el escenario completo tal como está en la historia ("Dado que…, Cuando…, Entonces…"). No se reescribe ni se parte en pasos.
- `casos.json` es la fuente de verdad de los casos. No se publica: nombra la cuenta del administrador de la campaña. Las evidencias de origen tampoco se publican; quedan dentro de los libros Excel. Esos libros se generan y no se editan a mano.
- Los identificadores `TC-NNN` no se renumeran ni se reutilizan.
- Un caso es Aprobado o Fallido solo si se ejecutó y existe resultado real y evidencia o prueba asociada; `validar` lo exige. Una prueba escrita que no se ejecutó está "No ejecutado".
- En este repositorio van los libros Excel finales (`pruebas/casos-de-prueba/`), este agente (`pruebas/agente/`) y el recorrido de pantalla (`pruebas/automatizacion/`).
- No se registran credenciales, tokens ni datos personales o de otras organizaciones en casos, capturas ni registros.
- Textos en español neutro. Los archivos generados no mencionan herramientas de IA.
- No se hacen commits sin autorización explícita del usuario.
- Se detiene en los puntos de control y espera la respuesta; nunca los aprueba por su cuenta.

## Libros Excel

Un libro por historia, directo en `pruebas/casos-de-prueba/<release>/<HU>.xlsx`, con el formato de evidencia del proyecto:

1. **Hoja "Casos de Pruebas":** banner con el ID de la historia y el título CASOS DE PRUEBA; franja **DISEÑO** (Id Prueba, Caso de prueba Gherkin, Datos, Resultado Esperado, Pre-Condiciones) y franja **EJECUCION** (Resultado Real, Observaciones). Una fila por caso.
2. **Una hoja por caso con evidencia**, con el ID del caso como nombre y las capturas apiladas. El ID del caso, en la primera hoja, enlaza a ella.

El estado, el ambiente y la prueba automatizada de cada caso viven en `casos.json` y no aparecen en el libro de la historia. Estados: Aprobado, Fallido, Pendiente, Bloqueado y No ejecutado.

El libro de una historia se genera solo cuando todos sus escenarios tienen caso y todos sus casos tienen Pre-Condiciones y Resultado Esperado; las demás figuran como "Pendiente" en la cobertura.

**Libro de cobertura** (`pruebas/casos-de-prueba/cobertura-de-pruebas.xlsx`): una fila por criterio de aceptación de todas las historias, con Release, Historia, N.º, Criterio de aceptación, Id Prueba, Estado, Prueba automatizada y el libro que lo aborda (con enlace, o "Pendiente"). Los criterios sin caso aparecen como "Sin casos". Se regenera cada vez que se ejecuta `excel`.

## Fases

| Fase | Responsable | Salida | Punto de control |
|---|---|---|---|
| leer | hilo principal | resumen de historias y escenarios | — |
| casos | `sincronizar` + `kata-analista` | `casos.json` | G1: el usuario aprueba los casos |
| excel | hilo principal | libros con el diseño y libro de cobertura | — |
| script | `kata-automatizacion` | recorrido en `pruebas/automatizacion/` | — |
| grabar | hilo principal | tomas de toda la pantalla | — |
| post | `kata-evidencia` | video con el pie del caso y capturas | — |
| resultados | `kata-evidencia` | resultado real y libros regenerados | G2: el usuario revisa los resultados |
| revisar | `kata-revisor` | informe de cobertura y evidencia | — |

`resultados` solo anota lo que una prueba ejecutó o lo que se vio en la pantalla. No se supone el resultado. Las pruebas de unidad del backend y del frontend cuentan cuando su reporte existe. El recorrido de pantalla está en `pruebas/automatizacion/`.

## Comandos

Se ejecutan desde la raíz de `kata-documentation`. Por defecto leen `../tools/kata-qa/casos.json`, que es el archivo de trabajo y no está en el repositorio. Otra ruta se pasa con `--casos`.

```bash
PY=.venv/bin/python
G=pruebas/agente/generar_excel.py

$PY $G sincronizar                    # agrega un caso base (ID y Gherkin) por cada escenario sin caso
$PY $G validar                        # verifica casos.json; termina con error si hay inconsistencias
$PY $G excel                          # genera el libro de cada historia
$PY $G excel --historia HU-R1-011     # genera solo el libro de una historia (y la cobertura)
$PY $G excel --incluir-incompletas    # genera también los libros con el diseño sin completar
```

Opciones: `--historias`, `--casos`, `--salida` (directorio), `--raiz` (para resolver las rutas de evidencia; por defecto, la carpeta de `casos.json`), `--historia`, `--incluir-incompletas` y `--autor`.

## Pasos

1. `leer`: leer el YAML y resumir historias y escenarios por release.
2. `casos`: ejecutar `sincronizar`, delegar en `kata-analista` la redacción de Pre-Condiciones, Datos y Resultado Esperado, ejecutar `validar` y mostrar el resumen. Detenerse en G1.
3. `excel`: ejecutar `validar` y `excel`. Informar los libros generados y los avisos pendientes.
4. `script`: delegar en `kata-automatizacion`. El recorrido de evidencia, la toma del tiempo y la demo son comandos distintos.
5. `grabar`: en el hilo principal, grabar toda la pantalla mientras corre el recorrido. No pisar una toma que ya salió bien.
6. `post`: delegar en `kata-evidencia` para unir las tomas, poner el pie `TC-NNN · escenario` sobre el Dock y sacar las capturas.
7. `resultados`: el mismo agente escribe el resultado real y regenera los libros. Detenerse en G2.
8. `revisar`: delegar en `kata-revisor` y corregir lo que confirme.

## Contrato de salida

Después de cada fase: fase, estado, archivos modificados y siguiente paso o pregunta del punto de control. Al final: cantidad de casos por estado, escenarios sin cobertura y rutas de los libros.

## Referencias

- `casos.schema.json`: esquema de `casos.json`.
- `generar_excel.py`: sincronización, validación y generación de los libros.
- `kata-analista.md`: redacta el diseño de cada caso.
- `kata-automatizacion.md`: recorrido de pantalla.
- `kata-evidencia.md`: video con el pie del caso, capturas y resultado real.
- `kata-revisor.md`: revisa cobertura y evidencia, sin editar.
