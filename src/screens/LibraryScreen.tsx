import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookCard } from '../components/BookCard';
import { IconButton } from '../components/Button';
import { Chip } from '../components/Chip';
import { belongsTo, filterBooks, formatNumber, genresOf, normalize, SECTION_NAME, summarize } from '../domain/books';
import type { Status } from '../domain/types';
import { useLibrary } from '../state/Library';
import { colors, fonts, radius, TOUCH, type, WIDE } from '../theme';

const EMPTY: Record<Status, string> = {
  inventario: 'Agrega aquí los libros que ya tienes. Desde cada uno podrás empezar a leer.',
  deseado: 'Anota los libros que quieres conseguir para no olvidarlos.',
  leyendo: 'Toca "Empezar a leer" en un libro de Mis libros y aparecerá aquí con su avance.',
  leido: 'Cuando llegues a la última página de un libro, pasará solo a esta sección.',
};

export function LibraryScreen({ status }: { status: Status }) {
  const { books } = useLibrary();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const columns = width >= 1360 ? 3 : width >= WIDE ? 2 : 1;
  const { top } = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<string | null>(null);

  const inSection = useMemo(() => books.filter((b) => belongsTo(b, status)), [books, status]);
  const genres = useMemo(() => genresOf(inSection), [inSection]);
  // Si el último libro del género elegido salió de la sección, el filtro deja de aplicarse.
  const activeGenre = genre !== null && genres.some((g) => normalize(g) === normalize(genre)) ? genre : null;
  const shown = useMemo(() => filterBooks(books, status, query, activeGenre), [books, status, query, activeGenre]);
  const summary = useMemo(() => summarize(books), [books]);
  const filtering = query.trim() !== '' || activeGenre !== null;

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
      {inSection.length > 0 && (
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
            style={styles.searchInput}
          />
          {query !== '' && <IconButton icon="close-circle" label="Borrar búsqueda" color={colors.textSoft} onPress={() => setQuery('')} />}
        </View>
      )}
      {genres.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.genres} style={styles.genreScroll}>
          <Chip label="Todos" selected={activeGenre === null} onPress={() => setGenre(null)} />
          {genres.map((g) => <Chip key={g} label={g} selected={g === activeGenre} onPress={() => setGenre(g === activeGenre ? null : g)} />)}
        </ScrollView>
      )}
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
        keyExtractor={(b) => b.id}
        renderItem={({ item }) => <View style={{ width: `${100 / columns}%` }}><BookCard book={item} inventory={status === 'inventario'} /></View>}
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
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, minHeight: TOUCH + 4, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.control,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 10 },
  genreScroll: { marginHorizontal: -16 },
  genres: { gap: 8, paddingHorizontal: 16 },
  cardRow: { alignItems: 'flex-start' },
  empty: { paddingHorizontal: 32, paddingTop: 32, alignItems: 'center', gap: 8 },
  emptyText: { textAlign: 'center', color: colors.textSoft },
  add: {
    position: 'absolute', right: 16, bottom: 16, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.pink, borderWidth: 2, borderColor: colors.blue, elevation: 4,
    shadowColor: '#5A4A20', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
});
