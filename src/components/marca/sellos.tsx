/**
 * Marca de La Faustina ("lf") y propuestas anteriores de sello de hacienda.
 * Diseñadas como una marca a fuego real: trazo de grosor parejo, extremos
 * redondeados y pocos elementos, para que funcionen a 16 px, estampadas con
 * sello de goma y quemadas en cuero. Usan currentColor.
 */

export type SelloId = "lf" | "corrida" | "rodeo" | "rama" | "pompon" | "c1" | "c2" | "c3" | "c4" | "c5" | "c6";

export const SELLOS: { id: SelloId; nombre: string; idea: string }[] = [
  {
    id: "lf",
    nombre: "La Faustina · arco con L y F",
    idea: "Marca elegida: un arco limpio arriba, como techo o copa; de él baja la F con su brazo ondulado, y la L, más baja y separada, a su lado. Trazo de fierro doblado.",
  },
  {
    id: "corrida",
    nombre: "A · Marca corrida L M",
    idea: "La L y la M dibujadas de un solo trazo, como las marcas de ganado que se hacen con un único fierro. Se lee como monograma y es muy difícil de copiar sin que se note.",
  },
  {
    id: "rodeo",
    nombre: "B · M barra en rodeo",
    idea: "Una M con una barra debajo, dentro de un círculo. Es la gramática clásica de las marcas: la barra y el círculo son modificadores tradicionales. Funciona como sello de calidad.",
  },
  {
    id: "rama",
    nombre: "C · Rama de mimosa",
    idea: "Una rama arqueada con sus pompones, la flor de la mimosa llevada a un trazo de fierro. Cuenta el nombre sin escribirlo y se reconoce aunque no se lea.",
  },
  {
    id: "pompon",
    nombre: "D · M en pompón (propuesta libre)",
    idea: "Une las dos ideas: la M de la marca de hacienda rodeada por un anillo de trazos cortos que evoca el pompón de la flor de mimosa. Es sello, inicial y flor a la vez; ninguna otra marca del rubro tiene algo así.",
  },
];

/** Segunda ronda: variantes de la línea C (rama / hoja de mimosa). */
export const SELLOS_R3: { id: SelloId; nombre: string; idea: string }[] = [
  {
    id: "c5",
    nombre: "C5 · Rama en L con m",
    idea: "Mezcla de C1 y C2: el tallo curvo baja y dobla formando la L; el pie se ondula en dos arcos que dibujan una m cursiva. Arriba, los pompones y una hoja de mimosa. L, M y planta en un solo fierro.",
  },
  {
    id: "c6",
    nombre: "C6 · Rama en L con M de pompones",
    idea: "Un solo fierro corrido: el pie y el tallo curvo forman la L, y el tallo sigue hacia arriba dibujando la M, con pompones en las dos puntas. A un costado, la hoja de mimosa. Es la más limpia y la que mejor se lee chica.",
  },
];

export const SELLOS_R2: { id: SelloId; nombre: string; idea: string }[] = [
  {
    id: "c1",
    nombre: "C1 · Rama refinada",
    idea: "La rama que les gustó, con la curva más tensa y cinco pompones alternados de igual tamaño. Más equilibrada y legible chica.",
  },
  {
    id: "c2",
    nombre: "C2 · Rama en L",
    idea: "El tallo baja y dobla en el pie formando una L, la inicial de La Mimosa. Las ramas con pompones salen del tallo. Es inicial y planta a la vez, como una marca de hacienda con letra.",
  },
  {
    id: "c3",
    nombre: "C3 · Hoja de mimosa",
    idea: "La hoja compuesta de la mimosa: un nervio central curvo con pares de foliolos que se achican hacia la punta. Muy simple y elegante, recuerda a una pluma.",
  },
  {
    id: "c4",
    nombre: "C4 · Rama con hoja",
    idea: "Tres pompones arriba y una hoja de foliolos a un costado. Es la versión más reconocible como planta de mimosa, sin perder el trazo de fierro.",
  },
];

export function SelloMark({ id, stroke = 8 }: { id: SelloId; stroke?: number }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: stroke,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (id) {
    case "lf":
      // Diseñada en un cuadro de -130..130; se lleva al cuadro de 0..100 del sello.
      return (
        <g transform="translate(50.47 53.3) scale(0.472)">
          <path
            {...common}
            strokeWidth={stroke}
            d="M-64,-40 C-44,-90 44,-92 62,-52 M6,-80 C12,-40 4,10 8,58 M8,-8 C22,-18 38,-4 54,-14 M-42,-26 C-36,4 -42,44 -46,76 C-34,82 -20,82 -8,78"
          />
        </g>
      );
    case "corrida":
      return <path {...common} d="M22 18 V82 H44 V34 L61 62 L78 34 V82" />;
    case "rodeo":
      return (
        <g {...common}>
          <circle cx="50" cy="50" r="40" />
          <path d="M31 60 V32 L50 51 L69 32 V60" />
          <path d="M31 72 H69" />
        </g>
      );
    case "rama":
      return (
        <g>
          <g {...common}>
            <path d="M30 90 C36 66 50 44 74 22" />
            <path d="M41 63 L25 57" />
            <path d="M50 49 L66 52" />
            <path d="M60 37 L52 24" />
          </g>
          <g fill="currentColor">
            <circle cx="20" cy="55" r={stroke * 0.85} />
            <circle cx="71" cy="53" r={stroke * 0.85} />
            <circle cx="50" cy="18" r={stroke * 0.85} />
            <circle cx="78" cy="19" r={stroke * 0.85} />
          </g>
        </g>
      );
    case "c5": {
      const leaf = [[21, 44, 6], [17, 38, 5.5], [14, 32, 4.5]]
        .map(([x, y, l]) => `M${x} ${y} l${-l * 0.2} ${l} M${x} ${y} l${l * 0.75} ${-l * 0.55}`)
        .join(" ");
      return (
        <g>
          <g {...common}>
            <path d="M36 12 C30 36 29 58 31 74 C32 82 35 85 40 85 C43 72 51 72 53 85 C55 72 63 72 65 85 L80 85" />
            <path d="M32 40 C40 36 46 30 52 22" />
            <path d="M31 56 C24 51 18 42 13 30" strokeWidth={stroke * 0.8} />
            <path d={leaf} strokeWidth={stroke * 0.6} />
          </g>
          <g fill="currentColor">
            {[[37, 8], [56, 17]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={stroke * 0.8} />
            ))}
          </g>
        </g>
      );
    }
    case "c6": {
      // Un solo fierro corrido: pie de la L -> tallo curvo -> M en lo alto, con pompones en las puntas.
      const leaf = [[23, 66, 6], [19, 60, 5.5], [16, 54, 4.5]]
        .map(([x, y, l]) => `M${x} ${y} l${-l * 0.25} ${l} M${x} ${y} l${l * 0.7} ${-l * 0.6}`)
        .join(" ");
      return (
        <g>
          <g {...common}>
            <path d="M80 86 L41 86 C35 86 31 83 30 76 C28 64 28 52 31 40 L44 22 L55 40 L68 22" />
            <path d="M29 70 C24 66 19 58 15 50" strokeWidth={stroke * 0.8} />
            <path d={leaf} strokeWidth={stroke * 0.6} />
          </g>
          <g fill="currentColor">
            {[[46, 15], [71, 15]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={stroke * 0.8} />
            ))}
          </g>
        </g>
      );
    }
    case "c1":
      return (
        <g>
          <g {...common}>
            <path d="M34 92 C38 66 52 42 72 16" />
            <path d="M40 70 L22 64" />
            <path d="M46 56 L64 58" />
            <path d="M53 43 L39 35" />
            <path d="M61 31 L74 36" />
          </g>
          <g fill="currentColor">
            {[[17, 62], [69, 59], [34, 31], [79, 38], [75, 12]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={stroke * 0.8} />
            ))}
          </g>
        </g>
      );
    case "c2":
      return (
        <g>
          <g {...common}>
            <path d="M34 14 V84 H72" />
            <path d="M34 62 L52 54" />
            <path d="M34 42 L52 34" />
            <path d="M34 26 L18 18" />
          </g>
          <g fill="currentColor">
            {[[58, 51], [58, 31], [13, 15], [80, 84]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={stroke * 0.8} />
            ))}
          </g>
        </g>
      );
    case "c3": {
      // Nervio curvo + pares de foliolos decrecientes.
      const pts = [
        [44, 78, 13], [47, 66, 12], [51, 54, 10.5], [56, 43, 9], [61, 33, 7], [67, 25, 5],
      ];
      const leaflets = pts
        .map(([x, y, l]) => `M${x} ${y} l${-l} ${-l * 0.55} M${x} ${y} l${l * 0.9} ${-l * 0.75}`)
        .join(" ");
      return (
        <g {...common}>
          <path d="M40 92 C44 70 54 42 72 18" />
          <path d={leaflets} strokeWidth={stroke * 0.75} />
        </g>
      );
    }
    case "c4": {
      // Hoja lateral: nervio secundario con pares de foliolos simétricos.
      const leaf = [[38, 66, 7], [33, 59, 6.5], [29, 51, 5.5], [27, 44, 4.5]]
        .map(([x, y, l]) => `M${x} ${y} l${-l} ${l * 0.15} M${x} ${y} l${l * 0.35} ${-l * 0.9}`)
        .join(" ");
      return (
        <g>
          <g {...common}>
            <path d="M48 92 C48 72 51 52 60 30" />
            <path d="M48 76 C40 70 31 58 27 40" strokeWidth={stroke * 0.8} />
            <path d={leaf} strokeWidth={stroke * 0.6} />
            <path d="M56 44 L72 38" />
            <path d="M60 30 L54 17" />
          </g>
          <g fill="currentColor">
            {[[78, 35], [64, 22], [51, 11]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={stroke * 0.85} />
            ))}
          </g>
        </g>
      );
    }
    case "pompon": {
      const ticks = Array.from({ length: 20 }, (_, i) => {
        const a = (i * Math.PI * 2) / 20 - Math.PI / 2;
        return `M${(50 + Math.cos(a) * 33).toFixed(1)} ${(50 + Math.sin(a) * 33).toFixed(1)} L${(50 + Math.cos(a) * 43).toFixed(1)} ${(50 + Math.sin(a) * 43).toFixed(1)}`;
      }).join(" ");
      return (
        <g {...common}>
          <path d={ticks} strokeWidth={stroke * 0.7} />
          <path d="M33 64 V37 L50 54 L67 37 V64" />
        </g>
      );
    }
  }
}

/** Sello solo, a cualquier tamaño. */
export function Sello({ id, size = 64, stroke, className = "", title }: { id: SelloId; size?: number; stroke?: number; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <SelloMark id={id} stroke={stroke} />
    </svg>
  );
}

/** Simulación de estampado con sello de goma sobre papel kraft. */
export function SelloEstampado({ id, size = 220, uid }: { id: SelloId; size?: number; uid: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="Simulación de estampado sobre kraft">
      <defs>
        <filter id={`kraft-${uid}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="7" />
          <feColorMatrix values="0 0 0 0 0.62  0 0 0 0 0.47  0 0 0 0 0.30  0 0 0 0.35 0" />
          <feComposite in2="SourceGraphic" operator="in" />
          <feBlend in2="SourceGraphic" mode="multiply" />
        </filter>
        <filter id={`tinta-${uid}`}>
          <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="11" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="1" seed="4" result="m" />
          <feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 2.1" result="mask" />
          <feComposite in="d" in2="mask" operator="in" />
        </filter>
      </defs>
      <rect width="100" height="100" fill="#c9a679" filter={`url(#kraft-${uid})`} />
      <g transform="translate(18 18) scale(0.64) rotate(-4 50 50)" style={{ color: "#241c17" }} opacity="0.88" filter={`url(#tinta-${uid})`}>
        <SelloMark id={id} stroke={9} />
      </g>
    </svg>
  );
}

/** Simulación de marca quemada en cuero. */
export function SelloQuemado({ id, size = 220, uid }: { id: SelloId; size?: number; uid: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="Simulación de marca quemada en cuero">
      <defs>
        <filter id={`cuero-${uid}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.45" numOctaves="4" seed="2" />
          <feColorMatrix values="0 0 0 0 0.30  0 0 0 0 0.17  0 0 0 0 0.08  0 0 0 0.45 0" />
          <feComposite in2="SourceGraphic" operator="in" />
          <feBlend in2="SourceGraphic" mode="multiply" />
        </filter>
        <filter id={`fuego-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="ancho" />
          <feGaussianBlur in="ancho" stdDeviation="2.2" result="halo" />
          <feFlood floodColor="#3a1f0c" floodOpacity="0.75" />
          <feComposite in2="halo" operator="in" result="aura" />
          <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="9" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.4" result="nucleo" />
          <feMerge>
            <feMergeNode in="aura" />
            <feMergeNode in="nucleo" />
          </feMerge>
        </filter>
      </defs>
      <rect width="100" height="100" fill="#8d5a33" filter={`url(#cuero-${uid})`} />
      <g transform="translate(20 20) scale(0.6)" style={{ color: "#1e1008" }} filter={`url(#fuego-${uid})`}>
        <SelloMark id={id} stroke={7.5} />
      </g>
    </svg>
  );
}

/** Ángulo para que el texto hasta el primer " · " quede centrado arriba del anillo. */
function ringRotation(texto: string) {
  const n = texto.indexOf(" ·");
  if (n < 0) return 0;
  // el anillo arranca a la izquierda (180°) y avanza en sentido horario; arriba es 270°
  const center = ((n / 2) / texto.length) * 360;
  return 90 - center;
}

/** Sello circular para estampar: símbolo al centro y texto en anillo. */
export function SelloCircular({ id, size = 220, uid, texto = "LA FAUSTINA · BRANDSEN · BUENOS AIRES · ", fontFamily }: { id: SelloId; size?: number; uid: string; texto?: string; fontFamily?: string }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={`Sello circular ${texto}`}>
      <defs>
        <path id={`anillo-${uid}`} d="M100 100 m-74 0 a74 74 0 1 1 148 0 a74 74 0 1 1 -148 0" />
      </defs>
      <circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" strokeWidth="4" />
      <circle cx="100" cy="100" r="58" fill="none" stroke="currentColor" strokeWidth="2.5" />
      {/* Girado para que la primera palabra (el nombre) quede centrada arriba. */}
      <text fill="currentColor" transform={`rotate(${ringRotation(texto)} 100 100)`} style={{ fontFamily, fontSize: 17, letterSpacing: "0.22em" }}>
        <textPath href={`#anillo-${uid}`} startOffset="0" textLength={458} lengthAdjust="spacing">{texto}</textPath>
      </text>
      <g transform="translate(62 62) scale(0.76)">
        <SelloMark id={id} stroke={8} />
      </g>
    </svg>
  );
}
