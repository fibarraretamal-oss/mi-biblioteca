import { useNavigation } from '@react-navigation/native';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../platform/alert';
import { formatDateTime, formatNumber, SECTION_NAME } from '../domain/books';
import type { Book, Status } from '../domain/types';
import { useLibrary } from '../state/Library';
import { colors, radius, type } from '../theme';
import { Button } from './Button';
import { Cover } from './Cover';
import { OwnerTag, useOwnerLabel } from './OwnerTag';
import { PageUpdater } from './PageUpdater';
import { StateTag } from './StateTag';
import { Stars } from './Stars';

/** Espacios fijos para que la fecha y la hora no se separen en dos líneas. */
const stamp = (ms: number) => formatDateTime(ms).replace(' - ', '\u00a0-\u2060\u00a0');

function CardDates({ book }: { book: Book }) {
  if (book.status === 'leyendo') {
    return book.startedAt ? <Text style={type.stamp}>Inicio: {stamp(book.startedAt)}</Text> : null;
  }
  if (book.status === 'leido') {
    return (
      <View>
        {book.startedAt && <Text style={type.stamp}>Inicio: {stamp(book.startedAt)}</Text>}
        {book.finishedAt && <Text style={type.stamp}>Término: {stamp(book.finishedAt)}</Text>}
      </View>
    );
  }
  return <Text style={type.stamp}>Añadido a {SECTION_NAME[book.status]}: {stamp(book.movedAt)}</Text>;
}

export const BookCard = memo(function BookCard({ book, inventory }: { book: Book; inventory: boolean }) {
  const navigation = useNavigation();
  const { move } = useLibrary();
  const owner = useOwnerLabel(book);
  const [busy, setBusy] = useState(false);

  const moveTo = async (to: Status) => {
    if (busy) return;
    setBusy(true);
    try {
      await move(book, to);
    } catch {
      Alert.alert('No se movió el libro', 'Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const paused = book.startedAt !== null && book.currentPage > 0 && book.currentPage < book.totalPages;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Abre el detalle"
        accessibilityLabel={`${book.title}, de ${book.author}`}
        onPress={() => navigation.navigate('Detail', { bookId: book.id })}
        style={({ pressed }) => [styles.top, pressed && { opacity: 0.7 }]}
      >
        <Cover title={book.title} author={book.author} file={book.coverFile} width={76} />
        <View style={styles.info}>
          <Text style={type.cardTitle} numberOfLines={3}>{book.title}</Text>
          <Text style={type.body} numberOfLines={2}>{book.author}</Text>
          <Text style={type.small}>{[book.genre, `${formatNumber(book.totalPages)} páginas`].filter(Boolean).join(' · ')}</Text>
          {(inventory || owner) && (
            <View style={styles.tags}>
              {inventory && <StateTag book={book} />}
              {owner && <OwnerTag label={owner} />}
            </View>
          )}
          {book.status === 'leido' && book.rating !== null && <Stars value={book.rating} />}
          <CardDates book={book} />
        </View>
      </Pressable>

      {book.status === 'leyendo' && !inventory && <PageUpdater book={book} />}

      {(book.status === 'inventario' || book.status === 'deseado') && (
        <View style={styles.actions}>
          <Button
            label={paused ? 'Seguir leyendo' : 'Empezar a leer'}
            icon="book-outline"
            disabled={busy}
            onPress={() => moveTo('leyendo')}
            style={styles.action}
          />
          {book.status === 'deseado' && (
            <Button label="Ya lo tengo" kind="secondary" disabled={busy} onPress={() => moveTo('inventario')} style={styles.action} />
          )}
        </View>
      )}

      {book.status === 'leido' && !inventory && (
        <>
          {book.review !== '' && <Text style={type.body} numberOfLines={3}>{book.review}</Text>}
          <Button
            label={book.rating === null && !book.review ? 'Calificar y reseñar' : 'Editar reseña'}
            kind={book.rating === null && !book.review ? 'primary' : 'secondary'}
            icon={book.rating === null && !book.review ? 'star-outline' : 'create-outline'}
            onPress={() => navigation.navigate('Review', { bookId: book.id })}
          />
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card,
    padding: 14, gap: 14, marginHorizontal: 16, marginBottom: 12,
  },
  top: { flexDirection: 'row', gap: 14 },
  info: { flex: 1, gap: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  action: { flexGrow: 1 },
});
