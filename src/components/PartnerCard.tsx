import { StyleSheet, Text, View } from 'react-native';
import { formatDateTime, formatNumber } from '../domain/books';
import { linkedTo } from '../domain/joint';
import type { Book } from '../domain/types';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { colors, radius, type } from '../theme';
import { AdoptButton } from './AdoptButton';
import { Cover } from './Cover';
import { ExpandableText } from './ExpandableText';
import { OwnerTag } from './OwnerTag';
import { ProgressBar } from './ProgressBar';
import { StateTag } from './StateTag';
import { Stars } from './Stars';

/** Libro de la otra persona. Lo suyo no se modifica; el botón actúa sobre mi propio registro. */
export function PartnerCard({ book, inventory }: { book: Book; inventory: boolean }) {
  const { books } = useLibrary();
  const { account } = useSync();
  const mine = linkedTo(book, books);
  const owner = book.ownership === 'compartido' || mine?.ownership === 'compartido' ? 'De ambos'
    : book.ownership === 'ajeno' ? (mine && account ? `De ${account.name}` : 'Prestado') : null;
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Cover title={book.title} author={book.author} file={book.coverFile} width={76} />
        <View style={styles.info}>
          <Text style={type.cardTitle} numberOfLines={3}>{book.title}</Text>
          <Text style={type.body} numberOfLines={2}>{book.author}</Text>
          <Text style={type.small}>{[book.genre, book.publisher, `${formatNumber(book.totalPages)} páginas`].filter(Boolean).join(' · ')}</Text>
          {(inventory || owner) && (
            <View style={styles.tags}>
              {inventory && <StateTag book={book} />}
              {owner && <OwnerTag label={owner} />}
            </View>
          )}
          {book.status === 'leido' && book.rating !== null && <Stars value={book.rating} />}
          {(book.status === 'leyendo' || book.status === 'leido') && book.startedAt !== null && <Text style={type.stamp}>Inicio: {formatDateTime(book.startedAt)}</Text>}
          {book.status === 'leido' && book.finishedAt !== null && <Text style={type.stamp}>Término: {formatDateTime(book.finishedAt)}</Text>}
        </View>
      </View>
      {book.status === 'leyendo' && !inventory && <ProgressBar page={book.currentPage} total={book.totalPages} />}
      {book.review !== '' && <ExpandableText text={book.review} />}
      <AdoptButton book={book} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 12 },
  top: { flexDirection: 'row', gap: 14 },
  info: { flex: 1, gap: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
});
