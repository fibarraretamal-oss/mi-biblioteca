import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, type } from '../theme';
import { IconButton } from './Button';

/** Encabezado de las pantallas que se abren sobre las pestañas. */
export function ScreenHeader({ title, onBack, close }: { title: string; onBack: () => void; close?: boolean }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top + 4 }]}>
      <IconButton icon={close ? 'close' : 'arrow-back'} label={close ? 'Cerrar' : 'Volver'} onPress={onBack} />
      <Text style={[type.title, styles.title]} numberOfLines={1} accessibilityRole="header">{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingBottom: 4,
    backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { flex: 1 },
});
