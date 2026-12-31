import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '../components/Button';
import { Chip } from '../components/Chip';
import { BarPair, Legend, MonthChart } from '../components/Compare';
import { JointGoalCard } from '../components/GoalCard';
import { LinkCard } from '../components/LinkCard';
import { ListTools, useListState } from '../components/ListTools';
import { PartnerCard } from '../components/PartnerCard';
import { SyncStatus } from '../components/SyncStatus';
import { WorkCard } from '../components/WorkCard';
import type { Names } from '../components/WorkCard';
import { belongsTo, compareBooks, formatNumber, formatPercent, formatRating, matches, pageText, progressPercent, SECTION_NAME, sortBooks, STATUSES } from '../domain/books';
import type { SortKey } from '../domain/books';
import { byMonth, personStats, readByBoth, topGenres } from '../domain/compare';
import { bookOf, copiesOf, distinctTitles, jointCopies } from '../domain/joint';
import type { Copy } from '../domain/joint';
import type { Book, Status } from '../domain/types';
import { groupWorks } from '../domain/works';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { colors, column, fonts, radius, type } from '../theme';

/** En la biblioteca de la otra persona, los nombres van en tercera persona. */
const THEIR_SECTION: Record<Status, string> = { ...SECTION_NAME, inventario: 'Sus libros', deseado: 'Libros que quiere' };

const LIST_SORTS: SortKey[] = ['movement', 'recent', 'oldest', 'title', 'author', 'rating', 'grouped'];

export function TogetherScreen() {
  const { account, partner, state } = useSync();
  const navigation = useNavigation();
  const { top } = useSafeAreaInsets();
  const [view, setView] = useState<'compare' | 'joint' | 'library'>('compare');

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={[type.screenTitle, styles.grow]} accessibilityRole="header">Juntos</Text>
        <IconButton icon="settings-outline" label="Ajustes y cuenta" onPress={() => navigation.navigate('Settings')} />
      </View>
      {account && (state !== 'idle' || !partner) && state !== 'syncing' && <SyncStatus />}
      {partner && (
        <View style={styles.chips}>
          <Chip label="Comparación" selected={view === 'compare'} onPress={() => setView('compare')} />
          <Chip label="Todos los libros" selected={view === 'joint'} onPress={() => setView('joint')} />
          <Chip label={`Libros de ${partner.name}`} selected={view === 'library'} onPress={() => setView('library')} />
        </View>
      )}
    </View>
  );

  if (account && partner && view === 'joint') return <JointLibrary header={header} top={top} names={{ mine: account.name, theirs: partner.name }} />;
  if (partner && view === 'library') return <PartnerLibrary header={header} top={top} />;
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: top + 8 }]}>
        {header}
        {!account && (
          <View style={styles.card}>
            <Text style={type.title}>Compara tu lectura con otra persona</Text>
            <Text style={type.body}>Crea tu cuenta y vincúlala con la suya. Verán el avance del otro, los totales entre ambos y los libros que los dos leyeron.</Text>
            <Button label="Entrar o crear cuenta" icon="person-circle-outline" onPress={() => navigation.navigate('Account')} />
          </View>
        )}
        {account && !partner && state === 'login' && <Button label="Entrar de nuevo" onPress={() => navigation.navigate('Account')} />}
        {account && !partner && state !== 'login' && <LinkCard />}
        {account && partner && <Comparison me={account.name} other={partner.name} onList={() => setView('joint')} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PartnerLibrary({ header, top }: { header: React.JSX.Element; top: number }) {
  const { partnerBooks } = useLibrary();
  const [status, setStatus] = useState<Status>('inventario');
  const inSection = useMemo(() => partnerBooks.filter((b) => belongsTo(b, status)), [partnerBooks, status]);
  const list = useListState('partner', inSection, LIST_SORTS);
  const { query, genres, match, sort } = list;
  const shown = useMemo<Copy[][]>(() => {
    const found = copiesOf(sortBooks(inSection.filter((b) => matches(b, query, genres, match)), sort), 'theirs');
    return sort === 'grouped' ? groupWorks(found, bookOf) : found.map((c) => [c]);
  }, [inSection, query, genres, match, sort]);
  return (
    <FlatList
      style={styles.screen}
      data={shown}
      keyExtractor={(copies) => copies[0].id}
      renderItem={({ item }) => (item.length > 1 ? <WorkCard copies={item} names={null} /> : <PartnerCard book={bookOf(item[0])} inventory={status === 'inventario'} />)}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {STATUSES.map((s) => {
              const count = partnerBooks.filter((b) => belongsTo(b, s)).length;
              return <Chip key={s} label={`${THEIR_SECTION[s]} (${count})`} selected={s === status} onPress={() => setStatus(s)} />;
            })}
          </ScrollView>
          {inSection.length > 0 && <ListTools state={list} />}
        </View>
      }
      ListEmptyComponent={<Text style={[type.body, styles.empty]}>{list.filtering ? 'Sin resultados. Prueba con otra palabra o quita géneros.' : 'No hay libros en esta sección.'}</Text>}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: top + 8 }]}
    />
  );
}

/** Inventario de los dos en una sola lista. */
function JointLibrary({ header, top, names }: { header: React.JSX.Element; top: number; names: Names }) {
  const { books, partnerBooks } = useLibrary();
  const copies = useMemo(() => jointCopies(books, partnerBooks), [books, partnerBooks]);
  const all = useMemo(() => copies.map(bookOf), [copies]);
  const list = useListState('joint', all, LIST_SORTS);
  const { query, genres, match, sort } = list;
  const shown = useMemo<Copy[][]>(() => {
    const compare = compareBooks(sort);
    const has = (b: Book | null) => b !== null && matches(b, query, genres, match);
    const found = copies.filter((c) => has(c.mine) || has(c.theirs)).sort((a, b) => compare(bookOf(a), bookOf(b)));
    return sort === 'grouped' ? groupWorks(found, bookOf) : found.map((c) => [c]);
  }, [copies, query, genres, match, sort]);
  const total = shown.reduce((sum, group) => sum + group.length, 0);
  return (
    <FlatList
      style={styles.screen}
      data={shown}
      keyExtractor={(group) => group[0].id}
      renderItem={({ item }) => <WorkCard copies={item} names={names} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          {copies.length > 0 && <ListTools state={list} />}
          <Text style={type.small}>
            {formatNumber(total)} {total === 1 ? 'libro' : 'libros'}{sort === 'grouped' ? `, ${formatNumber(shown.length)} ${shown.length === 1 ? 'título distinto' : 'títulos distintos'}` : ''}
          </Text>
        </View>
      }
      ListEmptyComponent={<Text style={[type.body, styles.empty]}>{list.filtering ? 'Sin resultados. Prueba con otra palabra o quita géneros.' : 'Todavía no hay libros en el inventario de ninguno.'}</Text>}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: top + 8 }]}
    />
  );
}

function Comparison({ me, other, onList }: { me: string; other: string; onList: () => void }) {
  const { books, partnerBooks, goals, partnerGoals } = useLibrary();
  const navigation = useNavigation();
  const [measure, setMeasure] = useState<'books' | 'pages'>('books');
  const mine = useMemo(() => personStats(books), [books]);
  const theirs = useMemo(() => personStats(partnerBooks), [partnerBooks]);
  const copies = useMemo(() => jointCopies(books, partnerBooks), [books, partnerBooks]);
  const distinct = useMemo(() => distinctTitles(copies), [copies]);
  const months = byMonth(books, partnerBooks, measure, Date.now());
  const genres = useMemo(() => topGenres(books, partnerBooks), [books, partnerBooks]);
  const shared = useMemo(() => readByBoth(books, partnerBooks), [books, partnerBooks]);
  const genreMax = Math.max(1, ...genres.flatMap((g) => [g.mine, g.theirs]));
  const legend = <Legend mine={me} theirs={other} />;
  const owned = copies.length;

  return (
    <>
      <View style={styles.card}>
        <Text style={type.title} accessibilityRole="header">Entre los dos</Text>
        <View style={styles.totals}>
          <Total value={owned} label="en inventario" />
          <Total value={mine.read + theirs.read} label="libros leídos" />
          <Total value={mine.pages + theirs.pages} label="páginas leídas" />
        </View>
        {distinct < owned && <Text style={[type.small, styles.center]}>Son {formatNumber(distinct)} títulos distintos, porque algunos están repetidos.</Text>}
        <Button label="Ver la lista completa" icon="list-outline" onPress={onList} />
        <Button label="Conteo por autor y editorial" icon="stats-chart-outline" kind="secondary" onPress={() => navigation.navigate('Counts', { scope: 'both' })} />
      </View>

      <JointGoalCard books={books} goals={goals} partnerBooks={partnerBooks} partnerGoals={partnerGoals} me={me} other={other} />

      <View style={styles.card}>
        <Text style={type.title} accessibilityRole="header">Leyendo ahora</Text>
        <ReadingList name={me} color={colors.mine} books={mine.reading} />
        <ReadingList name={other} color={colors.theirs} books={theirs.reading} />
      </View>

      <View style={styles.card}>
        <Text style={type.title} accessibilityRole="header">Comparación</Text>
        {legend}
        <BarPair label="Libros leídos" mine={mine.read} theirs={theirs.read} />
        <BarPair label="Páginas leídas" mine={mine.pages} theirs={theirs.pages} />
        <BarPair label="Libros en inventario" mine={mine.owned} theirs={theirs.owned} />
        <BarPair label="Libros por conseguir" mine={mine.wanted} theirs={theirs.wanted} />
        <View style={styles.average}>
          <Text style={[type.body, styles.grow]}>Nota promedio</Text>
          <Average color={colors.mine} value={mine.average} />
          <Average color={colors.theirs} value={theirs.average} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={type.title} accessibilityRole="header">Terminados por mes</Text>
        <View style={styles.chips}>
          <Chip label="Libros" selected={measure === 'books'} onPress={() => setMeasure('books')} />
          <Chip label="Páginas" selected={measure === 'pages'} onPress={() => setMeasure('pages')} />
        </View>
        {legend}
        {months.every((m) => m.mine + m.theirs === 0)
          ? <Text style={type.body}>Nadie ha terminado libros en los últimos 6 meses.</Text>
          : <MonthChart months={months} />}
      </View>

      {genres.length > 0 && (
        <View style={styles.card}>
          <Text style={type.title} accessibilityRole="header">Géneros más leídos</Text>
          {legend}
          {genres.map((g) => <BarPair key={g.genre} label={g.genre} mine={g.mine} theirs={g.theirs} max={genreMax} />)}
        </View>
      )}

      <View style={styles.card}>
        <Text style={type.title} accessibilityRole="header">Leídos por ambos</Text>
        {shared.length === 0 && <Text style={type.body}>Todavía no hay un libro que hayan leído los dos.</Text>}
        {shared.map(({ mine: a, theirs: b }) => (
          <View key={a.id} style={styles.shared}>
            <View style={styles.grow}>
              <Text style={type.cardTitle}>{a.title}</Text>
              <Text style={type.small}>{a.author}</Text>
            </View>
            <Average color={colors.mine} value={a.rating} />
            <Average color={colors.theirs} value={b.rating} />
          </View>
        ))}
      </View>
    </>
  );
}

function Total({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.total} accessible>
      <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}</Text>
      <Text style={[type.small, styles.center]}>{label}</Text>
    </View>
  );
}

function Average({ color, value }: { color: string; value: number | null }) {
  return (
    <View style={styles.score} accessible accessibilityLabel={value === null ? 'Sin nota' : `${formatRating(Math.round(value * 10) / 10)} de 5`}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.scoreText}>{value === null ? '–' : formatRating(Math.round(value * 10) / 10)}</Text>
    </View>
  );
}

function ReadingList({ name, color, books }: { name: string; color: string; books: Book[] }) {
  return (
    <View style={styles.reading}>
      <View style={styles.score}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={type.label}>{name}</Text>
      </View>
      {books.length === 0 && <Text style={type.small}>No está leyendo ningún libro.</Text>}
      {books.map((b) => (
        <View key={b.id} style={styles.readingBook}>
          <View style={styles.readingRow}>
            <Text style={[type.body, styles.grow]} numberOfLines={2}>{b.title}</Text>
            <Text style={styles.scoreText}>{formatPercent(b.currentPage, b.totalPages)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progressPercent(b.currentPage, b.totalPages)}%`, backgroundColor: color }]} />
          </View>
          <Text style={type.small}>{pageText(b.currentPage, b.totalPages)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32, gap: 14, ...column },
  header: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginRight: -10 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipRow: { gap: 8 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, gap: 14 },
  empty: { textAlign: 'center', paddingVertical: 24, color: colors.textSoft },
  totals: { flexDirection: 'row' },
  total: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  totalValue: { fontFamily: fonts.title, fontSize: 28, lineHeight: 38, color: colors.text },
  average: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  shared: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  score: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scoreText: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.text },
  dot: { width: 10, height: 10, borderRadius: 5 },
  reading: { gap: 8 },
  readingBook: { gap: 4 },
  readingRow: { flexDirection: 'row', gap: 12, alignItems: 'baseline' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});
