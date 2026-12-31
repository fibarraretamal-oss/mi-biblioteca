import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../theme';

/** Reseña resumida a tres líneas, que se puede abrir completa. */
export function ExpandableText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 160 || text.includes('\n');
  return (
    <View>
      <Text style={type.body} numberOfLines={open ? undefined : 3}>{text}</Text>
      {long && (
        <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.more}>
          <Text style={styles.label}>{open ? 'Ver menos' : 'Leer reseña completa'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  more: { minHeight: 44, justifyContent: 'center' },
  label: { color: colors.blue, fontSize: 15, fontWeight: '600' },
});
