/**
 * Verifica que el archivo sea realmente una imagen JPG, PNG o WebP mirando
 * su firma binaria (no alcanza con el tipo que declara el navegador).
 */
export function sniffImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function assertRealImage(file: File): Promise<void> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const real = sniffImageType(head);
  if (!real || real !== file.type) {
    const { StoreError } = await import("@/lib/data/types");
    throw new StoreError("INVALID_ORDER", "El archivo no es una imagen JPG, PNG o WebP válida.");
  }
}
