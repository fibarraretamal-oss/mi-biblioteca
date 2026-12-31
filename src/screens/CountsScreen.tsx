import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip } from '../components/Chip';
import { ScreenHeader } from '../components/ScreenHeader';
import { belongsTo, formatNumber, stateLabel } from '../domain/books';
import { bookOf, copiesOf, countBy, jointCopies } from '../domain/joint';
import type { CountRow } from '../domain/joint';
import type { RootStack } from '../navigation';
import { useLibrary } from '../state/Library';
import { useSync } from '../sync/Sync';
import { colors, column, fonts, radius, type } from '../theme';

type Scope = 'mine' | 'theirs' | 'both';

/** Cuántos libros hay de cada autor y de cada editorial, por persona o entre los dos. */
export function CountsScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Counts'>) {
  const { books, partnerBooks } = useLibrary();
  const { account, partner } = useSync();
  const { bottom } = useSafeAreaInsets();
  const [field, setField] = useState<'author' | 'publisher'>('author');
  const [picked, setScope] = useState<Scope>(route.params?.scope ?? 'mine');
  const scope = partner ? picked : 'mine';
  const [open, setOpen] = useState<string | null>(null);

  const { rows, total, hasShared } = useMemo(() => {
    const owned = (list: typeof books) => list.filter((b) => belongsTo(b, 'inventario'));
    const copies = scope === 'both' ? jointCopies(books, partnerBooks)
      : scope === 'mine' ? copiesOf(owned(books), 'mine') : copiesOf(owned(partnerBooks), 'theirs');
    const readers = scope === 'both' ? [...books, ...partnerBooks] : scope === 'mine' ? books : partnerBooks;
    return { rows: countBy(field, copies, readers), total: copies.length, hasShared: scope === 'both' && copies.some((c) => c.owner === 'both') };
  }, [books, partnerBooks, field, scope]);

  const max = Math.max(1, ...rows.map((r) => r.owned));
  const [me, other] = [account?.name ?? 'Yo', partner?.name ?? ''];
  const groups = rows.filter((r) => r.key !== '').length;
  const noun = field === 'author' ? (groups === 1 ? 'autor' : 'autores') : (groups === 1 ? 'editorial' : 'editoriales');

  const renderRow = (row: CountRow) => {
    const expanded = open === row.key;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setOpen(expanded ? null : row.key)}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      >
        <View style={styles.line}>
          <Text style={[type.label, styles.grow]}>{row.label}</Text>
          <Text style={styles.value}>{formatNumber(row.owned)}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSoft} />
        </View>
        <View style={styles.track}><View style={[styles.fill, { width: `${(row.owned / max) * 100}%` }]} /></View>
        <Text style={type.small}>
          {[scope === 'both' && `${me} ${row.mine}`, scope === 'both' && `${other} ${row.theirs}`, `${row.read} ${row.read === 1 ? 'leído' : 'leídos'}`].filter(Boolean).join(' · ')}
        </Text>
        {expanded && (row.copies.length === 0
          ? <Text style={type.small}>Leído, pero no está en el inventario.</Text>
          : row.copies.map((c) => (
            <Text key={c.id} style={type.body}>
              • {bookOf(c).title}
              <Text style={type.small}>{'  '}{scope === 'both' ? (c.owner === 'both' ? 'De ambos' : `De ${c.owner === 'mine' ? me : other}`) : stateLabel(bookOf(c))}</Text>
            </Text>
          )))}
      </Pressable>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Conteo" onBack={() => navigation.goBack()} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key || 'vacio'}
        renderItem={({ item }) => renderRow(item)}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + 32 }]}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.chips}>
              <Chip label="Por autor" selected={field === 'author'} onPress={() => { setField('author'); setOpen(null); }} />
              <Chip label="Por editorial" selected={field === 'publisher'} onPress={() => { setField('publisher'); setOpen(null); }} />
            </View>
            {partner && (
              <View style={styles.chips}>
                {([['mine', 'Míos'], ['theirs', `De ${other}`], ['both', 'Entre los dos']] as const).map(([key, label]) => (
                  <Chip key={key} label={label} selected={scope === key} onPress={() => { setScope(key); setOpen(null); }} />
                ))}
              </View>
            )}
            <Text style={type.body}>{formatNumber(total)} {total === 1 ? 'libro' : 'libros'} de {formatNumber(groups)} {noun}.</Text>
            {hasShared && <Text style={type.small}>Los libros de ambos cuentan para cada uno, pero una sola vez en el total.</Text>}
          </View>
        }
        ListEmptyComponent={<Text style={type.body}>Agrega libros al inventario para ver el conteo.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 8, ...column },
  header: { gap: 10, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, padding: 12, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  value: { fontFamily: fonts.title, fontSize: 20, lineHeight: 27, color: colors.text },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.background, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.blue },
});
