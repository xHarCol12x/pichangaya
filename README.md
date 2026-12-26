# ⚽ Pichangaya (FieldIQ)

<div align="center">
  <img src="https://img.shields.io/badge/Next.js%2016-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/NestJS%2011-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" alt="NestJS">
  <img src="https://img.shields.io/badge/Python%20FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/n8n-FF6D5A?style=for-the-badge&logo=n8n&logoColor=white" alt="n8n">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
</div>

<br />

**Pichangaya (FieldIQ)** es una plataforma SaaS de alto rendimiento para la gestión integral de complejos deportivos, reservas de canchas en tiempo real y automatizaciones omnicanal impulsadas por **Inteligencia Artificial y Bots de WhatsApp**.

---

## 🌟 Características Destacadas

- **📅 Reservas en Tiempo Real:** Calendario interactivo y gestión dinámica de horarios de canchas deportivas.
- **🤖 Agentes Conversacionales en WhatsApp:** Integración con **Evolution API** y **n8n** para consulta de disponibilidad y reservas automáticas vía chat.
- **📈 Predicción de Demanda con IA:** Microservicio en Python (FastAPI + NumPy) que analiza el historial de reservas para pronosticar demanda y sugerir precios dinámicos.
- **💳 Pasarelas de Pago Integradas:** Cobros automáticos y generación de enlaces de pago directo con **Mercado Pago** y **Stripe**.
- **📊 Dashboard de Analíticas:** Paneles visuales interactivos con Recharts, estadísticas de facturación, tasa de ocupación y retención de clientes.
- **🔔 Notificaciones Multicanal:** Web Push notifications a navegadores y correos transaccionales con **Resend**.

---

## 🏗️ Arquitectura del Sistema

```text
                               ┌─────────────────────────┐
                               │   Next.js 16 Frontend   │
                               │  (React 19 + Tailwind)  │
                               └────────────┬────────────┘
                                            │ HTTP / REST
                                            ▼
┌─────────────────────────┐    ┌─────────────────────────┐    ┌─────────────────────────┐
│  FastAPI (Python AI)    │◄───┤    NestJS 11 Backend    ├───►│  PostgreSQL Database    │
│  (Demand Predictor)     │    │  (Prisma ORM + JWT)     │    │  (Prisma Schema)        │
└─────────────────────────┘    └────────────┬────────────┘    └─────────────────────────┘
                                            │ Event Triggers
                                            ▼
                               ┌─────────────────────────┐
                               │  Evolution API + n8n    │
                               │  (WhatsApp Automation)  │
                               └─────────────────────────┘
```

---

## 🛠️ Stack Tecnológico

| Capa | Tecnologías Utilizadas |
|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts, Framer Motion, GSAP |
| **Backend API** | NestJS 11, Prisma ORM 6, Passport JWT, Schedule (Cron), EventEmitter |
| **Microservicio IA** | Python 3.10+, FastAPI, NumPy |
| **Integraciones & Bots** | Evolution API (WhatsApp Gateway), n8n Workflow Engine, Resend, Mercado Pago SDK, Stripe SDK |
| **Infraestructura** | PostgreSQL 15, Docker, Docker Compose, Redis |

---

## 🚦 Primeros Pasos

### 📋 Requisitos Previos
- Node.js 20+ y `pnpm`
- Python 3.10+
- Docker & Docker Compose

### 🔧 Instalación y Ejecución Local

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/xHarCol12x/pichangaya.git
   cd pichangaya
   ```

2. **Configurar Variables de Entorno:**
   Copia el archivo de ejemplo y completa las credenciales:
   ```bash
   cp .env.example .env
   ```

   Variables que debes revisar:

   | Variable | Dónde | Para qué sirve |
   | :--- | :--- | :--- |
   | `REDIS_PASSWORD` | Docker Compose | **Obligatoria.** Contraseña de Redis. Usa solo letras y números. |
   | `FRONTEND_URL` | API y worker | Necesaria para enviar los enlaces de restablecimiento de contraseña. |
   | `TRUST_PROXY_HOPS` | API | Número de proxies delante de la API. `1` por defecto; usa `0` si los clientes llegan directo. |
   | `WHATSAPP_WEBHOOK_TOKEN` | n8n | Secreto que Evolution API envía en la URL del webhook. |
   | `PGADMIN_PASSWORD` | Docker Compose | Contraseña inicial de pgAdmin. |

3. **Iniciar entorno con Docker Compose:**
   ```bash
   docker-compose up -d
   ```

4. **Ejecutar Migraciones y Datos Semilla:**
   ```bash
   cd backend
   pnpm install
   npx prisma migrate dev
   npx ts-node src/seed-plans.ts
   pnpm run seed
   ```

   `seed` crea el super administrador con `SEED_SUPERADMIN_EMAIL` y `SEED_SUPERADMIN_PASSWORD` (mínimo 12
   caracteres). Con `SEED_DEMO_DATA=true` y `SEED_DEMO_PASSWORD` crea también dos empresas de prueba; no se
   permite en producción.

5. **Conectar el bot de WhatsApp (opcional):**
   Importa `n8n/ai_agent_workflow.json` y configura en Evolution API la URL del webhook con el token:
   `http://<host-de-n8n>/webhook/whatsapp-webhook?token=<WHATSAPP_WEBHOOK_TOKEN>`. Los mensajes sin ese token
   se descartan.

---

## 🚢 Producción

`docker-compose.prod.yml` levanta base de datos, Redis, migraciones, API, worker, servicio de IA y frontend con las imágenes de producción:

```bash
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d --wait
```

Los puertos solo escuchan en `127.0.0.1`: hace falta un proxy inverso con HTTPS delante del frontend y de la API.

| Variable | Uso |
| --- | --- |
| `DB_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET` | Obligatorias |
| `FRONTEND_URL`, `BACKEND_URL` | Obligatorias. URL públicas. `BACKEND_URL` queda dentro del frontend al construirlo: si cambia, hay que reconstruir la imagen |
| `RESEND_API_KEY`, `MP_ACCESS_TOKEN` | Correo y pagos |
| `COOKIE_DOMAIN`, `COOKIE_SAMESITE` | Si el frontend y la API están en dominios distintos |
| `METRICS_TOKEN` | Da acceso a `/metrics`. Sin ella, la ruta responde 404 |
| `API_PORT`, `FRONTEND_PORT`, `PROMETHEUS_PORT`, `TAG` | Opcionales |

Fuera de Compose, la imagen de `backend/` arranca la API; el worker usa la misma imagen con `node dist/worker.js`, y las migraciones salen del target `migrate`. `WORKER_HEALTH_PORT` activa las rutas de salud y métricas del worker.

### Monitoreo

- `/health/live`: el proceso responde. `/health/ready`: 503 si no puede atender. La API sigue lista sin Redis (`degraded`); el worker no.
- Los registros son JSON, una línea por petición, con el `requestId` que también viaja en la cabecera `X-Request-Id`.
- Prometheus es opcional: `docker compose -f docker-compose.prod.yml --profile monitoring up -d`. Las reglas están en `monitoring/alerts.yml`. **Las alertas solo se ven en Prometheus**: falta conectar un canal de aviso.

### Integración continua

`.github/workflows/ci.yml` se ejecuta en cada pull request y en `main`: tipos, lint, pruebas, migraciones, pruebas de extremo a extremo y arranque de todas las imágenes. `lint:ci` solo falla con problemas nuevos; los anteriores están en `eslint-suppressions.json`.

## 👤 Autor

Desarrollado por **Harol Fabricio Colán León**  
🎓 *Universidad Nacional José Faustino Sánchez Carrión*  
🔗 [GitHub: @xHarCol12x](https://github.com/xHarCol12x) | [LinkedIn](https://linkedin.com/in/harol-colan)
