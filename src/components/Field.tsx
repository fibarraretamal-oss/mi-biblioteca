import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { colors, radius, TOUCH, type } from '../theme';

interface Props extends TextInputProps {
  label: string;
  required?: boolean;
  error?: string;
  help?: string;
}

export function Field({ label, required, error, help, style, ...input }: Props) {
  return (
    <View style={styles.box}>
      <Text style={type.label}>{label}{required ? ' (obligatorio)' : ''}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSoft}
        style={[styles.input, error ? { borderColor: colors.danger } : null, style]}
        {...input}
      />
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : help ? <Text style={type.small}>{help}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  input: {
    minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.control, paddingHorizontal: 14,
    paddingVertical: 10, fontSize: 16, color: colors.text, backgroundColor: colors.surface,
  },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
});
