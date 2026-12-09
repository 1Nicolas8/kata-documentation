# Plataforma de Evaluación Técnica

Plataforma web para crear evaluaciones técnicas de programación, asignarlas a candidatos y calificar sus respuestas de forma automática ejecutando el código en contenedores aislados. Este repositorio es el centro de documentación de todo el proyecto.

## Repositorios

| Repositorio | Contenido |
| --- | --- |
| [kata-documentation](https://github.com/1Nicolas8/kata-documentation) | Este repositorio: requerimientos, arquitectura, contrato de la API y pruebas |
| [kata-backend](https://github.com/1Nicolas8/kata-backend) | API en Node.js, Express y TypeScript |
| [kata-frontend](https://github.com/1Nicolas8/kata-frontend) | Aplicación Angular |
| [kata-database](https://github.com/1Nicolas8/kata-database) | Migraciones de Flyway para PostgreSQL |
| [kata-iac](https://github.com/1Nicolas8/kata-iac) | Entorno local con Docker Compose y propuesta de AWS con Terraform |

## Cómo levantar el proyecto en local

Requiere Docker. Resumen; el detalle está en el [README del entorno local](https://github.com/1Nicolas8/kata-iac/blob/main/local/README.md).

1. Clona `kata-backend`, `kata-frontend`, `kata-database` y `kata-iac` en la misma carpeta.
2. Desde `kata-iac/local`, copia la plantilla de variables: `cp .env.example .env`.
3. En `.env` define `LLAVE_JWT` (por ejemplo, con `openssl rand -hex 32`) y la clave de la base de datos (`DB_PASSWORD`).
4. Levanta todo: `docker compose up -d --build`.
5. Crea el administrador con variables de entorno de tu terminal (`ADMIN_NOMBRE`, `ADMIN_CORREO`, `ADMIN_CLAVE`), por ejemplo `nombre@ejemplo.com`, y ejecuta el script de alta que describe el README del entorno local.

| Servicio | URL |
| --- | --- |
| Frontend | http://localhost:4200 |
| API y documentación Swagger | http://localhost:3000/api/docs |

## Alcance

- **Release 1 y Release 2:** implementados.
- **Extra, fuera de las historias: grabación de la sesión:** el candidato debe aceptar un aviso antes de iniciar y su sesión se graba con PostHog. Es opcional: se activa con las variables `POSTHOG_HOST` y `POSTHOG_TOKEN` del backend; sin ellas la evaluación funciona igual, sin grabar. Ver el [README del entorno local](https://github.com/1Nicolas8/kata-iac/blob/main/local/README.md).
- **Release 3** («Lenguajes plus»: TypeScript y COBOL): en backlog.
- **Nube:** el despliegue en AWS es una propuesta validada con `terraform validate`, no desplegada. El alcance es el entorno local.

| Release | Historias | Detalle |
| --- | --- | --- |
| R1: MVP funcional | HU-R1-001 a HU-R1-015 | Autenticación, gestión de assessments, preguntas y candidatos, presentación, calificación automática y resultados |
| R2: Gestión completa y trazabilidad | HU-R2-001 a HU-R2-007 | Edición y desactivación, gestión de candidatos, consulta de resultados y de código enviado |
| R3: Lenguajes plus (backlog) | HU-R3-001 a HU-R3-003 | TypeScript y COBOL |

Las historias, con sus escenarios y reglas de negocio, están en [`historias-de-usuario.yaml`](requerimientos/historias-de-usuario/historias-de-usuario.yaml) y en [PDF](requerimientos/historias-de-usuario/historias-de-usuario.pdf).

## Arquitectura

**Entorno local** — el entorno de trabajo, con Docker Compose.

![Arquitectura local](arquitectura/arquitectura-local.png)

El frontend (Nginx) sirve Angular y reenvía `/api/` al backend. El backend ejecuta el código de los candidatos en contenedores efímeros lanzados con el socket de Docker del anfitrión, de forma directa y síncrona: **no hay colas ni workers en local**. La base de datos PostgreSQL se prepara con Flyway antes de que el backend arranque. La grabación de la sesión usa PostHog, un servicio externo opcional.

**AWS (propuesta)** — evolución con el motor de ejecución separado. Es una propuesta validada con Terraform, **no desplegada ni implementada en el código**.

![Arquitectura en AWS](arquitectura/arquitectura-aws.png)

CloudFront es la única entrada: sirve el frontend desde S3 y reenvía `/api/*` a la API en EC2. En esta propuesta, los workers de ejecución consumirían colas SQS y lanzarían los contenedores, en lugar de que lo haga la API como en local; RDS PostgreSQL queda en subredes privadas. Secrets Manager guarda las credenciales y la llave de los tokens.

**Modelo de datos**

![Modelo de datos](base-de-datos/modelo-de-datos.png)

**Casos de uso**

![Casos de uso](requerimientos/casos-de-uso/casos-de-uso.png)

## API

El contrato OpenAPI está en [`api/openapi.yaml`](api/openapi.yaml). Con el backend en marcha, la documentación interactiva está en `/api/docs` (Swagger UI).

## Pruebas y calidad

- Cobertura aproximada: backend 98 % (con las pruebas de integración) y frontend 99 %.
- Pruebas unitarias con Vitest, pruebas de integración contra PostgreSQL real y contra el sandbox de Docker, y pruebas de contrato que verifican la API contra el documento OpenAPI.
- SonarQube con quality gate en el flujo de calidad de GitHub Actions de backend y frontend.
- Los casos de prueba por historia y el resumen de cobertura están en [`pruebas/casos-de-prueba/`](pruebas/casos-de-prueba/).
- El agente que arma esos casos y los libros está en [`pruebas/agente/`](pruebas/agente/). Ahí se lee cómo se construyó.
- La demo de la presentación y el recorrido de pantalla están en [`pruebas/automatizacion/`](pruebas/automatizacion/).

## Tecnologías

- **Backend:** Node.js 24, TypeScript 7, Express 5, `pg`, `jose`, `bcryptjs`, Vitest
- **Frontend:** Angular 22, TypeScript 6, Monaco Editor 0.58, Vitest
- **Datos:** PostgreSQL 18, Flyway 11
- **Infraestructura:** Docker Compose; Terraform para la propuesta de AWS

## Estructura de la carpeta

```
api/                          Contrato OpenAPI y su explicación
arquitectura/
  arquitectura-local.png      Diagrama del entorno local
  arquitectura-aws.png        Diagrama de la propuesta en AWS
  arquitectura.drawio         Fuente editable de los diagramas
base-de-datos/                Modelo de datos (PNG y drawio)
pruebas/casos-de-prueba/      Casos por historia y cobertura
pruebas/agente/               Agente que arma los casos y los libros
pruebas/automatizacion/       Demo y recorrido de pantalla con Playwright
requerimientos/
  casos-de-uso/               Diagrama de casos de uso
  historias-de-usuario/       Historias y reglas de negocio (YAML y PDF)
```
