import type { Status } from './domain/types';

export type RootStack = {
  Tabs: undefined;
  /** Con bookId edita; sin él, agrega un libro nuevo a la sección indicada. */
  Form: { bookId?: string; status: Status };
  Detail: { bookId: string };
  Review: { bookId: string; justFinished?: boolean };
  Settings: undefined;
  Goal: undefined;
  Counts: { scope?: 'mine' | 'theirs' | 'both' } | undefined;
  Account: undefined;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStack {}
  }
}
