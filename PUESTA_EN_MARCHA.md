# Puesta en marcha de La Faustina

Pasos en orden para publicar la tienda con Mercado Pago y Correo Argentino.
Los marcados con 👤 los hacen ustedes (cuentas, pagos, claves); el resto es configuración.

## 1. Cuentas (👤)

1. **Dominio** en NIC Argentina (nic.ar), con la clave fiscal del titular: `lafaustina.com.ar`.
2. **Mercado Pago** de la empresa, con el CUIT que definan con el contador.
   - En la cuenta, elegir **18 días** como plazo para recibir el dinero de las ventas online.
   - Entrar a *Tus integraciones* → *Crear aplicación* (tipo "Pagos online", producto Checkout Pro).
   - Copiar el **Access Token de prueba** (después, el de producción).
3. **MiCorreo** (correoargentino.com.ar/MiCorreo) con el mismo CUIT.
   - Pedir las **credenciales de la API** por el formulario de contacto de MiCorreo (prueba y producción por separado).
   - Cargar saldo para pagar las etiquetas, o tener a mano tarjeta / Mercado Pago.
   - Preguntarle a Correo las **condiciones para enviar cuchillos**.
4. **WhatsApp** exclusivo de la empresa para recibir comprobantes.
5. **Supabase** (supabase.com, región São Paulo) y **Vercel** (plan Pro: el gratis no permite uso comercial).

## 2. Base de datos (Supabase → SQL Editor)

Ejecutar en orden los archivos de `supabase/migrations/` (ver README, sección 2; el último es `20261130010000_seguridad_panel.sql`), después `supabase/seed.sql`
(las 5 categorías) y dar de alta a los socios con `supabase/admins.example.sql`.

Generar la clave del servidor (por ejemplo con `openssl rand -hex 24`) y cargar su huella:

```sql
update private.server_config set key_hash = encode(sha256(convert_to('LA_CLAVE', 'UTF8')), 'hex');
```

## 2 bis. Panel de gestión: dirección secreta y verificación en dos pasos

- **Dirección aparte y secreta.** En Vercel → Settings → Domains, agregar un alias difícil de adivinar,
  por ejemplo `lm-gestion-7k2q9x.vercel.app`, y poner esa misma dirección en `ADMIN_HOST`.
  Con eso, `lafaustina.com.ar/admin` da "No encontrado", la tienda no tiene ningún link al panel
  y Google no lo indexa. No usar `gestion.lafaustina.com.ar`: los subdominios propios quedan publicados.
- **Ingreso:** mail + contraseña (12 caracteres o más) **+ código de 6 números** de una app en el celular
  (Google Authenticator o Microsoft Authenticator). La primera vez que cada socio entra, el panel le muestra
  un QR para vincular la app. La base de datos no muestra ni deja cambiar nada si falta el código.
- Si alguien pierde el celular: en Supabase → Authentication → Users → (el socio) → borrar su factor MFA;
  al entrar de nuevo vincula el celular nuevo.
- Para quitarle el acceso a alguien: ver el final de `supabase/admins.example.sql`.

## 3. Variables de entorno (Vercel → Settings → Environment Variables)

Copiar de `.env.example`: Supabase, `SERVER_DB_KEY` (la misma clave), `SITE_URL`, `ADMIN_HOST`,
`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` y las de MiCorreo. Con `MICORREO_ENV=test` y el token de prueba
de Mercado Pago, nada cobra de verdad.

## 4. Mercado Pago: notificaciones

En la aplicación de Mercado Pago → *Webhooks*: URL `https://lafaustina.com.ar/api/webhooks/mercadopago`,
evento **Pagos**. Copiar la clave secreta en `MP_WEBHOOK_SECRET`.

## 5. Panel → Configuración

- Datos para transferencia (CBU/alias, titular, CUIT).
- **Envíos y comprobantes:** envío gratis desde `100000`, WhatsApp de comprobantes, CP de despacho `1980`.
- Contacto, dirección y horarios de retiro, y los datos del proveedor (razón social, CUIT, domicilio): son obligatorios para vender online.

## 6. Cargar productos (Panel → Productos → Nuevo)

1. Nombre, categoría, descripción y fotos.
2. Cada variante (Chico, Grande, Talle 90…): precio, precio anterior si está en oferta, **stock**,
   y el **peso embalado (kg) y las medidas de la caja (cm)**: el Correo cotiza con eso.
   Si quedan vacíos se calcula con 0,8 kg y 25×20×12 cm.
3. El stock baja solo con cada venta y vuelve si el pedido se cancela o no se paga en 48 h.
   Para sumar mercadería: Panel → Stock (ajuste) o Compras (recepción). Todo queda en Movimientos de stock.

## 7. Prueba completa antes de abrir

Con credenciales de prueba: comprar algo con Mercado Pago (tarjetas de prueba de MP), otra compra por transferencia
y otra de más de $100.000. Revisar que el pedido de MP se marque pagado solo y que el envío aparezca en
MiCorreo → Mis envíos → Pendientes. Recién ahí cambiar a credenciales de producción (`MICORREO_ENV=prod`).

## Día a día

1. Llegás a la oficina y entrás al panel: arriba dice **"Hay que armar N pedidos"** con el destino de cada uno.
2. Botón **"Imprimir etiquetas del Correo"**: abre MiCorreo → Mis envíos → Pendientes → seleccionar todo → pagar → imprimir en la térmica 10×15.
3. Panel → **Depósito → Imprimir hojas de armado**: lo que va en cada caja.
4. Armar con el escáner (Panel → Depósito → Armar), pegar la etiqueta del Correo y cargar el número de seguimiento al despachar.
5. Transferencias: cuando llega un comprobante al WhatsApp, verificar en el banco y marcar el pedido como **Pagado** (eso lo carga solo en MiCorreo).
