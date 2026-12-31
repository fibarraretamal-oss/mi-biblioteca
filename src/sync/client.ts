import { createClient } from '@supabase/supabase-js';
import { getMeta, setMeta } from '../data/database';

// La clave publicable está hecha para ir dentro de la app: los permisos los controla la base de datos.
const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://ssawndsdxlkzlegrnuib.supabase.co';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_8jI_R_5PH-EHjaUYWDaqeQ_BdRhdIpv';
const TIMEOUT = 30_000;

/** Sin un límite de tiempo, una conexión a medias dejaría la sincronización esperando para siempre. */
const fetchWithTimeout: typeof fetch = async (input, init) => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    return await fetch(input, { ...init, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
};

/** Descarga directa a bytes: en el teléfono es más confiable que pasar por Blob. Devuelve null si no existe. */
export async function downloadFile(path: string, token: string): Promise<Uint8Array | null> {
  const response = await fetchWithTimeout(`${URL}/storage/v1/object/authenticated/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  });
  if (response.status === 400 || response.status === 404) return null;
  if (!response.ok) throw Object.assign(new Error(`No se pudo bajar una portada (${response.status}).`), { status: response.status });
  return new Uint8Array(await response.arrayBuffer());
}

export const supabase = createClient(URL, KEY, {
  auth: {
    storage: {
      getItem: (key: string) => getMeta(`session.${key}`),
      setItem: (key: string, value: string) => setMeta(`session.${key}`, value),
      removeItem: (key: string) => setMeta(`session.${key}`, null),
    },
    persistSession: true,
    autoRefreshToken: false, // Se renueva sola al pedir la sesión en cada sincronización.
    detectSessionInUrl: false,
  },
  global: { fetch: fetchWithTimeout },
});

const OLD_DATABASE = 'Falta ejecutar en Supabase el script de la base de datos de esta versión.';

/** Mensaje para el usuario a partir de un error de Supabase o de la red. */
export function explain(error: unknown): string {
  const e = (error ?? {}) as { code?: string; name?: string; message?: string; status?: number };
  const byCode: Record<string, string> = {
    invalid_credentials: 'El correo o la contraseña no son correctos.',
    user_already_exists: 'Ya existe una cuenta con ese correo. Usa "Entrar".',
    email_exists: 'Ya existe una cuenta con ese correo. Usa "Entrar".',
    weak_password: 'La contraseña es muy débil. Usa al menos 8 caracteres.',
    signup_disabled: 'El registro de cuentas nuevas está cerrado.',
    email_address_invalid: 'Ese correo no es válido.',
    email_not_confirmed: 'Falta desactivar "Confirm email" en Supabase.',
    over_request_rate_limit: 'Demasiados intentos. Espera unos minutos.',
    PGRST202: OLD_DATABASE,
    PGRST204: OLD_DATABASE,
    PGRST205: OLD_DATABASE,
  };
  if (e.code && byCode[e.code]) return byCode[e.code];
  if (e.code === 'P0001' && e.message) return e.message;
  if (isOffline(error)) return 'No hay conexión con el servidor.';
  return e.message ? `Error del servidor: ${e.message}` : 'Ocurrió un error inesperado.';
}

export function isOffline(error: unknown): boolean {
  const e = (error ?? {}) as { name?: string; message?: string; status?: number };
  return e.name === 'AuthRetryableFetchError' || e.name === 'AbortError' || e.name === 'TypeError'
    || /fetch|network|abort|timeout/i.test(e.message ?? '');
}
