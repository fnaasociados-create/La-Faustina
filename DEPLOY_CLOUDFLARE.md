# Publicar La Faustina en Cloudflare (gratis)

La tienda y el panel siguen siendo **el mismo código y la misma base de Supabase**, como en Netlify.
Lo único que cambia es quién los publica. La seguridad no cambia:

- En el dominio de la tienda, `/admin` da "No encontrado". El panel solo responde en su dirección aparte (`ADMIN_HOST`).
- El panel sigue pidiendo email, contraseña y el código de 6 números del celular.
- Supabase solo deja leer o cambiar datos del panel a los socios con el segundo paso hecho (RLS).

Se publica en **un solo Worker** de Cloudflare con dos direcciones:

| Dirección | Qué muestra |
|---|---|
| `lafaustinaar.com` (dominio propio) | La tienda |
| `la-faustina-2x0owd.<tu-subdominio>.workers.dev` | El panel (va en `ADMIN_HOST`) |

La dirección `*.workers.dev` usa un certificado comodín, así que no aparece en los registros públicos de certificados
(por eso es mejor que un subdominio propio tipo `gestion.lafaustinaar.com`).

> Cada publicación en Netlify gasta créditos en **cada uno** de los 4 sitios conectados al repositorio.
> Hacé el paso 1 **antes** de aceptar cambios en GitHub, para no gastar más.

## 1. Frenar las publicaciones de Netlify (sin borrar nada todavía)

En Netlify, para cada sitio (`la-faustina`, `lafaustinatienda`, `lf-gestion-r8w3p5`, `lf-gestion-k7q2x9m4`):
**Project configuration → Build & deploy → Continuous deployment → Build settings → Configure → Stop builds**.

La tienda y el panel actuales siguen funcionando igual mientras tanto.

## 2. Copiar las variables de Netlify

En Netlify, en el sitio de la **tienda** y en el del **panel**: **Project configuration → Environment variables**.
Anotá los valores de:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SERVER_DB_KEY`
- `SITE_URL` (debería ser `https://lafaustinaar.com`)
- `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` (si usan Mercado Pago)
- `MICORREO_*` (si usan la API de Correo Argentino)

No hace falta copiar `ADMIN_HOST`: en Cloudflare es otra dirección (paso 4).

## 3. Crear el Worker conectado a GitHub

En Cloudflare: **Workers & Pages → Create → Workers → Import a repository → GitHub** y elegí `La-Faustina`.

- **Project name:** `la-faustina-2x0owd` (tiene que ser igual al `name` de `wrangler.jsonc`).
- **Production branch:** `main`.
- **Build command:** `npx opennextjs-cloudflare build`
- **Deploy command:** `npx opennextjs-cloudflare deploy`
- **Builds for non-production branches:** desactivado.
- **Build variables** (Settings → Build → Variables and secrets): `NEXT_PUBLIC_SUPABASE_URL` y
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` con los valores de Netlify. Se usan al armar la web.

## 4. Variables del Worker

En el Worker: **Settings → Variables and Secrets → Add**:

| Nombre | Tipo | Valor |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Text | el de Netlify |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Text | el de Netlify |
| `SITE_URL` | Text | `https://lafaustinaar.com` |
| `ADMIN_HOST` | Text | la dirección `la-faustina-2x0owd.<tu-subdominio>.workers.dev` que muestra Cloudflare en **Settings → Domains & Routes** (sin `https://`) |
| `SERVER_DB_KEY` | **Secret** | el de Netlify |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | **Secret** | los de Netlify |
| `MICORREO_API_USER`, `MICORREO_API_PASSWORD`, `MICORREO_EMAIL`, `MICORREO_PASSWORD` | **Secret** | los de Netlify |
| `MICORREO_ENV`, `MICORREO_CUSTOMER_ID` | Text | los de Netlify |

Después de cargarlas, en **Deployments** volvé a correr el último build (o aceptá un cambio en GitHub).

## 5. Probar el panel en su dirección nueva

Abrí `https://la-faustina-2x0owd.<tu-subdominio>.workers.dev/admin`, entrá con email, contraseña y código,
y revisá que estén los productos, los pedidos y la caja.

## 6. Pasar el dominio de la tienda a Cloudflare

El dominio `lafaustinaar.com` ya está en tu cuenta de Cloudflare.

1. En **DNS → Records** de `lafaustinaar.com`, anotá y borrá los registros que apuntan a Netlify
   (los `A`, `AAAA` o `CNAME` de `lafaustinaar.com` y `www`). No toques los de mail (`MX`, `TXT`).
2. En el Worker: **Settings → Domains & Routes → Add → Custom domain** → `lafaustinaar.com`. Repetí con `www.lafaustinaar.com`.
3. Abrí `https://lafaustinaar.com` y probá una compra hasta el pago, y que `https://lafaustinaar.com/admin` diga "No encontrado".

Si algo falla, volvé a poner los registros DNS anotados y la tienda vuelve a Netlify.

## 7. Cerrar Netlify

Cuando todo ande unos días, en Netlify borrá los 4 sitios (**Project configuration → Danger zone → Delete project**)
y, si querés, desconectá la app de Netlify de GitHub. El archivo `netlify.toml` del repositorio se puede borrar después.

## Desarrollo local con el entorno de Cloudflare

- `npm run dev`: como siempre.
- `npm run cf:preview`: arma la web como en Cloudflare y la abre en `http://localhost:8787`
  (las variables van en un archivo `.dev.vars`, que no se sube a GitHub).
