import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getMeta, setMeta } from '../data/database';
import { genresOf, normalize, SORT_NAME } from '../domain/books';
import type { GenreMatch, SortKey } from '../domain/books';
import type { Book } from '../domain/types';
import { colors, radius, TOUCH } from '../theme';
import { IconButton } from './Button';
import { Chip } from './Chip';
import { OptionSheet } from './OptionSheet';

export interface ListState {
  query: string;
  setQuery: (text: string) => void;
  /** Géneros elegidos que existen en la lista actual. */
  genres: string[];
  available: string[];
  setGenres: (genres: string[]) => void;
  match: GenreMatch;
  setMatch: (match: GenreMatch) => void;
  sort: SortKey;
  setSort: (sort: SortKey) => void;
  sorts: SortKey[];
  filtering: boolean;
}

/** Búsqueda, géneros y orden de una lista. El orden se recuerda por separado para cada una. */
export function useListState(name: string, books: Book[], sorts: SortKey[]): ListState {
  const [query, setQuery] = useState('');
  const [picked, setGenres] = useState<string[]>([]);
  const [match, setMatch] = useState<GenreMatch>('all');
  const [sort, setSort] = useState<SortKey>(sorts[0]);

  useEffect(() => {
    let alive = true;
    getMeta(`ui.sort.${name}`)
      .then((saved) => { if (alive && saved && sorts.includes(saved as SortKey)) setSort(saved as SortKey); })
      .catch(() => undefined);
    return () => { alive = false; };
    // Las opciones de cada lista son fijas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  const available = useMemo(() => genresOf(books), [books]);
  // Si el último libro de un género salió de la lista, ese filtro deja de aplicarse.
  const genres = useMemo(() => {
    const present = new Set(available.map(normalize));
    return picked.filter((g) => present.has(normalize(g)));
  }, [picked, available]);

  return {
    query, setQuery, genres, available, setGenres, match, setMatch, sort, sorts,
    setSort: (next) => {
      setSort(next);
      setMeta(`ui.sort.${name}`, next).catch(() => undefined);
    },
    filtering: query.trim() !== '' || genres.length > 0,
  };
}

export function ListTools({ state }: { state: ListState }) {
  const [sorting, setSorting] = useState(false);
  const { query, setQuery, genres, setGenres, available, match, setMatch, sort, setSort, sorts } = state;
  const toggle = (g: string) => setGenres(genres.includes(g) ? genres.filter((x) => x !== g) : [...genres, g]);

  return (
    <>
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.blue} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar título, autor o género"
          placeholderTextColor={colors.textSoft}
          accessibilityLabel="Buscar por título, autor o género"
          returnKeyType="search"
          autoCorrect={false}
          style={styles.input}
        />
        {query !== '' && <IconButton icon="close-circle" label="Borrar búsqueda" color={colors.textSoft} onPress={() => setQuery('')} />}
      </View>

      {available.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row} style={styles.scroll}>
          <Chip label="Todos" selected={genres.length === 0} onPress={() => setGenres([])} />
          {available.map((g) => <Chip key={g} label={g} selected={genres.includes(g)} onPress={() => toggle(g)} />)}
        </ScrollView>
      )}
      {genres.length > 1 && (
        <View style={styles.match}>
          <Chip label="Que tengan todos" selected={match === 'all'} onPress={() => setMatch('all')} />
          <Chip label="Que tengan alguno" selected={match === 'any'} onPress={() => setMatch('any')} />
        </View>
      )}

      <Pressable accessibilityRole="button" accessibilityLabel={`Ordenar. Ahora: ${SORT_NAME[sort]}`} onPress={() => setSorting(true)} style={({ pressed }) => [styles.sort, pressed && { opacity: 0.6 }]}>
        <Ionicons name="swap-vertical" size={18} color={colors.blue} />
        <Text style={styles.sortLabel}>{SORT_NAME[sort]}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.blue} />
      </Pressable>
      {sorting && (
        <OptionSheet
          title="Ordenar por"
          onClose={() => setSorting(false)}
          options={sorts.map((key) => ({
            label: SORT_NAME[key],
            detail: key === 'grouped' ? 'Junta los libros con el mismo título o uno muy parecido.' : undefined,
            selected: key === sort,
            onPress: () => setSort(key),
          }))}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, minHeight: TOUCH + 4, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.control,
  },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 10 },
  scroll: { marginHorizontal: -16, flexGrow: 0 },
  row: { gap: 8, paddingHorizontal: 16 },
  match: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36 },
  sortLabel: { color: colors.blue, fontSize: 15, fontWeight: '600' },
});
