import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { linkedTo } from '../domain/joint';
import type { Book } from '../domain/types';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { colors } from '../theme';

export function OwnerTag({ label }: { label: string }) {
  return (
    <View style={styles.tag} accessible accessibilityLabel={label}>
      <Ionicons name="person-outline" size={13} color={colors.blue} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

/** De quién es un libro mío, solo cuando hay algo que aclarar. */
export function useOwnerLabel(book: Book): string | null {
  const { partnerBooks } = useLibrary();
  const { partner } = useSync();
  const other = linkedTo(book, partnerBooks);
  if (book.ownership === 'compartido' || other?.ownership === 'compartido') return 'De ambos';
  if (book.ownership === 'ajeno') return other && partner ? `De ${partner.name}` : 'No es mío';
  return null;
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginVertical: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 11, borderWidth: 1, borderColor: colors.blue },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.text },
});
