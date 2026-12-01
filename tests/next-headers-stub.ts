export async function headers() { return new Headers(); }
export async function cookies() { return { get: () => undefined, set: () => undefined, delete: () => undefined, getAll: () => [] }; }
