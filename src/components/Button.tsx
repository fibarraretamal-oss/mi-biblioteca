import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { colors, radius, TOUCH } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

interface Props {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** primary: rosado, para la acción principal. secondary: contorno azul. danger: eliminar. */
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, icon, kind = 'primary', disabled, accessibilityLabel, style }: Props) {
  const color = kind === 'primary' ? (disabled ? colors.textSoft : colors.text) : kind === 'secondary' ? colors.blue : colors.danger;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        kind === 'primary' ? styles.primary : { borderColor: color, borderWidth: 1.5, backgroundColor: colors.surface },
        pressed && (kind === 'primary' ? styles.primaryPressed : styles.outlinePressed),
        disabled && (kind === 'primary' ? styles.primaryDisabled : styles.outlinePressed),
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color = colors.text }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, pressed && styles.outlinePressed]}
    >
      <Ionicons name={icon} size={24} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.control,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primary: { backgroundColor: colors.pink },
  primaryPressed: { backgroundColor: colors.pinkPressed },
  outlinePressed: { opacity: 0.6 },
  // Se apaga el fondo y no el texto, para que siga siendo legible.
  primaryDisabled: { backgroundColor: colors.pinkDisabled },
  label: { fontSize: 15, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  icon: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: TOUCH / 2 },
});
