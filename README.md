# La Faustina — tienda y sistema de gestión

Tienda online de artículos criollos, camperos y de talabartería (Brandsen, Buenos Aires → toda la Argentina).
Nombre de la marca: **La Faustina** (configurado en [src/config/site.ts](src/config/site.ts)).

Stack: **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 + Supabase** (Postgres, Auth, Storage).

---

## 1. Correr en local (modo DEMO, sin Supabase)

```bash
npm install
npm run dev
```

Abrir http://localhost:3000.

Sin variables de Supabase, la app usa el **modo DEMO**: guarda los datos en `.data/demo-db.json`.
Solo funciona en desarrollo. Los productos de prueba están marcados como **DEMO**: son ficticios, igual que sus precios.

- Panel: http://localhost:3000/admin
- Usuarios demo: `socio1@demo.local`, `socio2@demo.local`, `socio3@demo.local`
- Contraseña: la que figure en `DEMO_ADMIN_PASSWORD` dentro de `.env.local`. Si el archivo no existe, copiá `.env.example` como `.env.local` y completalo.
- Para volver a empezar de cero, borrá la carpeta `.data/`.

## 2. Pasar a Supabase (datos reales)

1. Crear un proyecto gratuito en supabase.com (región recomendada: São Paulo).
2. En **SQL Editor**, ejecutar en este orden:
   1. [supabase/migrations/20261118000000_init.sql](supabase/migrations/20261118000000_init.sql): crea tablas, RLS y funciones.
   2. [supabase/migrations/20261118000100_storage.sql](supabase/migrations/20261118000100_storage.sql): crea el bucket de imágenes.
   3. [supabase/migrations/20261119000000_suppliers.sql](supabase/migrations/20261119000000_suppliers.sql): crea proveedores, ofertas e historial de costos (privados).
   4. [supabase/migrations/20261120000000_purchasing.sql](supabase/migrations/20261120000000_purchasing.sql): libro de movimientos de stock, órdenes de compra, recepción y reclamos de calidad.
   5. [supabase/migrations/20261120000100_supplier_storage.sql](supabase/migrations/20261120000100_supplier_storage.sql): bucket privado para fotos de proveedores.
   6. [supabase/migrations/20261121000000_order_protection.sql](supabase/migrations/20261121000000_order_protection.sql): tope de 3 pedidos impagos por cliente y cancelación de impagos a las 48 h.
   7. [supabase/migrations/20261121000100_cron.sql](supabase/migrations/20261121000100_cron.sql): programa esa cancelación cada 30 minutos (pg_cron).
   8. [supabase/migrations/20261122000000_fulfillment.sql](supabase/migrations/20261122000000_fulfillment.sql): depósito (etiqueta impresa, armado verificado, despacho y seguimiento).
   9. [supabase/migrations/20261130000000_pagos_envios.sql](supabase/migrations/20261130000000_pagos_envios.sql): Mercado Pago, envío por Correo Argentino con envío gratis, peso y medidas por variante, WhatsApp de comprobantes y la clave del servidor.
      **Después**, cargar la huella de `SERVER_DB_KEY` (ver `.env.example`). Sin eso no se pueden crear pedidos.
   10. [supabase/migrations/20261130010000_seguridad_panel.sql](supabase/migrations/20261130010000_seguridad_panel.sql): el panel exige verificación en dos pasos (la base pide `aal2` para cualquier dato del panel).
   11. [supabase/seed.sql](supabase/seed.sql): las 5 categorías. Los productos se cargan desde el panel.
   12. Las migraciones posteriores de `supabase/migrations/`, en orden de fecha. La última es
       [20261223000000_ventas_locales_gastos.sql](supabase/migrations/20261223000000_ventas_locales_gastos.sql): venta rápida (ventas en persona, WhatsApp e Instagram), gastos y caja.
3. Dar de alta a los 3 socios siguiendo [supabase/admins.example.sql](supabase/admins.example.sql). Ahí también se explica cómo **desactivar el registro público**.
4. Crear `.env.local` (ver `.env.example`) con:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: es la clave **pública** (*publishable* o *anon*).

   La app **no usa la `service_role` key**: no la pongas en ningún lado.
5. Ejecutar `npm run dev` y entrar a `/admin` con el email de un socio.

Con Supabase configurado, el modo DEMO se desactiva automáticamente.

## 3. Publicar

Se publica en **Cloudflare Workers** (plan gratis), con la tienda y el panel en direcciones separadas. Paso a paso en [DEPLOY_CLOUDFLARE.md](DEPLOY_CLOUDFLARE.md).

## 3.1 Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests: formato, validación, reglas de pedidos y la migración SQL en Postgres embebido (PGlite) |
| `npm run typecheck` | Chequeo de tipos |
| `npm run lint` | ESLint |
| `npm run build` | Build de producción (requiere Supabase, o `TIENDA_DEMO=1` solo para probar) |
| `npm run cf:preview` | Arma la web como en Cloudflare y la abre en local |
| `npm run deploy` | Publica en Cloudflare desde la computadora (normalmente lo hace Cloudflare solo al aceptar un cambio en GitHub) |
| `npm run seed:sql` | Regenera `supabase/seed.sql` (categorías) y `tests/fixtures/demo-products.sql` desde `src/lib/data/demo/seed.ts` |

## 4. Cómo funciona

**Pagos y envíos** (detalle en [PUESTA_EN_MARCHA.md](PUESTA_EN_MARCHA.md))

- Pago con **Mercado Pago** (Checkout Pro) o **transferencia**. Con Mercado Pago, el pedido se marca como pagado solo: la tienda consulta el pago a la API de Mercado Pago (webhook y al volver a la tienda) y controla el monto. Con transferencia, el cliente manda el comprobante por WhatsApp al número de Configuración y un socio marca el pago a mano.
- Envío por **Correo Argentino (MiCorreo)**, Clásico a domicilio, cotizado con la API según código postal, peso y medidas. **Gratis desde $100.000** (Configuración → Envíos). La base vuelve a aplicar el envío gratis al crear el pedido.
- Cuando un pedido por Correo queda pagado, se carga solo en MiCorreo (Mis envíos → Pendientes) para pagar e imprimir la etiqueta.
- `create_order` exige la clave del servidor (`SERVER_DB_KEY`): nadie puede crear pedidos con un envío inventado llamando a la base directo.

**Venta rápida, gastos y caja** (panel → Ventas → Venta rápida, y panel → Caja)

- **Venta rápida:** para lo que se vende fuera de la web (en persona, WhatsApp, Instagram). Se eligen los productos, la cantidad, si es regalo y cómo se cobró (efectivo, transferencia, Mercado Pago u otro). El stock se descuenta solo, en el libro de movimientos, y se guardan el precio y el costo del momento para la ganancia. Si falta stock de algún producto no se guarda nada. Apretar dos veces "Registrar venta" no la registra dos veces. Una venta se puede anular y el stock vuelve (una sola vez).
- **Gastos:** lo que se paga con plata de La Faustina (bolsas, embalaje…), con fecha y cómo se pagó.
- **Caja:** por mes, cuánto entró y cuánto queda en cada medio (efectivo y transferencia por separado), sumando ventas en local y pedidos web pagados y restando gastos. También muestra la ganancia de las ventas en local y el día por día.

**Pedidos**

- El checkout llama a la función SQL `create_order`. Esa función recalcula los precios desde la base (el navegador no puede alterarlos), valida el stock, lo **reserva** y crea el pedido en una sola transacción.
- Estado del pedido y estado del pago son independientes:
  - Pedido: `nuevo → confirmado → preparando → enviado → entregado`, o `cancelado`.
  - Pago: `pendiente / pagado / reembolsado`.
- **Transferencias:** el pago nunca se confirma solo. Un socio lo marca como "pagado" desde el panel después de verificar la acreditación, y el panel le pide confirmar esa verificación.
- **Mercado Pago:** se marca como pagado solo cuando la API de Mercado Pago informa el pago aprobado por el total del pedido.
- Cancelar devuelve el stock. Un pedido cancelado no puede volver a otro estado.
- Cada cambio queda en el historial del pedido con el email del socio que lo hizo.

**Seguridad**

- Todas las tablas tienen RLS:
  - El público solo lee el catálogo activo y la configuración.
  - Los pedidos solo se pueden crear con `create_order`.
  - Solo los usuarios cargados en `admin_profiles` pueden leer pedidos o modificar algo.
- El acceso al panel se verifica en cada página y en cada acción del servidor (`requireAdmin`). Además, RLS lo vuelve a controlar en la base.

**Configuración comercial**

- Los datos de transferencia, contacto, retiro y datos fiscales se cargan en **Panel → Configuración**.
- Nada de eso está inventado ni escrito en el código. Mientras falten, la tienda los muestra como "pendientes".

**Proveedores**

- Panel → Proveedores: ficha de cada proveedor (contacto, forma de pago, demora, calificación) y los productos que ofrece con su costo y calidad.
- Panel → Comparar precios: por cada variante muestra todas las ofertas ordenadas por costo, el margen contra el precio de venta y las etiquetas "Más barato" y "Mejor calidad". Se puede descargar en CSV para Excel.
- Cada cambio de costo queda en el historial con fecha y socio. Todo es privado: no se muestra en la tienda y RLS lo restringe a los socios.

**Compras y stock**

- Panel → Compras: órdenes de compra a proveedores y fabricantes. Se arman desde "Comparar precios" (botón "+ Pedido") o desde cero, se mandan por WhatsApp con el pedido ya escrito (o en PDF) y se reciben.
- Recepción: lo que llega bien suma stock al instante; lo fallado no entra al stock vendible y genera un reclamo de calidad al proveedor. Un doble clic no duplica stock.
- Panel → Movimientos de stock: cada unidad que entra o sale (venta, cancelación, compra recibida, ajuste) queda registrada con quién y cuándo. Hasta una edición directa en la base queda registrada como ajuste.
- "Comparar precios" recomienda a quién comprar ponderando costo puesto en el depósito, calidad, demora y reclamos; los pesos se ajustan en Configuración.

**Combos**

- Un combo es un producto común (nombre, precio, fotos, descripción) al que se le eligen piezas en Productos → el producto → "¿Es un combo?".
- El combo no tiene stock propio: su stock es cuántos se pueden armar con lo que hay de cada pieza, y se recalcula solo.
- Al venderse, `create_order` descuenta cada pieza en el libro de movimientos (nota "Combo: …"). Si el pedido se cancela, las piezas vuelven.
- Un combo no puede llevar otro combo adentro. Para activarlo en una base que ya existe, correr [supabase/migrations/20261223010000_combos.sql](supabase/migrations/20261223010000_combos.sql) en el SQL Editor (se puede correr más de una vez).

**Depósito**

- Panel → Depósito: los pedidos **pagados** aparecen solos. "Imprimir pendientes" saca todas las etiquetas nuevas de 10×15 cm (ENVÍO o RETIRO, código de barras del pedido, destinatario y lista para armar) y las marca como impresas.
- Puesto de armado: se escanea la etiqueta del pedido y después cada producto (lector USB/Bluetooth o teclado). Avisa si un código no corresponde o si sobra, y no deja confirmar hasta que esté completo. Queda registrado quién armó.
- Despacho: con el pedido armado se carga transporte y número de seguimiento (o "Listo para retirar"); el cliente ve el seguimiento en la página de su pedido.
- Etiquetas de productos: hojas de 10×15 con 10 códigos (el SKU) para pegar en cada pieza o estante.

**Imágenes**

- Se optimizan en el navegador antes de subirlas (máximo 1600 px, WebP) para cuidar el espacio del plan gratuito.

## 5. Seguridad

- **Panel en otro dominio.** En producción se define `ADMIN_HOST` (ej. `gestion.lafaustina.com.ar`): el panel solo responde ahí y en el dominio público `/admin` devuelve 404. Las sesiones del panel no se comparten con la tienda.
- **Acceso:** usuarios creados a mano en Supabase (registro público desactivado), lista de socios en `admin_profiles`, verificación en cada página/acción y RLS en la base. Activar **MFA** (Authentication > Multi-Factor) para los tres socios.
- **Cabeceras:** CSP con nonce por request (sin `eval`), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; el panel además `noindex` y `no-store`.
- **Abuso:** límite de intentos de login (5 por cuenta cada 15 min) y de pedidos por conexión; máximo 3 pedidos impagos por cliente; impagos cancelados a las 48 h con devolución de stock.
- **Datos:** la app usa solo la clave pública de Supabase; costos, proveedores y pedidos solo los leen los socios (RLS). Las imágenes se validan por su firma real.
- **Dependencias:** `npm audit` reporta una vulnerabilidad de `picomatch` solo en herramientas de desarrollo (ESLint/Vitest); todavía no hay versión corregida publicada. No afecta a la web publicada.

## 6. Estructura

```
src/
  app/
    (tienda)/          tienda pública: inicio, catálogo, categorías, producto, carrito, checkout, pedido, legales
    admin/login/       acceso al panel
    admin/(panel)/     panel protegido: resumen, pedidos, productos, stock, categorías, configuración
    admin/actions.ts   server actions del panel (todas verifican al administrador)
    api/demo-uploads/  imágenes del modo DEMO
  components/          ui/, tienda/, admin/
  config/site.ts       nombre (provisional) y provincias
  lib/
    data/              repositorios: supabase/ (producción) y demo/ (local)
    auth/              sesión (Supabase Auth o demo)
    cart/              carrito en el navegador
    payments/          interfaz de medios de pago (hoy: transferencia)
    shipping/          interfaz de envíos (hoy: retiro / a coordinar)
    validation.ts      esquemas zod
  proxy.ts             redirección optimista del panel y refresco de sesión
supabase/              migraciones, seed y alta de administradores
tests/                 vitest
```

## 7. Pendientes antes de vender

- [ ] Nombre y logo definitivos.
- [ ] Cargar en Configuración: datos de transferencia, contacto, dirección y horarios de retiro, razón social, CUIT y domicilio.
- [ ] Revisión profesional de los textos legales. Los puntos pendientes están marcados como `[PENDIENTE]` en `/legales/*`.
- [ ] Formulario en línea para el botón de arrepentimiento (hoy indica los canales de contacto).
- [ ] Cargar el catálogo real y eliminar los productos DEMO (Panel → Productos → Eliminar productos DEMO).
- [ ] Elegir hosting y dominio. Nada fue publicado ni contratado.

## 8. Próximas etapas (preparadas, no implementadas)

- **Mercado Pago (Checkout Pro)**: ver los pasos en [src/lib/payments/index.ts](src/lib/payments/index.ts). Webhook con verificación de firma y consulta a la API oficial antes de marcar un pago.
- **Logística**: interfaz en [src/lib/shipping/index.ts](src/lib/shipping/index.ts), para integrar la API oficial del operador elegido.
- **Emails automáticos** de confirmación de pedido.
Tienda de Fausto
tienda nico
tienda
nico
kk
jajaja
hahah
kakka
ko
