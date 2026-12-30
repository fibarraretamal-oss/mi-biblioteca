import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={{ top: 5, bottom: 5 }}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.label, selected && { fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 19,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.pink, borderColor: colors.blue },
  label: { fontSize: 14, color: colors.text },
});
