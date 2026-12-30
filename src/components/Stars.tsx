import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatRating } from '../domain/books';
import { colors, fonts, TOUCH } from '../theme';

const nameFor = (value: number, star: number) =>
  value >= star ? 'star' : value >= star - 0.5 ? 'star-half' : 'star-outline';

export function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${formatRating(value)} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Ionicons key={star} name={nameFor(value, star)} size={size} color={value >= star - 0.5 ? colors.orange : colors.starEmpty} />
      ))}
      <Text style={styles.value}>{formatRating(value)}</Text>
    </View>
  );
}

/** La mitad izquierda de cada estrella marca media; la derecha, entera. */
export function StarInput({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const shown = value ?? 0;
  const step = (delta: number) => onChange(Math.min(5, Math.max(0, shown + delta)));
  return (
    <View style={styles.input}>
      <View
        style={styles.row}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Calificación"
        accessibilityValue={{ text: value === null ? 'Sin calificar' : `${formatRating(shown)} de 5 estrellas` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <View key={star} style={styles.star}>
            <Ionicons name={nameFor(shown, star)} size={42} color={shown >= star - 0.5 ? colors.orange : colors.starEmpty} />
            <Pressable testID={`star-${star - 0.5}`} style={[styles.half, { left: 0 }]} onPress={() => onChange(star - 0.5)} />
            <Pressable testID={`star-${star}`} style={[styles.half, { right: 0 }]} onPress={() => onChange(star)} />
          </View>
        ))}
      </View>
      <View style={styles.footer}>
        <Text style={styles.result}>{value === null ? 'Sin calificar' : `${formatRating(shown)} de 5`}</Text>
        <Pressable accessibilityRole="button" onPress={() => onChange(0)} style={styles.zero}>
          <Text style={styles.zeroLabel}>Poner 0 estrellas</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  value: { marginLeft: 6, fontSize: 15, fontWeight: '700', color: colors.text },
  input: { alignItems: 'center' },
  star: { width: 50, height: 52, alignItems: 'center', justifyContent: 'center' },
  half: { position: 'absolute', top: 0, bottom: 0, width: '50%' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  result: { fontFamily: fonts.titleMedium, fontSize: 17, color: colors.text },
  zero: { minHeight: TOUCH, justifyContent: 'center' },
  zeroLabel: { color: colors.blue, fontSize: 15, fontWeight: '600' },
});
