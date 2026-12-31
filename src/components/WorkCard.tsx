import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDateTime, formatNumber, stateLabel } from '../domain/books';
import { bookOf } from '../domain/joint';
import type { Copy } from '../domain/joint';
import type { Book } from '../domain/types';
import { colors, radius, TOUCH, type } from '../theme';
import { AdoptButton } from './AdoptButton';
import { Button } from './Button';
import { Cover } from './Cover';
import { ExpandableText } from './ExpandableText';
import { OwnerTag } from './OwnerTag';
import { Stars } from './Stars';

export interface Names {
  mine: string;
  theirs: string;
}

/** Lo que una persona registró sobre un ejemplar. */
function Reader({ book, name, color }: { book: Book; name: string | null; color: string }) {
  return (
    <View style={styles.reader}>
      <View style={styles.line}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[type.label, styles.grow]}>{name ? `${name}: ${stateLabel(book)}` : stateLabel(book)}</Text>
        {book.rating !== null && <Stars value={book.rating} size={14} />}
      </View>
      {book.status !== 'inventario' && book.startedAt !== null && <Text style={type.stamp}>Inicio: {formatDateTime(book.startedAt)}</Text>}
      {book.status === 'leido' && book.finishedAt !== null && <Text style={type.stamp}>Término: {formatDateTime(book.finishedAt)}</Text>}
      {book.review !== '' && <ExpandableText text={book.review} />}
    </View>
  );
}

function CopyDetails({ copy, names, heading }: { copy: Copy; names: Names | null; heading: string | null }) {
  const navigation = useNavigation();
  const { mine, theirs } = copy;
  const book = bookOf(copy);
  const owner = copy.owner === 'both' ? 'De ambos' : names ? `De ${names[copy.owner]}` : null;
  const facts = [book.publisher || 'Sin editorial', `${formatNumber(book.totalPages)} páginas`, book.genre].filter(Boolean).join(' · ');
  return (
    <View style={styles.copy}>
      {heading && <Text style={type.label}>{heading}</Text>}
      <Text style={type.small}>{facts}</Text>
      <Text style={type.stamp}>Añadido: {formatDateTime(book.createdAt)}</Text>
      {owner && <OwnerTag label={owner} />}
      {mine && <Reader book={mine} name={names?.mine ?? null} color={colors.mine} />}
      {theirs && <Reader book={theirs} name={names?.theirs ?? null} color={colors.theirs} />}
      {mine ? <Button label="Ver detalle" kind="secondary" onPress={() => navigation.navigate('Detail', { bookId: mine.id })} />
        : theirs && <AdoptButton book={theirs} />}
    </View>
  );
}

/** Una obra con todos sus ejemplares. Con uno solo muestra sus datos; con varios, los despliega. */
export function WorkCard({ copies, names }: { copies: Copy[]; names: Names | null }) {
  const [open, setOpen] = useState(false);
  const first = bookOf(copies[0]);
  const cover = copies.map(bookOf).find((b) => b.coverFile) ?? first;
  const several = copies.length > 1;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${first.title}, de ${first.author}. ${several ? `${copies.length} ejemplares` : ''}`}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.top, pressed && { opacity: 0.7 }]}
      >
        <Cover title={first.title} author={first.author} file={cover.coverFile} width={76} />
        <View style={styles.info}>
          <Text style={type.cardTitle} numberOfLines={3}>{first.title}</Text>
          <Text style={type.body} numberOfLines={2}>{first.author}</Text>
          {several
            ? <Text style={styles.count}>{copies.length} ejemplares</Text>
            : copies[0].owner === 'both' ? <OwnerTag label="De ambos" /> : names && <OwnerTag label={`De ${names[copies[0].owner]}`} />}
          {!open && names && copies.flatMap((c) => [[names.mine, c.mine, colors.mine], [names.theirs, c.theirs, colors.theirs]] as const)
            .map(([name, book, color], i) => book && (
              <View key={i} style={styles.line}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={[type.small, styles.grow]}>{name}: {stateLabel(book)}</Text>
              </View>
            ))}
          <View style={styles.line}>
            <Text style={styles.toggle}>{open ? 'Ocultar detalles' : 'Ver detalles'}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.blue} />
          </View>
        </View>
      </Pressable>
      {open && copies.map((copy, i) => (
        <CopyDetails key={copy.id} copy={copy} names={names} heading={several ? `${i + 1}. ${bookOf(copy).title}` : null} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 14 },
  top: { flexDirection: 'row', gap: 14, minHeight: TOUCH },
  info: { flex: 1, gap: 3 },
  grow: { flex: 1 },
  count: { alignSelf: 'flex-start', fontSize: 13, lineHeight: 18, fontWeight: '700', color: colors.text, backgroundColor: colors.pink, borderRadius: 11, paddingHorizontal: 10, paddingVertical: 2, marginVertical: 2, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  toggle: { color: colors.blue, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  copy: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 6 },
  reader: { gap: 2, marginVertical: 2 },
});
