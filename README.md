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
- **📈 Predicción de Demanda con IA:** Microservicio en Python (FastAPI + Scikit-learn) que analiza el historial de reservas para pronosticar demanda y sugerir precios dinámicos.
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
│  (Demand Predictor ML)  │    │  (Prisma ORM + JWT)     │    │  (Prisma Schema)        │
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
| **Microservicio IA** | Python 3.10+, FastAPI, Scikit-learn, Pandas |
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

## 👤 Autor

Desarrollado por **Harol Fabricio Colán León**  
🎓 *Universidad Nacional José Faustino Sánchez Carrión*  
🔗 [GitHub: @xHarCol12x](https://github.com/xHarCol12x) | [LinkedIn](https://linkedin.com/in/harol-colan)
