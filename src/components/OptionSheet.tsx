import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, TOUCH, type } from '../theme';
import { Button } from './Button';
import type { IconName } from './Button';

export interface Option {
  label: string;
  detail?: string;
  icon?: IconName;
  selected?: boolean;
  onPress: () => void;
}

/** Lista de opciones que se abre desde abajo. Se cierra al elegir una o al tocar fuera. */
export function OptionSheet({ title, message, options, onClose }: { title: string; message?: string; options: Option[]; onClose: () => void }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.backdrop, { paddingTop: top + 24 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar opciones" />
        <View style={[styles.sheet, { paddingBottom: bottom + 16 }]} accessibilityViewIsModal>
          <Text style={type.title} accessibilityRole="header">{title}</Text>
          {message && <Text style={type.body}>{message}</Text>}
          <ScrollView style={styles.list}>
            {options.map((o) => (
              <Pressable
                key={o.label}
                accessibilityRole="button"
                accessibilityState={{ selected: o.selected }}
                accessibilityLabel={o.label}
                onPress={() => { onClose(); o.onPress(); }}
                style={({ pressed }) => [styles.option, o.selected && styles.selected, pressed && { opacity: 0.6 }]}
              >
                {o.icon && <Ionicons name={o.icon} size={22} color={colors.blue} />}
                <View style={styles.text}>
                  <Text style={type.label}>{o.label}</Text>
                  {o.detail && <Text style={type.small}>{o.detail}</Text>}
                </View>
                {o.selected && <Ionicons name="checkmark" size={22} color={colors.blue} />}
              </Pressable>
            ))}
          </ScrollView>
          <Button label="Cancelar" kind="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(26,26,26,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surfaceSoft, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12,
    width: '100%', maxWidth: 520, maxHeight: '100%', flexShrink: 1, alignSelf: 'center',
  },
  list: { flexGrow: 0, flexShrink: 1 },
  option: { minHeight: TOUCH + 4, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.control },
  selected: { backgroundColor: colors.pink },
  text: { flex: 1 },
});
