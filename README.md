# Lavio Platform – Control inteligente para todo tu negocio

<p align="center"><img src="frontend/public/brand/lavio-full.png" width="320" alt="Lavio Platform"></p>

Lavio es una plataforma **multi-empresa y multi-giro** (PWA) para negocios de servicio. Un solo sistema cubre autolavados, estacionamientos, talleres mecánicos, tiendas/abarrotes y recursos por tiempo. NestJS + Prisma + PostgreSQL en el backend, Next.js (App Router) + Tailwind + React Query en el frontend. Todo corre en Docker.

---

## Inicio rápido

Requisito único: **Docker Desktop** (Windows) o **Docker Engine + Compose** (Linux/VPS).

```bash
docker compose up -d --build     # o doble clic en start.bat (Windows) / ./start.sh (Linux)
docker compose down              # detiene y conserva datos
reset.bat                        # BORRA base de datos y fotos (pide confirmación)
```

| Servicio | URL |
|---|---|
| App (PWA) | http://localhost:3000 |
| API + Swagger | http://localhost:3001/api/docs |
| Consulta pública del cliente | http://localhost:3000/track |

Desde un celular en la misma red: `http://IP-DE-LA-PC:3000`

> **Red corporativa con proxy TLS:** si el build falla con `self-signed certificate`, ejecuta `set NODE_TLS_REJECT_UNAUTHORIZED=0` antes de `docker compose up --build`. Solo para redes de confianza; lo correcto es instalar el certificado del proxy en la imagen.

---

## Usuarios de acceso inicial

| Rol | Email | Contraseña |
|---|---|---|
| Superadmin de plataforma | `superadmin@plataforma.local` | `Super123!` (cambia en `.env`) |
| Admin demo — autolavado | `admin@demo.com` | `Admin123!` |
| Lavador demo | `lavador@demo.com` | `Lavador123!` |
| Admin demo — estacionamiento | `admin@park.com` | `Admin123!` |

---

## Giros de negocio

Al crear una empresa el superadmin elige el **giro**. Cambia la marca, los servicios iniciales y las secciones del menú. Se puede cambiar después sin tocar los datos.

| Giro | Marca | Pantallas exclusivas |
|---|---|---|
| `AUTOLAVADO` | Lavio | POS, Lavadores, Órdenes |
| `ESTACIONAMIENTO` | Lavio Park | Estacionamiento (entrada/dentro/salida/historial) |
| `TALLER` | Lavio Taller | POS, Órdenes (con historial por vehículo) |
| `PAPELERIA` | Lavio Shop | Punto de venta sin vehículo |
| `TIME` | Lavio Time | Tablero de recursos por tiempo |

---

## Estructura del proyecto

```
backend/
  prisma/
    schema.prisma          modelo de datos completo
    seed.js                datos iniciales (superadmin, demos, catálogo de vehículos)
    vehicle-catalog.js     catálogo de marcas y modelos
  src/
    common/                guards JWT, interceptor de auditoría, permisos, lógica multi-tenant
    prisma/                módulo de Prisma
    modules/
      auth/                login, registro de tenant, impersonación
      users/               CRUD de usuarios
      roles/               roles y permisos configurables
      clients/             clientes y lookup
      services/            catálogo de servicios (precio fijo y por tiempo)
      orders/              arquitectura limpia: domain / application / infrastructure / presentation
      catalog/             catálogo global de marcas y modelos de vehículo
      cash/                sesiones de caja, movimientos, cortes, propinas
      finance/             utilidad, flujo de efectivo, reportes
      inventory/           productos, movimientos de stock, ajustes
      suppliers/           proveedores
      purchases/           compras y relación con inventario
      dashboard/           resumen del día
      reports/             exportaciones CSV
      platform/            gestión de empresas y usuarios (superadmin)
      menu/                orden del menú configurable
      public/              consulta pública de orden por código
      tenant/              configuración de la empresa, logo
      time/                Lavio Time: recursos, sesiones, vinculación Electron, WebSocket
      
frontend/
  src/
    app/
      layout.tsx           metadatos SEO, canonical, robots, OG, hreflang
      page.tsx             Server Component: landing pública + AuthRedirect
      robots.ts            genera /robots.txt
      sitemap.ts           genera /sitemap.xml
      login/               pantalla de login
      track/[code]/        consulta pública del cliente (sin sesión)
      (app)/               todas las rutas autenticadas
        dashboard/
        pos/               Nueva orden (autolavado, taller)
        shop/              Punto de venta (papelería/tienda)
        parking/           Estacionamiento (entrada, dentro, salida, historial)
        orders/            Lista y detalle de órdenes
        washer/            Vista de trabajo para lavadores/técnicos
        cash/              Caja: apertura, movimientos, corte, propinas
        finance/           Finanzas y reportes
        services/          Catálogo de servicios
        clients/           Clientes
        inventory/         Productos y movimientos
        suppliers/         Proveedores
        purchases/         Compras
        users/             Usuarios
        settings/          Configuración de la empresa
        platform/          Panel del superadmin (empresas, usuarios, roles, menú)
        time/              Tablero Lavio Time
    components/            UI, voice, offline, brand, ticket, parking-ticket, etc.
    lib/
      api.ts               cliente HTTP con manejo de errores y token
      auth.tsx             AuthProvider, useAuth, impersonación
      menu.ts              lógica de menú y permisos en cliente
      session.ts           caché de sesión en localStorage
      offline/             Dexie (IndexedDB), cola de sincronización, reglas de merge
      voice/               parsers de voz, reconocimiento, dictado, wake word
  public/
    sw.js                  service worker (cache offline + background sync)
    manifest.webmanifest   configuración PWA
    brand/                 logos por giro (light/dark)

electron-client/           cliente Electron para Lavio Time (HUD + pantalla de bloqueo)
  main.js                  proceso principal Electron
  hud.html                 pantalla de estado del recurso
  lock.html                pantalla de bloqueo
  pair.html                pantalla de vinculación inicial
  start-client.bat / .sh   inicio con un clic
  build-client.bat         genera .exe portable

docker-compose.yml
.env.example
start.bat / stop.bat / reset.bat    scripts Windows
start.sh  / stop.sh  / reset.sh     scripts Linux/VPS
```

---

## Persistencia

| Volumen Docker | Contenido | Ruta en el contenedor |
|---|---|---|
| `autolavado_pgdata` | Base de datos PostgreSQL | `/var/lib/postgresql/data` |
| `autolavado_uploads` | Fotos de vehículos y comprobantes de caja | `/storage/uploads/<tenantId>/<uuid>.jpg` |

`docker compose down` y los reinicios no borran los volúmenes. Solo `docker compose down -v` o `reset.bat`.

**Respaldo:**
```bash
docker compose exec db pg_dump -U autolavado autolavado > backup.sql
docker run --rm -v autolavado_uploads:/d -v %cd%:/b alpine tar czf /b/uploads.tgz -C /d .
```

---

## Variables de entorno

Ver `.env.example`. Antes de producción cambia `POSTGRES_PASSWORD`, `JWT_SECRET` y pon `SEED_DEMO=false`.

| Variable | Default | Descripción |
|---|---|---|
| `POSTGRES_USER/PASSWORD/DB` | `autolavado` | Credenciales de la base de datos |
| `JWT_SECRET` | — | Secreto para firmar tokens; cámbialo siempre |
| `JWT_EXPIRES_IN` | `12h` | Vida del token |
| `SEED_DEMO` | `true` | Crea las empresas demo al arrancar |
| `SUPERADMIN_EMAIL/PASSWORD` | — | Cuenta del superadmin de plataforma |
| `ALLOW_TENANT_REGISTRATION` | `false` | Habilita el registro público de empresas |
| `TZ` | `America/Mexico_City` | Zona horaria de reportes y logs |
| `CORS_ORIGIN` | `*` | Origen(es) permitidos para CORS |

---

## API — endpoints principales

Prefijo `/api`. Todos requieren `Authorization: Bearer <token>` salvo los marcados como público.

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/auth/login` | Público |
| POST | `/auth/register-tenant` | Público (si `ALLOW_TENANT_REGISTRATION=true`) |
| GET | `/auth/me` | Autenticado |
| POST | `/auth/impersonate/:tenantId` | Superadmin |
| POST | `/auth/impersonate-user/:userId` | `users:impersonate` |
| GET | `/public/track/:code` | Público (placa enmascarada, sin montos) |
| CRUD | `/users`, `/users/washers` | `users:*` |
| CRUD | `/roles` | Superadmin |
| CRUD | `/clients`, `GET /clients/lookup` | `clients:*` |
| CRUD | `/services` | `services:*` |
| POST | `/orders` | `orders:create` |
| GET | `/orders` | `orders:view` / `orders:own_only` |
| PATCH | `/orders/:id/status` | `orders:status` |
| PATCH | `/orders/:id/assign` | `orders:assign` |
| PATCH | `/orders/:id/vehicle` | `orders:edit` |
| PATCH | `/orders/:id/items/:itemId/price` | `orders:edit_price` |
| POST | `/orders/:id/photos` | `orders:photos` |
| POST | `/orders/:id/payments` | `orders:collect` |
| POST | `/orders/:id/checkout` | Estacionamiento: calcular cobro por tiempo |
| POST | `/orders/archive`, `POST /orders/delete` | `orders:archive` / `orders:delete` |
| GET | `/orders/:id/notifications` | `orders:notify` |
| CRUD | `/inventory/products` | `inventory:*` |
| GET/POST | `/inventory/movements` | `inventory:*` |
| CRUD | `/suppliers` | `suppliers:*` |
| GET/POST | `/purchases` | `purchases:*` |
| GET | `/dashboard/summary` | `dashboard:view` |
| GET | `/cash/session` | `cash:view` |
| POST | `/cash/session/open` / `/close` | `cash:create` / `cash:close` |
| CRUD | `/cash/movements` | `cash:create` / `cash:delete` |
| POST | `/cash/tips` | `cash:tips` |
| GET | `/finance/*` | `finance:view` |
| GET | `/reports/*` | Permiso según recurso |
| GET/POST/PATCH/DELETE | `/time/resources` | `time:manage` |
| POST | `/time/sessions/start` / `pause` / `resume` / `extend` / `finish` | `time:operate` |
| POST | `/time/pairing/:resourceId/generate` | `time:manage` |
| POST | `/time/pairing/pair` | Electron (token de dispositivo) |
| GET/POST/PATCH/DELETE | `/platform/tenants` | Superadmin |
| GET/PATCH | `/platform/menu` | Superadmin |

---

## Funciones principales

### Offline-first
Todo lo que el personal hace en piso funciona sin conexión y se sincroniza al volver la red.

| Acción offline | Almacenamiento |
|---|---|
| Crear órdenes (POS, Caja) | IndexedDB (Dexie) + cola de sincronización |
| Cambiar estatus | Cola de sincronización |
| Tomar fotos | Imagen comprimida en IndexedDB hasta subirse |
| Navegar pantallas y datos | Service worker (app shell) + React Query Persist |

Requiere conexión: cobrar después, asignar lavador, avisos WhatsApp/correo, reportes, administrar usuarios/inventario/compras y Lavio Time (el tiempo lo calcula el servidor).

**Idempotencia:** el dispositivo genera el UUID y el código de la orden. El backend los usa como clave de idempotencia: reenviar la misma orden devuelve la ya creada. Un `id` de otra empresa responde 409.

**Conflictos:** cada acción lleva la hora real en que ocurrió. Si el servidor ya tiene un cambio más reciente, rechaza el viejo con `409 STALE`. El panel de sincronización (ícono de nube) muestra pendientes, conflictos y permite reintentar o descartar.

### Órdenes y POS
- Identificación por **Placa o Nombre** (interruptor; basta uno).
- Vehículo en un solo campo ("Versa", "Nissan Sentra"); la marca se deduce con el catálogo.
- Servicios con precio fijo o **por tiempo** (estacionamiento).
- Servicios **sin vehículo** (`requires_vehicle = false`): venta de aromatizante, tapetes, etc.
- **Foto trasera con OCR:** detecta placa, marca, modelo y color; solo rellena lo vacío.
- **Editar precio** (`orders:edit_price`): cambia el precio de un renglón sin tocar el catálogo.
- Estatus: **Recibido** y **Finalizado**. "Cobrar y entregar" cierra en un toque.
- **Acciones masivas:** finalizar, avisar y cobrar varias órdenes a la vez.
- **Archivar** (`orders:archive`): oculta del trabajo diario, sigue en reportes.
- **Eliminar** (`orders:delete`): soft-delete; sale de dashboard, caja, finanzas y reportes.

### Caja y finanzas
- Una sola caja abierta por empresa (garantizado por la base de datos).
- Ingresos y egresos manuales con categoría, método, responsable y comprobante fotográfico.
- Los cobros de órdenes **no** se duplican como movimientos: el corte los toma de `payments`.
- Corte con foto fija de las cifras; los cobros offline sincronizados después se avisan.
- **Propinas** (`cash:tips`): se capturan al cobrar o desde Caja > Propinas; no cuentan como venta ni gasto, pero sí como efectivo en el cajón.
- **Por cobrar:** lista de órdenes con saldo para cobrar completas o con abonos parciales.
- **Finanzas** (`/finance`): utilidad del día/semana/mes, flujo de efectivo, top gastos y reportes CSV.

### Estacionamiento (Lavio Park)
- Cuatro pestañas: **Entrada, Salida, Dentro, Historial**.
- Cobro automático por fracción de hora, con tolerancia y tope diario configurables.
- Salida por **escaneo QR** (cámara en vivo con HTTPS; foto+jsQR en HTTP de red local), lector USB/Bluetooth o búsqueda por placa/código/folio.
- Ticket con QR para imprimir o enviar por WhatsApp.
- El cliente consulta tiempo e importe estimado en `/track/<código>`.

### Lavio Time (recursos por tiempo)
- Gestiona recursos físicos: cabinas, mesas de billar, canchas, PCs de ciber, cuartos de hotel, etc.
- **Categorías** de recursos con ícono y orden.
- **Tarifas:** por hora, media hora, por minuto, prepagado o monto abierto.
- **Sesiones:** iniciar, pausar, reanudar, extender y finalizar. Cada sesión genera una orden normal (entra a caja, finanzas y reportes).
- **WebSocket:** el tablero se actualiza en tiempo real (Socket.IO); cada 10 s el servidor revisa vencimientos y emite advertencias.
- **Cliente Electron** (`electron-client/`): HUD y pantalla de bloqueo para equipos administrados. Se vincula con un PIN de 6 dígitos desde el panel.

### Modo Voz
- Captura guiada o **dictado libre**: "Un Versa gris, placas ABC-123, lavado básico para Juan Pérez".
- Parsers propios en `frontend/src/lib/voice/parsers.ts`: sin IA ni servicios externos.
- Resumen editable con micrófono por campo antes de guardar.
- Usa la misma cola offline-first que el POS.
- Configurable: tiempo entre preguntas, velocidad, voz, guardar por voz, etc.
- Botón flotante **arrastrable** que recuerda su posición.

### Roles y permisos
- **ADMIN** tiene todos los permisos y no es editable.
- **WASHER** (Lavador) es editable; solo ve sus órdenes asignadas por defecto.
- El superadmin crea, duplica y elimina roles personalizados (`recurso:acción`).
- Los permisos se leen en cada petición (caché ~15 s): un cambio de rol aplica sin reiniciar sesión.
- El backend los exige en cada endpoint; el frontend oculta menús y botones.

### Ticket y avisos
- **Ticket con precios** al crear una orden: servicios, subtotal, descuento, IVA, total y QR. Se envía por WhatsApp (`wa.me`), correo o se imprime en 80 mm.
- **El lavador avisa al cliente** (WhatsApp/correo con "listo para entrega", sin precios) desde sus órdenes asignadas.
- **Logo del negocio:** cada empresa sube su logo (PNG/JPG/WEBP, 512 px). Se muestra en el menú, el ticket y la consulta pública.

### Entrar como otro usuario
- Superadmin: **Plataforma > Usuarios** → Entrar como → accede a cualquier empresa.
- Admin: **Usuarios** → Entrar como → accede a un empleado de su empresa.
- Una franja morada indica *Viendo como …*; "Volver a mi sesión" regresa sin reiniciar sesión.
- El token de impersonación dura 2 h y queda en `audit_logs`. No se puede encadenar.

---

## Seguridad y multi-tenant

- `tenant_id` en todas las tablas de negocio; cada consulta del backend filtra por el `tenantId` del JWT.
- Contraseñas con **bcrypt**, JWT de 12 h, rate limit global (300/min), 10/min en login, 30/min en consulta pública.
- Código de consulta de 6 caracteres sin ambigüedades (31⁶ ≈ 887 millones).
- Fotos: solo JPG/PNG/WEBP/HEIC, máx. 10 MB, nombre UUID. URLs públicas pero no adivinables.
- Comprobantes de caja: **privados**, nunca como archivo estático (`/api/cash/movements/:id/evidence`).
- `audit_logs` registra toda petición mutante (usuario, método, ruta, IP, estado HTTP).
- El JWT no se revoca antes de vencer: desactivar un usuario surte efecto en el siguiente login.

---

## SEO (lavio.site)

- `page.tsx` es un **Server Component**: la landing llega completa en el HTML inicial, no detrás de "Cargando…".
- `AuthRedirect` es un Client Component mínimo que redirige a usuarios autenticados sin bloquear el HTML.
- `robots.ts` → `/robots.txt`: bloquea todas las rutas privadas del app.
- `sitemap.ts` → `/sitemap.xml`: páginas públicas con prioridad y frecuencia.
- Canonical, `hreflang es-MX`, Open Graph y JSON-LD (`SoftwareApplication`, `Organization`, `FAQPage`) apuntan todos a `https://lavio.site`.

---

## Linux / VPS

```bash
chmod +x *.sh
./start.sh    # crea .env con secretos aleatorios la primera vez e imprime la clave del superadmin
./stop.sh
./reset.sh    # borra datos; pide escribir BORRAR
```

Para PWA, cámara y Modo Voz en un VPS se necesita **HTTPS**: pon un proxy inverso (Caddy/Nginx) hacia el puerto 3000. Los `.sh` usan saltos de línea LF (`.gitattributes`).

---

## Decisiones y límites conocidos

- El esquema se aplica con `prisma db push` al arrancar. Para producción con datos reales migra a `prisma migrate` (ver ROADMAP.md).
- Patrón Repository completo en `orders` (el módulo con más reglas de dominio). Los demás módulos usan Prisma directamente en un servicio delgado.
- OCR de placas con Tesseract.js en el navegador; descarga ~10 MB de datos de idioma la primera vez (requiere internet).
- Zona horaria de reportes: la del servidor (`TZ`, por defecto `America/Mexico_City`).
- La caja necesita conexión (no entra en la cola offline); los cobros offline sí se suman al sincronizar.
- Background Sync del navegador solo despierta la app si hay una ventana abierta.
- El servidor recalcula precios, IVA y folio al sincronizar; el total mostrado sin conexión es una estimación.

Más detalle en `docs/ARCHITECTURE.md` y `docs/ROADMAP.md`.
