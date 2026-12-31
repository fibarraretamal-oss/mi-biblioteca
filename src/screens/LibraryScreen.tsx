import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookCard } from '../components/BookCard';
import { IconButton } from '../components/Button';
import { GoalCard } from '../components/GoalCard';
import { ListTools, useListState } from '../components/ListTools';
import { WorkCard } from '../components/WorkCard';
import { belongsTo, formatNumber, matches, SECTION_NAME, sortBooks, summarize } from '../domain/books';
import type { SortKey } from '../domain/books';
import { bookOf, copiesOf } from '../domain/joint';
import type { Copy } from '../domain/joint';
import type { Book, Status } from '../domain/types';
import { groupWorks } from '../domain/works';
import { useLibrary } from '../state/Library';
import { colors, fonts, radius, type, WIDE } from '../theme';

const EMPTY: Record<Status, string> = {
  inventario: 'Agrega aquí los libros que ya tienes. Desde cada uno podrás empezar a leer.',
  deseado: 'Anota los libros que quieres conseguir para no olvidarlos.',
  leyendo: 'Toca "Empezar a leer" en un libro de Mis libros y aparecerá aquí con su avance.',
  leido: 'Cuando llegues a la última página de un libro, pasará solo a esta sección.',
};

const SORTS: Record<Status, SortKey[]> = {
  inventario: ['movement', 'recent', 'oldest', 'title', 'author', 'rating', 'grouped'],
  deseado: ['movement', 'recent', 'oldest', 'title', 'author', 'grouped'],
  leyendo: ['movement', 'recent', 'oldest', 'title', 'author', 'progress'],
  leido: ['movement', 'recent', 'oldest', 'title', 'author', 'rating', 'grouped'],
};

interface Row {
  id: string;
  book: Book;
  /** Solo al ordenar sin repetir. */
  copies?: Copy[];
}

export function LibraryScreen({ status }: { status: Status }) {
  const { books, goals } = useLibrary();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const columns = width >= 1360 ? 3 : width >= WIDE ? 2 : 1;
  const { top } = useSafeAreaInsets();
  const inSection = useMemo(() => books.filter((b) => belongsTo(b, status)), [books, status]);
  const list = useListState(status, inSection, SORTS[status]);
  const { query, genres, match, sort, filtering } = list;
  const shown = useMemo<Row[]>(() => {
    const found = sortBooks(inSection.filter((b) => matches(b, query, genres, match)), sort);
    if (sort !== 'grouped') return found.map((book) => ({ id: book.id, book }));
    return groupWorks(copiesOf(found, 'mine'), bookOf).map((copies) => ({ id: copies[0].id, book: bookOf(copies[0]), copies }));
  }, [inSection, query, genres, match, sort]);
  const summary = useMemo(() => summarize(books), [books]);

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={[type.screenTitle, styles.title]} accessibilityRole="header">{SECTION_NAME[status]}</Text>
        <IconButton icon="settings-outline" label="Ajustes y respaldo" onPress={() => navigation.navigate('Settings')} />
      </View>
      <View style={styles.summary}>
        <Stat value={summary.owned} label="en inventario" />
        <View style={styles.rule} />
        <Stat value={summary.read} label={summary.read === 1 ? 'libro leído' : 'libros leídos'} />
        <View style={styles.rule} />
        <Stat value={summary.pages} label="páginas leídas" />
      </View>
      {status === 'inventario' && inSection.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Conteo por autor y editorial" onPress={() => navigation.navigate('Counts')} style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
          <Ionicons name="stats-chart-outline" size={18} color={colors.blue} />
          <Text style={styles.linkLabel}>Conteo por autor y editorial</Text>
        </Pressable>
      )}
      {status === 'leido' && <GoalCard books={books} goals={goals} />}
      {inSection.length > 0 && <ListTools state={list} />}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <FlatList
        // FlatList exige una key nueva para cambiar la cantidad de columnas.
        key={columns}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.cardRow : undefined}
        data={shown}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => <View style={{ width: `${100 / columns}%` }}>
          {item.copies && item.copies.length > 1
            ? <View style={styles.work}><WorkCard copies={item.copies} names={null} /></View>
            : <BookCard book={item.book} inventory={status === 'inventario'} />}
        </View>}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={type.title}>{filtering ? 'Sin resultados' : 'Todavía no hay libros aquí'}</Text>
            <Text style={[type.body, styles.emptyText]}>{filtering ? 'Prueba con otra palabra o quita el filtro de género.' : EMPTY[status]}</Text>
          </View>
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: top + 8, paddingBottom: 96 }}
        // La posición de los campos de página depende de que las tarjetas sigan montadas al abrir el teclado.
        removeClippedSubviews={false}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Añadir libro"
        onPress={() => navigation.navigate('Form', { status })}
        style={({ pressed }) => [styles.add, pressed && { backgroundColor: colors.pinkPressed }]}
      >
        <Ionicons name="add" size={32} color={colors.blue} />
      </Pressable>
    </KeyboardAvoidingView>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}</Text>
      <Text style={[type.small, styles.statLabel]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, gap: 14, paddingBottom: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginRight: -10 },
  title: { flex: 1 },
  summary: {
    flexDirection: 'row', backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, paddingVertical: 12,
  },
  rule: { width: 1, backgroundColor: colors.border },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  statValue: { fontFamily: fonts.title, fontSize: 22, lineHeight: 30, color: colors.text },
  statLabel: { textAlign: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 36 },
  linkLabel: { color: colors.blue, fontSize: 15, fontWeight: '600' },
  work: { marginHorizontal: 16, marginBottom: 12 },
  cardRow: { alignItems: 'flex-start' },
  empty: { paddingHorizontal: 32, paddingTop: 32, alignItems: 'center', gap: 8 },
  emptyText: { textAlign: 'center', color: colors.textSoft },
  add: {
    position: 'absolute', right: 16, bottom: 16, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.pink, borderWidth: 2, borderColor: colors.blue, elevation: 4,
    shadowColor: '#5A4A20', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
});
