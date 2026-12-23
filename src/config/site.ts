/**
 * Datos generales de la tienda.
 *
 * Nombre definido por los socios: La Faustina. Los datos comerciales (contacto, datos de
 * transferencia, dirección de retiro) NO van acá: se cargan desde el panel
 * en Configuración y se guardan en la base.
 */
export const site = {
  name: "La Faustina",
  nameIsProvisional: false,
  tagline: "Artículos criollos, camperos y de talabartería",
  description:
    "Mates, materas, yerberas, cuchillos y artículos de cuero. Despachamos desde Brandsen, Buenos Aires, a toda la Argentina.",
  origin: "Brandsen, Buenos Aires",
  currency: "ARS",
  locale: "es-AR",
  orderPrefix: "LF-",
  /** Dominio público de la tienda. Se usa para Google (mapa del sitio) y la vista previa al compartir. */
  url: "https://lafaustinaar.com",
} as const;

/** Panel de MiCorreo (Correo Argentino): ahí se pagan e imprimen las etiquetas de envío. */
export const MICORREO_URL = "https://www.correoargentino.com.ar/MiCorreo/public/";

export const PROVINCES = [
  "Buenos Aires",
  "Ciudad Autónoma de Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego, Antártida e Islas del Atlántico Sur",
  "Tucumán",
] as const;
