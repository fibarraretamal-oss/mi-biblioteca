import { StyleSheet, Text, View } from 'react-native';
import { stateLabel } from '../domain/books';
import type { Book } from '../domain/types';
import { colors } from '../theme';

const DOT: Record<Book['status'], string> = {
  inventario: colors.starEmpty,
  deseado: colors.starEmpty,
  leyendo: colors.orange,
  leido: colors.blue,
};

/** En qué va un libro del inventario. */
export function StateTag({ book }: { book: Book }) {
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: DOT[book.status] }]} />
      <Text style={styles.label}>{stateLabel(book)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginVertical: 2,
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: colors.background,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: colors.text },
});
