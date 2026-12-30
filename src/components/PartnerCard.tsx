import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDateTime, formatNumber } from '../domain/books';
import type { Book } from '../domain/types';
import { colors, radius, type } from '../theme';
import { Cover } from './Cover';
import { ProgressBar } from './ProgressBar';
import { StateTag } from './StateTag';
import { Stars } from './Stars';

/** Libro de la otra persona, sin acciones para modificarlo. */
export function PartnerCard({ book, inventory }: { book: Book; inventory: boolean }) {
  const [open, setOpen] = useState(false);
  const long = book.review.length > 160 || book.review.includes('\n');
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Cover title={book.title} author={book.author} file={book.coverFile} width={76} />
        <View style={styles.info}>
          <Text style={type.cardTitle} numberOfLines={3}>{book.title}</Text>
          <Text style={type.body} numberOfLines={2}>{book.author}</Text>
          <Text style={type.small}>{[book.genre, book.publisher, `${formatNumber(book.totalPages)} páginas`].filter(Boolean).join(' · ')}</Text>
          {inventory && <StateTag book={book} />}
          {book.status === 'leido' && book.rating !== null && <Stars value={book.rating} />}
          {(book.status === 'leyendo' || book.status === 'leido') && book.startedAt !== null && <Text style={type.stamp}>Inicio: {formatDateTime(book.startedAt)}</Text>}
          {book.status === 'leido' && book.finishedAt !== null && <Text style={type.stamp}>Término: {formatDateTime(book.finishedAt)}</Text>}
        </View>
      </View>
      {book.status === 'leyendo' && !inventory && <ProgressBar page={book.currentPage} total={book.totalPages} />}
      {book.review !== '' && (
        <View>
          <Text style={type.body} numberOfLines={open ? undefined : 3}>{book.review}</Text>
          {long && (
            <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.more}>
              <Text style={styles.moreLabel}>{open ? 'Ver menos' : 'Leer reseña completa'}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 12 },
  top: { flexDirection: 'row', gap: 14 },
  info: { flex: 1, gap: 3 },
  more: { minHeight: 44, justifyContent: 'center' },
  moreLabel: { color: colors.blue, fontSize: 15, fontWeight: '600' },
});
