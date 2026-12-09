# Agente de pruebas

El orquestador está en [`SKILL.md`](SKILL.md). Se queda en el hilo principal y reparte el trabajo. Quien recibe una fase no crea otros agentes. La grabación de pantalla no se delega: la hace el hilo principal.

Cada escenario del YAML es un caso. No se inventan criterios.

## Cómo se construyó

1. Las historias en [`historias-de-usuario.yaml`](../../requerimientos/historias-de-usuario/historias-de-usuario.yaml) son la fuente. Cada escenario se copia tal cual, en una sola celda Gherkin.
2. [`kata-analista.md`](kata-analista.md) redacta Pre-Condiciones, Datos y Resultado Esperado. No reescribe el Gherkin ni agrega comportamientos que el escenario no dice.
3. [`generar_excel.py`](generar_excel.py) comprueba el archivo de casos y escribe un libro por historia, más el libro de cobertura.
4. [`kata-automatizacion.md`](kata-automatizacion.md) mantiene el recorrido de pantalla en [`../automatizacion/`](../automatizacion/): la evidencia, la toma del tiempo y la demo son comandos distintos.
5. [`kata-evidencia.md`](kata-evidencia.md) une las tomas, pone sobre el Dock el pie `TC-NNN · escenario` hasta el caso siguiente, y saca las capturas de los libros. El pie se agrega después de grabar, porque la grabación toma toda la pantalla.
6. [`kata-revisor.md`](kata-revisor.md) revisa, sin editar, que cada escenario tenga caso, que un resultado Aprobado o Fallido tenga evidencia, y que no haya credenciales.

Hay dos paradas obligatorias. En la primera se aprueban los casos de diseño. En la segunda se revisan los resultados. Nadie las aprueba solo.

Release 3 sigue sin diseño. Esos escenarios aparecen como pendientes y no tienen libro.

## Qué no está en el repositorio

`casos.json` es el archivo de trabajo del que salen los libros. No se publica porque nombra la cuenta del administrador usada en la campaña. Las fotos sueltas tampoco: quedan dentro de los libros.

## Cómo regenerar los libros

Desde la raíz de este repositorio, con el archivo de casos a mano:

```bash
python3 -m venv .venv
.venv/bin/pip install -r pruebas/agente/requirements.txt
.venv/bin/python pruebas/agente/generar_excel.py validar --casos ruta/casos.json
.venv/bin/python pruebas/agente/generar_excel.py excel --casos ruta/casos.json
```

Sin `--casos`, el generador busca `../tools/kata-qa/casos.json`.
