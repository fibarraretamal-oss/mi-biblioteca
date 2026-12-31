import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Field } from '../components/Field';
import { MAX_GOAL, parseInteger, readInYear } from '../domain/books';
import type { RootStack } from '../navigation';
import { Alert } from '../platform/alert';
import { useLibrary } from '../state/Library';
import { colors, type } from '../theme';

/** Meta de libros leídos, para este año o el siguiente. */
export function GoalScreen({ navigation }: NativeStackScreenProps<RootStack, 'Goal'>) {
  const { books, goals, setGoal } = useLibrary();
  const insets = useSafeAreaInsets();
  const thisYear = new Date().getFullYear();
  const saved = (y: number) => goals.find((g) => g.year === y)?.target ?? 0;
  const [year, setYear] = useState(thisYear);
  const [text, setText] = useState(saved(thisYear) ? String(saved(thisYear)) : '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const pick = (y: number) => {
    setYear(y);
    setText(saved(y) ? String(saved(y)) : '');
    setError(undefined);
  };
  const store = async (target: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await setGoal(year, target);
      navigation.goBack();
    } catch {
      setBusy(false);
      Alert.alert('No se guardó la meta', 'Inténtalo otra vez.');
    }
  };
  const submit = () => {
    const target = parseInteger(text);
    if (target === null || target < 1 || target > MAX_GOAL) setError(`Escribe un número entre 1 y ${MAX_GOAL}.`);
    else void store(target);
  };
  const done = readInYear(books, year);

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.backdrop, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.sheet} accessibilityViewIsModal>
        <Text style={type.title} accessibilityRole="header">Meta de lectura</Text>
        <View style={styles.row}>
          {[thisYear, thisYear + 1].map((y) => <Chip key={y} label={String(y)} selected={y === year} onPress={() => pick(y)} />)}
        </View>
        <Field
          label={`Libros para ${year}`} value={text} onChangeText={(t) => { setText(t); setError(undefined); }} error={error}
          keyboardType="number-pad" maxLength={4} onSubmitEditing={submit}
          help={done > 0 ? `Llevas ${done} ${done === 1 ? 'leído' : 'leídos'} ese año.` : 'Cuentan los libros con fecha de término en ese año, también los que no son tuyos.'}
        />
        <View style={styles.row}>
          <Button label="Cancelar" kind="secondary" onPress={() => navigation.goBack()} style={styles.grow} />
          <Button label="Guardar meta" disabled={busy} onPress={submit} style={styles.grow} />
        </View>
        {saved(year) > 0 && <Button label="Quitar meta" kind="danger" disabled={busy} onPress={() => void store(0)} />}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(26,26,26,0.5)', justifyContent: 'center', paddingHorizontal: 16 },
  sheet: { backgroundColor: colors.surfaceSoft, borderRadius: 20, padding: 20, gap: 16, width: '100%', maxWidth: 440, alignSelf: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  grow: { flexGrow: 1 },
});
