import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '../platform/alert';
import { Button } from '../components/Button';
import { Cover } from '../components/Cover';
import { useOwnerLabel } from '../components/OwnerTag';
import { PageUpdater } from '../components/PageUpdater';
import { ScreenHeader } from '../components/ScreenHeader';
import { Stars } from '../components/Stars';
import { createBook, formatDateTime, formatNumber, SECTION_NAME, STATUSES } from '../domain/books';
import type { Movement, Status } from '../domain/types';
import type { RootStack } from '../navigation';
import { useBook, useLibrary } from '../state/Library';
import { colors, column, fonts, radius, type } from '../theme';

const movementLabel = (m: Movement) => (m.from === null ? `Añadido a ${SECTION_NAME[m.to]}` : `Movido a ${SECTION_NAME[m.to]}`);

/** Para llamar a los hooks aunque el libro ya no exista. */
const NO_BOOK = createBook({ title: '', author: '', genre: '', publisher: '', totalPages: 1 }, 'inventario', null, 0).book;

export function DetailScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Detail'>) {
  const book = useBook(route.params.bookId);
  const { movements, move, remove } = useLibrary();
  const { bottom } = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const owner = useOwnerLabel(book ?? NO_BOOK);
  // También se cierra si el libro se eliminó desde otro equipo.
  useEffect(() => {
    if (!book) navigation.goBack();
  }, [book, navigation]);
  if (!book) return <View style={styles.screen} />;

  const history = movements.filter((m) => m.bookId === book.id);
  const paused = book.startedAt !== null && book.currentPage > 0 && book.currentPage < book.totalPages;
  const canStart = book.status === 'inventario' || book.status === 'deseado';

  const moveTo = async (to: Status) => {
    if (busy) return;
    setBusy(true);
    try {
      await move(book, to);
      if (to === 'leido') navigation.navigate('Review', { bookId: book.id, justFinished: true });
    } catch {
      Alert.alert('No se movió el libro', 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = () => {
    Alert.alert('¿Eliminar este libro?', `Se borrarán "${book.title}", su portada, su reseña y su historial. No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove(book);
          } catch {
            Alert.alert('No se eliminó el libro', 'Inténtalo otra vez.');
          }
        },
      },
    ]);
  };

  const facts: [string, string][] = [
    ['Pertenece a', owner === 'De ambos' ? 'Ambos' : owner === null ? '' : owner],
    [book.genre.includes(',') ? 'Géneros' : 'Género', book.genre],
    ['Editorial', book.publisher],
    ['Páginas', formatNumber(book.totalPages)],
    ['Inicio de lectura', book.startedAt ? formatDateTime(book.startedAt) : ''],
    ['Término de lectura', book.finishedAt ? formatDateTime(book.finishedAt) : ''],
  ];

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScreenHeader title={SECTION_NAME[book.status]} onBack={() => navigation.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: bottom + 32 }]}>
        <View style={styles.hero}>
          <Cover title={book.title} author={book.author} file={book.coverFile} width={124} />
          <View style={styles.heroText}>
            <Text style={type.title}>{book.title}</Text>
            <Text style={[type.body, { fontSize: 16 }]}>{book.author}</Text>
            {book.rating !== null && <Stars value={book.rating} size={20} />}
          </View>
        </View>

        {canStart && (
          <Button label={paused ? 'Seguir leyendo' : 'Empezar a leer'} icon="book-outline" disabled={busy} onPress={() => moveTo('leyendo')} />
        )}
        {book.status === 'leyendo' && <View style={styles.card}><PageUpdater book={book} /></View>}

        {(book.status === 'leido' || book.review !== '') && (
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">Mi reseña</Text>
            {book.review ? <Text style={styles.review} selectable>{book.review}</Text> : <Text style={type.body}>Aún no has escrito una reseña.</Text>}
            <Button
              label={book.rating === null && !book.review ? 'Calificar y reseñar' : 'Editar calificación y reseña'}
              kind={book.rating === null && !book.review ? 'primary' : 'secondary'}
              onPress={() => navigation.navigate('Review', { bookId: book.id })}
            />
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">Datos</Text>
          <View style={styles.card}>
            {facts.filter(([, value]) => value !== '').map(([label, value]) => (
              <View key={label} style={styles.fact}>
                <Text style={[type.small, styles.factLabel]}>{label}</Text>
                <Text style={[type.body, styles.factValue]}>{value}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">Ficha de movimientos</Text>
          <View style={styles.ledger}>
            {history.map((m) => (
              <View key={m.id} style={styles.entry}>
                <Text style={[type.body, styles.entryLabel]}>{movementLabel(m)}</Text>
                <Text style={type.stamp}>{formatDateTime(m.at)}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">Mover a otra sección</Text>
          <View style={styles.moves}>
            {STATUSES.filter((s) => s !== book.status).map((s) => (
              <Button key={s} label={s === 'inventario' ? (book.ownership === 'ajeno' ? 'Mis libros, ahora es mío' : 'Mis libros, sin empezar') : SECTION_NAME[s]} kind="secondary" disabled={busy} onPress={() => moveTo(s)} style={styles.moveButton} />
            ))}
          </View>
        </View>

        <View style={styles.moves}>
          <Button label="Editar libro" icon="create-outline" onPress={() => navigation.navigate('Form', { bookId: book.id, status: book.status })} style={styles.moveButton} />
          <Button label="Eliminar" icon="trash-outline" kind="danger" onPress={confirmRemove} style={styles.moveButton} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 24, ...column },
  hero: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  heroText: { flex: 1, gap: 6 },
  section: { gap: 10 },
  heading: { fontFamily: fonts.titleMedium, fontSize: 18, lineHeight: 25, color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 14, gap: 10 },
  fact: { flexDirection: 'row', gap: 12, alignItems: 'baseline' },
  factLabel: { width: 124 },
  factValue: { flex: 1 },
  review: { fontFamily: fonts.text, fontSize: 16, lineHeight: 25, color: colors.text },
  // Renglones como los de la tarjeta de préstamos de una biblioteca.
  ledger: { backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.border, borderRadius: 4, borderTopWidth: 3, borderTopColor: colors.orange },
  entry: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 12,
    paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  entryLabel: { flexShrink: 1 },
  moves: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moveButton: { flexGrow: 1 },
});
