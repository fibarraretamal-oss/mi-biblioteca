import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { removeCover } from '../data/covers';
import * as db from '../data/database';
import { useLibrary } from '../state/Library';
import { onLocalChange } from './changes';
import { explain, isOffline, supabase } from './client';
import { LoginNeeded, nameFor, syncOnce } from './engine';

const EVERY = 60_000;
const RETRY = 15_000;
const AFTER_CHANGE = 1_500;

export interface Account {
  id: string;
  email: string;
  name: string;
}

export interface Partner {
  id: string;
  name: string;
}

interface Sync {
  account: Account | null;
  partner: Partner | null;
  inviteCode: string | null;
  state: 'idle' | 'syncing' | 'offline' | 'error' | 'login';
  error: string | null;
  lastSync: number | null;
  syncNow: () => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  /** Los libros quedan en este equipo; solo deja de sincronizar. */
  signOut: () => Promise<void>;
  createInvite: () => Promise<void>;
  acceptInvite: (code: string) => Promise<void>;
  leavePartner: () => Promise<void>;
}

const Context = createContext<Sync | null>(null);

async function readPartner(): Promise<Partner | null> {
  const id = await db.getMeta('partner.id');
  return id ? { id, name: (await db.getMeta('partner.name')) ?? 'Otra persona' } : null;
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { reload, phase } = useLibrary();
  const [account, setAccount] = useState<Account | null>(null);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [state, setState] = useState<Sync['state']>('idle');
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);

  const active = useRef(false);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useRef<() => Promise<void>>(async () => undefined);

  const schedule = useCallback((delay: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void run.current(), delay);
  }, []);

  run.current = () => {
    if (!active.current) return Promise.resolve();
    if (running.current) {
      // Ya hay una pasada en curso: al terminar se hace otra, para incluir lo recién cambiado.
      again.current = true;
      return running.current;
    }
    const pass = async () => {
      let next = EVERY;
      setState('syncing');
      try {
        do {
          again.current = false;
          const result = await syncOnce();
          if (result.changed) await reload();
          setInviteCode(result.code);
        } while (again.current && active.current);
        setPartner(await readPartner());
        setLastSync(Date.now());
        setError(null);
        setState('idle');
      } catch (e) {
        // Lo que alcanzó a bajar antes del corte ya está guardado.
        await reload().catch(() => undefined);
        if (e instanceof LoginNeeded || (e as { name?: string }).name === 'AuthApiError') {
          setState('login');
        } else {
          setState(isOffline(e) ? 'offline' : 'error');
          setError(explain(e));
          next = RETRY;
        }
      } finally {
        running.current = null;
        if (active.current && AppState.currentState !== 'background') schedule(next);
      }
    };
    running.current = pass();
    return running.current;
  };

  useEffect(() => {
    if (phase !== 'ready') return;
    let alive = true;
    void (async () => {
      const saved = await db.getMeta('account');
      const last = await db.getMeta('sync.last');
      const linked = await readPartner();
      if (!alive || !saved) return;
      setAccount(JSON.parse(saved) as Account);
      setLastSync(last ? Number(last) : null);
      setPartner(linked);
      active.current = true;
      void run.current();
    })();
    return () => { alive = false; };
  }, [phase]);

  useEffect(() => {
    const stopListening = onLocalChange(() => {
      if (active.current) schedule(AFTER_CHANGE);
    });
    const subscription = AppState.addEventListener('change', (now) => {
      if (now === 'active') void run.current();
      // Al salir de la app se intenta subir lo pendiente antes de que el sistema la detenga.
      else if (now === 'background' && timer.current) {
        clearTimeout(timer.current);
        void run.current();
      }
    });
    const online = () => void run.current();
    globalThis.window?.addEventListener?.('online', online);
    return () => {
      stopListening();
      subscription.remove();
      globalThis.window?.removeEventListener?.('online', online);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [schedule]);

  const value = useMemo<Sync>(() => {
    const enter = async (user: { id: string; email?: string; user_metadata?: { name?: unknown } }) => {
      const covers = await db.adoptAccount(user.id);
      covers.forEach(removeCover);
      const next: Account = { id: user.id, email: user.email ?? '', name: nameFor(user) };
      await db.setMeta('account', JSON.stringify(next));
      await reload();
      setAccount(next);
      setPartner(await readPartner());
      active.current = true;
      await run.current();
    };
    /** Si en este equipo hay libros de otra cuenta sin subir, no se puede entrar con una distinta. */
    const guard = async (user: { id: string }) => {
      const owner = await db.getMeta('account.id');
      if (owner && owner !== user.id && (await db.countPending()) > 0) {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error('En este equipo hay cambios sin sincronizar de otra cuenta. Entra primero con ella para no perderlos.');
      }
    };
    const act = async (call: PromiseLike<{ error: unknown }>) => {
      const { error: failure } = await call;
      if (failure) throw new Error(explain(failure));
      await run.current();
    };

    return {
      account, partner, inviteCode, state, error, lastSync,
      syncNow: () => run.current(),
      signUp: async (name, email, password) => {
        const { data, error: failure } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
        if (failure) throw new Error(explain(failure));
        if (!data.session || !data.user) throw new Error('Falta desactivar "Confirm email" en Supabase.');
        await guard(data.user);
        await enter(data.user);
      },
      signIn: async (email, password) => {
        const { data, error: failure } = await supabase.auth.signInWithPassword({ email, password });
        if (failure) throw new Error(explain(failure));
        await guard(data.user);
        await enter(data.user);
      },
      signOut: async () => {
        active.current = false;
        if (timer.current) clearTimeout(timer.current);
        await running.current?.catch(() => undefined);
        await supabase.auth.signOut({ scope: 'local' });
        await db.setMeta('account', null);
        (await db.setPartner(null, null)).unusedCovers.forEach(removeCover);
        await reload();
        setAccount(null);
        setPartner(null);
        setInviteCode(null);
        setError(null);
        setState('idle');
      },
      createInvite: () => act(supabase.rpc('create_invite')),
      acceptInvite: (code) => act(supabase.rpc('accept_invite', { invite_code: code })),
      leavePartner: () => act(supabase.rpc('leave_link')),
    };
  }, [account, partner, inviteCode, state, error, lastSync, reload]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSync(): Sync {
  const value = useContext(Context);
  if (!value) throw new Error('useSync debe usarse dentro de SyncProvider');
  return value;
}
