#!/usr/bin/env python3
"""Casos de prueba y libros Excel de evidencia: un libro por historia de usuario.

Subcomandos:
  sincronizar  Agrega a casos.json un caso base (ID y Gherkin) por cada escenario sin caso.
               Nunca renumera ni borra casos existentes.
  validar      Verifica casos.json contra las historias y las reglas de evidencia.
  excel        Genera un libro por historia con el diseño completo (hoja "Casos de Pruebas" y
               una hoja de evidencia por caso con archivos) y el libro de cobertura de todas.

Se ejecuta desde la raíz de kata-documentation:
  .venv/bin/python pruebas/agente/generar_excel.py <subcomando> [opciones]

Los libros se escriben en pruebas/casos-de-prueba. casos.json no se publica porque nombra
la cuenta del administrador. Por defecto se lee ../tools/kata-qa/casos.json; otra ruta va en --casos.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import zipfile
from pathlib import Path
from posixpath import normpath
from xml.etree import ElementTree as ET

import yaml
from openpyxl import Workbook
from openpyxl.drawing.image import Image
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.hyperlink import Hyperlink

RUTA_HISTORIAS = Path("requerimientos/historias-de-usuario/historias-de-usuario.yaml")
RUTA_CASOS = Path("../tools/kata-qa/casos.json")
DIR_SALIDA = Path("pruebas/casos-de-prueba")

ESTADOS = ("APROBADO", "FALLIDO", "PENDIENTE", "BLOQUEADO", "NO_EJECUTADO")
ESTADOS_CON_EVIDENCIA = {"APROBADO", "FALLIDO"}
EXTENSIONES_IMAGEN = {".png", ".jpg", ".jpeg"}

HOJA_CASOS = "Casos de Pruebas"
COLUMNAS = [
    ("Id Prueba", 14.3),
    ("Caso de prueba Gherkin", 72.7),
    ("Datos", 40.0),
    ("Resultado Esperado", 59.5),
    ("Pre-Condiciones", 42.7),
    ("Resultado Real", 41.8),
    ("Observaciones", 40.0),
]
COLUMNAS_DISENO = 5  # Id, Gherkin, Datos, Resultado Esperado, Pre-Condiciones

LADO = Side(style="thin", color="000000")
BORDE = Border(left=LADO, right=LADO, top=LADO, bottom=LADO)
RELLENO_FRANJA_DISENO = PatternFill("solid", fgColor="FFE699")
RELLENO_FRANJA_EJECUCION = PatternFill("solid", fgColor="92D050")
RELLENO_ENCABEZADO_DISENO = PatternFill("solid", fgColor="FFFFCC")
RELLENO_ENCABEZADO_EJECUCION = PatternFill("solid", fgColor="E2EFDA")
RELLENO_RESULTADO_REAL = PatternFill("solid", fgColor="C6E0B4")
ANCHO_IMAGEN_PX = 1000


def clave(historia: str, escenario: str) -> tuple[str, str]:
    return (historia, escenario)


def cargar_escenarios(ruta: Path) -> list[dict]:
    documento = yaml.safe_load(ruta.read_text(encoding="utf-8"))
    escenarios: list[dict] = []
    for release in documento["releases"]:
        for grupo in release["groups"]:
            for historia in grupo["stories"]:
                nombres: set[str] = set()
                for numero, escenario in enumerate(historia["scenarios"], start=1):
                    if escenario["name"] in nombres:
                        sys.exit(f"Escenario repetido en {historia['id']}: {escenario['name']}")
                    nombres.add(escenario["name"])
                    gherkin = ", ".join(
                        parte.strip() for parte in (escenario["given"], escenario["when"], escenario["then"])
                    )
                    escenarios.append(
                        {
                            "release": release["id"],
                            "historia": historia["id"],
                            "numero": numero,
                            "nombre": escenario["name"],
                            "gherkin": gherkin,
                        }
                    )
    return escenarios


def cargar_casos(ruta: Path) -> dict:
    if not ruta.exists():
        return {"version": 1, "ambiente": "local", "casos": []}
    return json.loads(ruta.read_text(encoding="utf-8"))


def guardar_casos(ruta: Path, datos: dict) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(datos, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def caso_base(identificador: str, escenario: dict, ambiente: str) -> dict:
    return {
        "id": identificador,
        "release": escenario["release"],
        "historia": escenario["historia"],
        "numeroEscenario": escenario["numero"],
        "escenario": escenario["nombre"],
        "gherkin": escenario["gherkin"],
        "precondiciones": "",
        "datos": "",
        "esperado": "",
        "resultado": {
            "estado": "NO_EJECUTADO",
            "real": "",
            "observaciones": "",
            "ambiente": ambiente,
            "evidencia": [],
            "prueba": {"archivo": "", "nombre": ""},
        },
    }


def siguiente_numero(casos: list[dict]) -> int:
    numeros = [int(c["id"].split("-")[1]) for c in casos if c["id"].startswith("TC-")]
    return max(numeros, default=0) + 1


def agrupar_por_clave(casos: list[dict]) -> dict[tuple[str, str], list[dict]]:
    agrupados: dict[tuple[str, str], list[dict]] = {}
    for caso in casos:
        agrupados.setdefault(clave(caso["historia"], caso["escenario"]), []).append(caso)
    return agrupados


def sincronizar(args: argparse.Namespace) -> int:
    escenarios = cargar_escenarios(args.historias)
    datos = cargar_casos(args.casos)
    por_clave = agrupar_por_clave(datos["casos"])
    numero = siguiente_numero(datos["casos"])
    agregados = 0
    for escenario in escenarios:
        existentes = por_clave.get(clave(escenario["historia"], escenario["nombre"]), [])
        if existentes:
            for existente in existentes:
                existente["release"] = escenario["release"]
                existente["numeroEscenario"] = escenario["numero"]
                existente["gherkin"] = escenario["gherkin"]
            continue
        datos["casos"].append(caso_base(f"TC-{numero:03d}", escenario, datos.get("ambiente", "local")))
        numero += 1
        agregados += 1
    guardar_casos(args.casos, datos)
    print(f"Casos agregados: {agregados}. Total: {len(datos['casos'])}. Archivo: {args.casos}")
    return 0


def validar_datos(escenarios: list[dict], datos: dict, raiz: Path) -> tuple[list[str], list[str]]:
    errores: list[str] = []
    advertencias: list[str] = []
    claves_escenarios = {clave(e["historia"], e["nombre"]) for e in escenarios}
    vistos: set[str] = set()
    cubiertos: set[tuple[str, str]] = set()
    sin_diseno: list[str] = []
    for caso in datos["casos"]:
        identificador = caso["id"]
        if identificador in vistos:
            errores.append(f"{identificador}: identificador repetido")
        vistos.add(identificador)
        resultado = caso.get("resultado", {})
        estado = resultado.get("estado", "")
        if estado not in ESTADOS:
            errores.append(f"{identificador}: estado inválido '{estado}'")
        k = clave(caso["historia"], caso["escenario"])
        if k not in claves_escenarios:
            errores.append(
                f"{identificador}: el escenario '{caso['escenario']}' de {caso['historia']} no existe en las historias"
            )
        else:
            cubiertos.add(k)
        if estado in ESTADOS_CON_EVIDENCIA:
            if not resultado.get("real", "").strip():
                errores.append(f"{identificador}: estado {estado} sin resultado real")
            tiene_prueba = bool(resultado.get("prueba", {}).get("archivo"))
            if not (resultado.get("evidencia") or tiene_prueba):
                errores.append(f"{identificador}: estado {estado} sin evidencia ni prueba asociada")
        for item in resultado.get("evidencia", []):
            if not (raiz / item["archivo"]).is_file():
                errores.append(f"{identificador}: no existe el archivo de evidencia {item['archivo']}")
        if not (caso.get("precondiciones", "").strip() and caso.get("esperado", "").strip()):
            sin_diseno.append(identificador)
    for escenario in escenarios:
        if clave(escenario["historia"], escenario["nombre"]) not in cubiertos:
            advertencias.append(f"{escenario['historia']} · {escenario['nombre']}: sin casos")
    if sin_diseno:
        muestra = ", ".join(sin_diseno[:5]) + ("…" if len(sin_diseno) > 5 else "")
        advertencias.append(f"{len(sin_diseno)} casos sin Pre-Condiciones o Resultado Esperado ({muestra})")
    return errores, advertencias


def validar(args: argparse.Namespace) -> int:
    escenarios = cargar_escenarios(args.historias)
    datos = cargar_casos(args.casos)
    errores, advertencias = validar_datos(escenarios, datos, args.raiz)
    for linea in errores:
        print(f"ERROR   {linea}")
    for linea in advertencias:
        print(f"AVISO   {linea}")
    print(
        f"Escenarios: {len(escenarios)} · Casos: {len(datos['casos'])} · "
        f"Errores: {len(errores)} · Avisos: {len(advertencias)}"
    )
    return 1 if errores else 0


def borde_rango(hoja, rango: str) -> None:
    for fila in hoja[rango]:
        for celda in fila:
            celda.border = BORDE


def altura_fila(caso: dict) -> float:
    valores = [
        (caso["gherkin"], COLUMNAS[1][1]),
        (caso.get("datos", ""), COLUMNAS[2][1]),
        (caso.get("esperado", ""), COLUMNAS[3][1]),
        (caso.get("precondiciones", ""), COLUMNAS[4][1]),
        (caso["resultado"].get("real", ""), COLUMNAS[5][1]),
        (caso["resultado"].get("observaciones", ""), COLUMNAS[6][1]),
    ]
    lineas = 1
    for texto, ancho in valores:
        por_linea = max(int(ancho * 0.9), 1)
        total = sum(max(1, math.ceil(len(parrafo) / por_linea)) for parrafo in texto.split("\n"))
        lineas = max(lineas, total)
    return max(60.0, lineas * 16.5 + 12)


def hoja_casos(libro: Workbook, historia: str, casos: list[dict], con_evidencia: set[str]) -> None:
    hoja = libro.active
    hoja.title = HOJA_CASOS
    for indice, (_, ancho) in enumerate(COLUMNAS, start=1):
        hoja.column_dimensions[get_column_letter(indice)].width = ancho
    ultima = get_column_letter(len(COLUMNAS))

    hoja.merge_cells("A2:B2")
    hoja["A2"] = historia
    hoja["A2"].font = Font(name="Arial", size=12, bold=True)
    hoja.merge_cells(f"C2:{ultima}2")
    hoja["C2"] = "CASOS DE PRUEBA"
    hoja["C2"].font = Font(name="Arial", size=12, bold=True)
    for coordenada in ("A2", "C2"):
        hoja[coordenada].alignment = Alignment(horizontal="center", vertical="center")
    borde_rango(hoja, f"A2:{ultima}2")
    hoja.row_dimensions[2].height = 53.25

    hoja.merge_cells(f"A3:{get_column_letter(COLUMNAS_DISENO)}3")
    hoja["A3"] = "DISEÑO"
    hoja.merge_cells(f"{get_column_letter(COLUMNAS_DISENO + 1)}3:{ultima}3")
    hoja[f"{get_column_letter(COLUMNAS_DISENO + 1)}3"] = "EJECUCION"
    for indice in range(1, len(COLUMNAS) + 1):
        celda = hoja.cell(row=3, column=indice)
        celda.fill = RELLENO_FRANJA_DISENO if indice <= COLUMNAS_DISENO else RELLENO_FRANJA_EJECUCION
        celda.font = Font(name="Arial", size=10, bold=True)
        celda.alignment = Alignment(horizontal="center", vertical="center")
        celda.border = BORDE

    for indice, (titulo, _) in enumerate(COLUMNAS, start=1):
        celda = hoja.cell(row=4, column=indice, value=titulo)
        celda.fill = RELLENO_ENCABEZADO_DISENO if indice <= COLUMNAS_DISENO else RELLENO_ENCABEZADO_EJECUCION
        celda.font = Font(name="Arial", size=10, bold=True)
        celda.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        celda.border = BORDE
    hoja.row_dimensions[4].height = 54

    for fila, caso in enumerate(casos, start=5):
        resultado = caso["resultado"]
        valores = [
            caso["id"],
            caso["gherkin"],
            caso.get("datos", ""),
            caso.get("esperado", ""),
            caso.get("precondiciones", ""),
            resultado.get("real", ""),
            resultado.get("observaciones", ""),
        ]
        for indice, valor in enumerate(valores, start=1):
            celda = hoja.cell(row=fila, column=indice, value=valor or None)
            celda.font = Font(name="Arial", size=12)
            celda.alignment = Alignment(vertical="center", wrap_text=indice > 1)
            celda.border = BORDE
        hoja.cell(row=fila, column=6).fill = RELLENO_RESULTADO_REAL
        if caso["id"] in con_evidencia:
            celda = hoja.cell(row=fila, column=1)
            celda.hyperlink = Hyperlink(ref=celda.coordinate, location=f"'{caso['id']}'!A1")
            celda.font = Font(name="Arial", size=12, color="0563C1", underline="single")
        hoja.row_dimensions[fila].height = altura_fila(caso)

    hoja.page_setup.orientation = "landscape"
    hoja.page_setup.fitToWidth = 1
    hoja.page_setup.fitToHeight = 0
    hoja.sheet_properties.pageSetUpPr.fitToPage = True
    hoja.print_title_rows = "2:4"


def hoja_evidencia(libro: Workbook, caso: dict, raiz: Path) -> None:
    hoja = libro.create_sheet(caso["id"])
    hoja.column_dimensions["A"].width = 3
    hoja.column_dimensions["B"].width = 150
    hoja.page_setup.orientation = "landscape"
    hoja.page_setup.fitToWidth = 1
    hoja.page_setup.fitToHeight = 0
    hoja.sheet_properties.pageSetUpPr.fitToPage = True
    fila = 1
    for item in caso["resultado"]["evidencia"]:
        titulo = item.get("descripcion") or item["archivo"]
        hoja.cell(row=fila, column=2, value=titulo).font = Font(name="Arial", size=11, bold=True)
        fila += 1
        ruta = raiz / item["archivo"]
        if ruta.suffix.lower() in EXTENSIONES_IMAGEN:
            imagen = Image(str(ruta))
            escala = min(1.0, ANCHO_IMAGEN_PX / imagen.width)
            imagen.width = int(imagen.width * escala)
            imagen.height = int(imagen.height * escala)
            hoja.add_image(imagen, f"B{fila}")
            fila += math.ceil(imagen.height / 20) + 2
        else:
            celda = hoja.cell(row=fila, column=2, value=item["archivo"])
            celda.hyperlink = item["archivo"]
            celda.font = Font(name="Arial", size=11, color="0563C1", underline="single")
            fila += 2


def historias_completas(escenarios: list[dict], por_historia: dict[str, list[dict]]) -> set[str]:
    """Historias cuyos escenarios tienen caso y cuyos casos tienen Pre-Condiciones y Resultado Esperado."""
    escenarios_por_historia: dict[str, set[str]] = {}
    for escenario in escenarios:
        escenarios_por_historia.setdefault(escenario["historia"], set()).add(escenario["nombre"])
    completas: set[str] = set()
    for historia, nombres in escenarios_por_historia.items():
        casos = por_historia.get(historia, [])
        cubiertos = {c["escenario"] for c in casos}
        diseno = all(c.get("precondiciones", "").strip() and c.get("esperado", "").strip() for c in casos)
        if casos and nombres <= cubiertos and diseno:
            completas.add(historia)
    return completas


COLUMNAS_COBERTURA = [
    ("Release", 10.0),
    ("Historia", 14.0),
    ("N.º", 6.0),
    ("Criterio de aceptación", 48.0),
    ("Id Prueba", 14.0),
    ("Estado", 16.0),
    ("Prueba automatizada", 46.0),
    ("Libro de pruebas", 30.0),
]
ETIQUETA_ESTADO = {
    "APROBADO": "Aprobado",
    "FALLIDO": "Fallido",
    "PENDIENTE": "Pendiente",
    "BLOQUEADO": "Bloqueado",
    "NO_EJECUTADO": "No ejecutado",
}
COLOR_ESTADO = {
    "APROBADO": "C6EFCE",
    "FALLIDO": "FFC7CE",
    "BLOQUEADO": "FCE4D6",
    "PENDIENTE": "FFF2CC",
    "NO_EJECUTADO": "EDEDED",
    "SIN_CASOS": "FFC7CE",
}


def libro_cobertura(escenarios: list[dict], datos: dict, salida: Path) -> Path:
    libro = Workbook()
    hoja = libro.active
    hoja.title = "Cobertura"
    for indice, (_, ancho) in enumerate(COLUMNAS_COBERTURA, start=1):
        hoja.column_dimensions[get_column_letter(indice)].width = ancho
    ultima = get_column_letter(len(COLUMNAS_COBERTURA))
    hoja.merge_cells(f"A2:{ultima}2")
    hoja["A2"] = "COBERTURA DE PRUEBAS"
    hoja["A2"].font = Font(name="Arial", size=12, bold=True)
    hoja["A2"].alignment = Alignment(horizontal="center", vertical="center")
    borde_rango(hoja, f"A2:{ultima}2")
    hoja.row_dimensions[2].height = 40
    for indice, (titulo, _) in enumerate(COLUMNAS_COBERTURA, start=1):
        celda = hoja.cell(row=3, column=indice, value=titulo)
        celda.fill = RELLENO_ENCABEZADO_DISENO
        celda.font = Font(name="Arial", size=10, bold=True)
        celda.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        celda.border = BORDE
    hoja.row_dimensions[3].height = 32
    por_clave = agrupar_por_clave(datos["casos"])
    fila = 4
    for escenario in escenarios:
        casos = sorted(por_clave.get(clave(escenario["historia"], escenario["nombre"]), []), key=lambda c: c["id"])
        relativo = f"{escenario['release']}/{escenario['historia']}/{escenario['historia']}.xlsx"
        hay_libro = (salida / relativo).is_file()
        for caso in casos or [None]:
            if caso:
                estado = caso["resultado"]["estado"]
                prueba = caso["resultado"].get("prueba", {})
                texto_prueba = f"{prueba['archivo']} :: {prueba['nombre']}" if prueba.get("archivo") else "—"
                identificador, etiqueta = caso["id"], ETIQUETA_ESTADO[estado]
            else:
                estado, identificador, etiqueta, texto_prueba = "SIN_CASOS", "—", "Sin casos", "—"
            valores = [
                escenario["release"],
                escenario["historia"],
                escenario["numero"],
                escenario["nombre"],
                identificador,
                etiqueta,
                texto_prueba,
                f"{escenario['historia']}.xlsx" if hay_libro else "Pendiente",
            ]
            for indice, valor in enumerate(valores, start=1):
                celda = hoja.cell(row=fila, column=indice, value=valor)
                celda.font = Font(name="Arial", size=10)
                celda.alignment = Alignment(
                    vertical="center", wrap_text=indice in (4, 7), horizontal="center" if indice in (1, 3, 5, 6) else None
                )
                celda.border = BORDE
            hoja.cell(row=fila, column=6).fill = PatternFill("solid", fgColor=COLOR_ESTADO[estado])
            if hay_libro:
                celda = hoja.cell(row=fila, column=len(COLUMNAS_COBERTURA))
                celda.hyperlink = relativo
                celda.font = Font(name="Arial", size=10, color="0563C1", underline="single")
            fila += 1
    hoja.freeze_panes = "A4"
    hoja.auto_filter.ref = f"A3:{ultima}{fila - 1}"
    hoja.page_setup.orientation = "landscape"
    hoja.page_setup.fitToWidth = 1
    hoja.page_setup.fitToHeight = 0
    hoja.sheet_properties.pageSetUpPr.fitToPage = True
    hoja.print_title_rows = "2:3"
    libro.properties.creator = ""
    libro.properties.lastModifiedBy = ""
    destino = salida / "cobertura-de-pruebas.xlsx"
    destino.parent.mkdir(parents=True, exist_ok=True)
    libro.save(destino)
    return destino


EMU = 9525
NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS_DOC_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def _texto_xml(texto: str) -> str:
    return (
        texto.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def _forma_marca(identificador: int, x: int, y: int, ancho: int, alto: int) -> str:
    return f"""<absoluteAnchor><pos x="{x}" y="{y}"/><ext cx="{ancho}" cy="{alto}"/><sp macro="" textlink=""><nvSpPr><cNvPr id="{identificador}" name="Marca {identificador}"/><cNvSpPr/></nvSpPr><spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{ancho}" cy="{alto}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="28575"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:ln></spPr><txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="es-MX" sz="1100"/></a:p></txBody></sp><clientData/></absoluteAnchor>"""


def _forma_nota(identificador: int, x: int, y: int, ancho: int, alto: int, texto: str) -> str:
    return f"""<absoluteAnchor><pos x="{x}" y="{y}"/><ext cx="{ancho}" cy="{alto}"/><sp macro="" textlink=""><nvSpPr><cNvPr id="{identificador}" name="Nota {identificador}"/><cNvSpPr txBox="1"/></nvSpPr><spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{ancho}" cy="{alto}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:ln></spPr><txBody><a:bodyPr vertOverflow="clip" horzOverflow="clip" wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="es-MX" sz="1100" dirty="0"/><a:t>{_texto_xml(texto)}</a:t></a:r></a:p></txBody></sp><clientData/></absoluteAnchor>"""


def _forma_conector(identificador: int, x: int, y: int, ancho: int, alto: int, voltear_v: bool) -> str:
    giro = ' flipH="1" flipV="1"' if voltear_v else ' flipH="1"'
    return f"""<absoluteAnchor><pos x="{x}" y="{y}"/><ext cx="{ancho}" cy="{alto}"/><cxnSp macro=""><nvCxnSpPr><cNvPr id="{identificador}" name="Conector {identificador}"/><cNvCxnSpPr/></nvCxnSpPr><spPr><a:xfrm{giro}><a:off x="{x}" y="{y}"/><a:ext cx="{ancho}" cy="{alto}"/></a:xfrm><a:prstGeom prst="straightConnector1"><a:avLst/></a:prstGeom><a:ln w="19050"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:tailEnd type="triangle"/></a:ln></spPr></cxnSp><clientData/></absoluteAnchor>"""


def _origen_imagen(xml_hoja: str, columna: int, fila: int) -> tuple[int, int]:
    """Esquina de la captura en la hoja, en EMU. La columna y la fila vienen en base 0."""
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    hoja = ET.fromstring(xml_hoja)
    formato = hoja.find(f"{ns}sheetFormatPr")
    alto_defecto = float(formato.attrib.get("defaultRowHeight", "15")) if formato is not None else 15.0
    anchos: dict[int, float] = {}
    cols = hoja.find(f"{ns}cols")
    if cols is not None:
        for col_el in cols:
            ancho = float(col_el.attrib["width"])
            for indice in range(int(col_el.attrib["min"]), int(col_el.attrib["max"]) + 1):
                anchos[indice] = ancho
    pixeles = 0
    for indice in range(1, columna + 1):
        ancho = anchos.get(indice, 8.43)
        pixeles += int(((256 * ancho + int(128 / 7)) / 256) * 7)
    puntos = 0.0
    alturas: dict[int, float] = {}
    for fila_el in hoja.findall(f"{ns}sheetData/{ns}row"):
        if "ht" in fila_el.attrib:
            alturas[int(fila_el.attrib["r"])] = float(fila_el.attrib["ht"])
    for excel_fila in range(1, fila + 1):
        puntos += alturas.get(excel_fila, alto_defecto)
    return pixeles * EMU, int(round(puntos * 12700))


def anotar_marcas(destino: Path, casos: list[dict], raiz: Path) -> None:
    """Dibuja, sobre cada captura con marca, el recuadro rojo, la nota y la flecha de la referencia."""
    from PIL import Image as ImagenPillow

    por_id = {caso["id"]: caso for caso in casos}
    cambios: dict[str, bytes] = {}
    with zipfile.ZipFile(destino) as libro:
        hojas = ET.fromstring(libro.read("xl/workbook.xml"))
        relaciones = ET.fromstring(libro.read("xl/_rels/workbook.xml.rels"))
        destino_por_id = {
            rel.attrib["Id"]: rel.attrib["Target"]
            for rel in relaciones
        }
        for hoja in hojas.findall(f"{{{NS_MAIN}}}sheets/{{{NS_MAIN}}}sheet"):
            nombre = hoja.attrib["name"]
            caso = por_id.get(nombre)
            if caso is None:
                continue
            imagenes = [
                item for item in caso["resultado"].get("evidencia", [])
                if Path(item["archivo"]).suffix.lower() in EXTENSIONES_IMAGEN
            ]
            if not any(item.get("marca") for item in imagenes):
                continue
            rid = hoja.attrib[f"{{{NS_DOC_REL}}}id"]
            ruta_hoja = "xl/" + destino_por_id[rid].lstrip("/")
            if ruta_hoja.startswith("xl/xl/"):
                ruta_hoja = ruta_hoja[3:]
            rel_hoja = str(Path(ruta_hoja).parent / "_rels" / (Path(ruta_hoja).name + ".rels"))
            if rel_hoja not in libro.namelist():
                continue
            rels_hoja = ET.fromstring(libro.read(rel_hoja))
            dibujo = None
            for rel in rels_hoja:
                if rel.attrib["Type"].endswith("/drawing"):
                    destino_dibujo = rel.attrib["Target"]
                    if destino_dibujo.startswith("/"):
                        dibujo = destino_dibujo.lstrip("/")
                    else:
                        dibujo = normpath((Path(ruta_hoja).parent / destino_dibujo).as_posix())
                    break
            if not dibujo or dibujo not in libro.namelist():
                continue
            xml = libro.read(dibujo).decode()
            xml_hoja = libro.read(ruta_hoja).decode()
            anclas = re_anclas(xml)
            if len(anclas) < len(imagenes):
                continue
            piezas: list[str] = []
            siguiente = 100
            for item, ancla in zip(imagenes, anclas):
                if not item.get("marca"):
                    continue
                marca = item["marca"]
                ruta = raiz / item["archivo"]
                with ImagenPillow.open(ruta) as imagen:
                    ancho_origen = imagen.width
                cx = ancla["cx"]
                cy = ancla["cy"]
                if ancho_origen <= 0:
                    continue
                factor = cx / ancho_origen

                def a_emu(pixeles: float) -> int:
                    return max(0, int(round(pixeles * factor)))

                x = a_emu(marca["x"])
                y = a_emu(marca["y"])
                ancho = max(EMU, a_emu(marca["ancho"]))
                alto = max(EMU, a_emu(marca["alto"]))
                if x + ancho > cx:
                    ancho = max(EMU, cx - x)
                if y + alto > cy:
                    alto = max(EMU, cy - y)
                origen_x, origen_y = _origen_imagen(xml_hoja, ancla["col"], ancla["row"])
                nota = (item.get("descripcion") or "").strip()
                lineas = max(2, math.ceil(len(nota) / 46))
                nota_ancho = 400 * EMU
                nota_alto = max(86, 24 * lineas + 28) * EMU
                nota_x = cx + 16 * EMU
                nota_y = y
                if nota_y + nota_alto > cy and cy > nota_alto:
                    nota_y = cy - nota_alto
                piezas.append(_forma_marca(siguiente, origen_x + x, origen_y + y, ancho, alto))
                siguiente += 1
                piezas.append(_forma_nota(siguiente, origen_x + nota_x, origen_y + nota_y, nota_ancho, nota_alto, nota))
                siguiente += 1
                x1 = origen_x + x + ancho
                y1 = origen_y + y + alto // 2
                x2 = origen_x + nota_x
                y2 = origen_y + nota_y + min(nota_alto // 2, 40 * EMU)
                piezas.append(_forma_conector(
                    siguiente,
                    min(x1, x2),
                    min(y1, y2),
                    max(EMU, abs(x2 - x1)),
                    max(EMU, abs(y2 - y1)),
                    y1 < y2,
                ))
                siguiente += 1
            if not piezas:
                continue
            xml = xml.replace("</wsDr>", "".join(piezas) + "</wsDr>")
            cambios[dibujo] = xml.encode()
        if not cambios:
            return
        temporal = destino.with_suffix(".anotando.xlsx")
        with zipfile.ZipFile(temporal, "w", compression=zipfile.ZIP_DEFLATED) as salida:
            for info in libro.infolist():
                datos = cambios.get(info.filename, libro.read(info.filename))
                salida.writestr(info, datos)
    temporal.replace(destino)


def re_anclas(xml: str) -> list[dict]:
    import re
    encontradas = []
    for ancla in re.finditer(r"<oneCellAnchor>.*?</oneCellAnchor>", xml, re.S):
        bloque = ancla.group(0)
        if "<pic>" not in bloque:
            continue
        col = re.search(r"<col>(\d+)</col>", bloque)
        fila = re.search(r"<row>(\d+)</row>", bloque)
        ext = re.search(r'<ext cx="(\d+)" cy="(\d+)"', bloque)
        if not (col and fila and ext):
            continue
        encontradas.append({
            "col": int(col.group(1)),
            "row": int(fila.group(1)),
            "cx": int(ext.group(1)),
            "cy": int(ext.group(2)),
        })
    return encontradas


def excel(args: argparse.Namespace) -> int:
    escenarios = cargar_escenarios(args.historias)
    datos = cargar_casos(args.casos)
    errores, advertencias = validar_datos(escenarios, datos, args.raiz)
    if errores:
        for linea in errores:
            print(f"ERROR   {linea}")
        print("No se generan los libros mientras haya errores.")
        return 1
    por_historia: dict[str, list[dict]] = {}
    for caso in datos["casos"]:
        por_historia.setdefault(caso["historia"], []).append(caso)
    completas = historias_completas(escenarios, por_historia)
    generados = 0
    omitidas: list[str] = []
    for historia in sorted(por_historia):
        if args.historia and historia != args.historia:
            continue
        if historia not in completas and not args.incluir_incompletas:
            omitidas.append(historia)
            continue
        casos = sorted(por_historia[historia], key=lambda c: (c["numeroEscenario"], c["id"]))
        con_evidencia = {c["id"] for c in casos if c["resultado"].get("evidencia")}
        libro = Workbook()
        hoja_casos(libro, historia, casos, con_evidencia)
        for caso in casos:
            if caso["id"] in con_evidencia:
                hoja_evidencia(libro, caso, args.raiz)
        libro.properties.creator = args.autor
        libro.properties.lastModifiedBy = args.autor
        destino = args.salida / casos[0]["release"] / historia / f"{historia}.xlsx"
        destino.parent.mkdir(parents=True, exist_ok=True)
        libro.save(destino)
        anotar_marcas(destino, casos, args.raiz)
        generados += 1
        print(f"{destino} · {len(casos)} casos · hojas: {', '.join(libro.sheetnames)}")
    cobertura = libro_cobertura(escenarios, datos, args.salida)
    print(f"Cobertura: {cobertura}")
    print(f"Libros generados: {generados}")
    if omitidas:
        print(f"Historias sin diseño completo, sin libro: {len(omitidas)}")
    return 0


def principal() -> int:
    analizador = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analizador.add_argument("comando", choices=["sincronizar", "validar", "excel"])
    analizador.add_argument("--historias", type=Path, default=RUTA_HISTORIAS)
    analizador.add_argument("--casos", type=Path, default=RUTA_CASOS)
    analizador.add_argument("--salida", type=Path, default=DIR_SALIDA, help="Directorio donde se crean los libros")
    analizador.add_argument("--raiz", type=Path, default=None, help="Directorio contra el que se resuelven las rutas de evidencia (por defecto, el de casos.json)")
    analizador.add_argument("--incluir-incompletas", action="store_true", help="Genera también los libros de historias con el diseño incompleto")
    analizador.add_argument("--historia", help="Genera solo el libro de esta historia, por ejemplo HU-R1-011")
    analizador.add_argument("--autor", default="", help="Autor que se registra en las propiedades del libro")
    argumentos = analizador.parse_args()
    if argumentos.raiz is None:
        argumentos.raiz = argumentos.casos.parent
    return {"sincronizar": sincronizar, "validar": validar, "excel": excel}[argumentos.comando](argumentos)


if __name__ == "__main__":
    sys.exit(principal())
