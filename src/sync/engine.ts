import { listCovers, readCover, removeCover, saveCover } from '../data/covers';
import * as db from '../data/database';
import type { GoalRow, RemoteBook, RemoteMovement } from '../data/database';
import { downloadFile, supabase } from './client';

const BUCKET = 'portadas';
const PAGE = 500;
const BATCH = 100;

export class LoginNeeded extends Error {}

/** Portadas que el servidor dijo no tener; no se piden de nuevo hasta reabrir la app. */
const missingCovers = new Set<string>();

function check(error: unknown): void {
  if (error) throw error;
}

const cursorOf = async (key: string) => Number((await db.getMeta(key)) ?? 0);

function batches<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += BATCH) result.push(items.slice(i, i + BATCH));
  return result;
}

async function pullBooks(userId: string, cursorKey: string, apply: (rows: RemoteBook[], cursor: number) => Promise<db.Applied>) {
  let changed = false;
  for (;;) {
    const { data, error } = await supabase.from('books').select('*').eq('user_id', userId)
      .gt('seq', await cursorOf(cursorKey)).order('seq').limit(PAGE);
    check(error);
    const rows = (data ?? []) as RemoteBook[];
    if (rows.length === 0) return changed;
    const applied = await apply(rows, rows[rows.length - 1].seq);
    applied.unusedCovers.forEach(removeCover);
    changed ||= applied.changed;
    if (rows.length < PAGE) return changed;
  }
}

async function pullOwn(userId: string): Promise<boolean> {
  let changed = await pullBooks(userId, 'cursor.books', db.applyOwnBooks);
  for (;;) {
    const { data, error } = await supabase.from('movements').select('*').eq('user_id', userId)
      .gt('seq', await cursorOf('cursor.movements')).order('seq').limit(PAGE);
    check(error);
    const rows = (data ?? []) as RemoteMovement[];
    if (rows.length === 0) return changed;
    await db.applyOwnMovements(rows, rows[rows.length - 1].seq);
    changed = true;
    if (rows.length < PAGE) return changed;
  }
}

async function push(userId: string): Promise<boolean> {
  const pending = await db.readPending();

  // La imagen sube antes que el libro, para que nadie vea un libro con una portada que aún no existe.
  for (const file of pending.coversToUpload) {
    const bytes = await readCover(file);
    if (!bytes) continue;
    const copy = new Uint8Array(bytes); // ArrayBuffer exacto: el original puede ser parte de uno mayor.
    const { error } = await supabase.storage.from(BUCKET).upload(`${userId}/${file}`, copy.buffer, { contentType: 'image/jpeg' });
    const exists = (error as { statusCode?: string } | null)?.statusCode === '409';
    if (!exists) check(error);
    await db.markCoverUploaded(file);
  }

  for (const books of batches(pending.books)) {
    check((await supabase.from('books').upsert(books.map((b) => ({ ...b, user_id: userId, deleted: false })), { onConflict: 'user_id,id' })).error);
    await db.markPushed({ books });
  }
  for (const movements of batches(pending.movements)) {
    check((await supabase.from('movements').upsert(movements.map((m) => ({ ...m, user_id: userId })), { onConflict: 'user_id,id', ignoreDuplicates: true })).error);
    await db.markPushed({ movements });
  }
  for (const item of pending.deleted) {
    check((await supabase.from('books').update({ deleted: true, updated_at: item.at, cover_file: null, review: '' })
      .eq('user_id', userId).eq('id', item.id)).error);
    await db.markPushed({ deleted: [item] });
  }
  if (pending.goals.length > 0) {
    check((await supabase.from('goals').upsert(pending.goals.map((g) => ({ ...g, user_id: userId })), { onConflict: 'user_id,year' })).error);
    await db.markPushed({ goals: pending.goals });
  }
  if (pending.coversToDelete.length > 0) {
    check((await supabase.storage.from(BUCKET).remove(pending.coversToDelete.map((f) => `${userId}/${f}`))).error);
    await db.forgetTrash(pending.coversToDelete);
  }
  return pending.books.length + pending.deleted.length > 0;
}

async function pullGoals(userId: string, partnerId: string | null): Promise<boolean> {
  const { data, error } = await supabase.from('goals').select('user_id, year, target, updated_at');
  check(error);
  const rows = (data ?? []) as (GoalRow & { user_id: string })[];
  return db.applyGoals(rows.filter((g) => g.user_id === userId), rows.filter((g) => g.user_id === partnerId));
}

async function downloadCovers(token: string, userId: string, partnerId: string | null): Promise<boolean> {
  const have = new Set(await listCovers());
  let changed = false;
  for (const { file, partner } of await db.coversInUse()) {
    if (have.has(file) || missingCovers.has(file)) continue;
    const bytes = await downloadFile(`${BUCKET}/${partner ? partnerId : userId}/${file}`, token);
    if (!bytes) {
      missingCovers.add(file);
      continue;
    }
    await saveCover(file, bytes);
    changed = true;
  }
  return changed;
}

/** Crea el perfil con el nombre elegido al registrarse; la otra persona lo ve. */
async function ensureProfile(userId: string, name: string) {
  if ((await db.getMeta('sync.profile')) === userId) return;
  check((await supabase.from('profiles').upsert({ user_id: userId, name }, { onConflict: 'user_id', ignoreDuplicates: true })).error);
  await db.setMeta('sync.profile', userId);
}

export interface SyncResult {
  changed: boolean;
  code: string | null;
}

/** Una pasada completa: baja lo nuevo, sube lo pendiente y actualiza lo de la otra persona. */
export async function syncOnce(): Promise<SyncResult> {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  check(sessionError);
  if (!session) throw new LoginNeeded();
  const userId = session.user.id;
  if ((await db.getMeta('account.id')) !== userId) throw new LoginNeeded();

  await ensureProfile(userId, nameFor(session.user));

  let changed = await pullOwn(userId);
  // Si otro equipo guardó algo más nuevo entre medio, el servidor lo conserva y aquí se vuelve a bajar.
  if (await push(userId)) changed = (await pullOwn(userId)) || changed;

  const { data: link, error } = await supabase.rpc('link_state');
  check(error);
  const state = link as { partner_id: string | null; partner_name: string | null; code: string | null };
  const partner = await db.setPartner(state.partner_id, state.partner_name);
  partner.unusedCovers.forEach(removeCover);
  changed ||= partner.changed;
  if (state.partner_id) changed = (await pullBooks(state.partner_id, 'cursor.partner', db.applyPartnerBooks)) || changed;

  changed = (await pullGoals(userId, state.partner_id)) || changed;
  changed = (await downloadCovers(session.access_token, userId, state.partner_id)) || changed;
  await db.setMeta('sync.last', String(Date.now()));
  return { changed, code: state.code };
}

export function nameFor(user: { email?: string; user_metadata?: { name?: unknown } }): string {
  const name = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : '';
  return (name || user.email?.split('@')[0] || 'Lector').slice(0, 60);
}
