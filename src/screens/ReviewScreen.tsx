import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '../platform/alert';
import { Button } from '../components/Button';
import { StarInput } from '../components/Stars';
import { Field } from '../components/Field';
import { formatDateTime, parseDateTime, resolveDate } from '../domain/books';
import type { RootStack } from '../navigation';
import { useBook, useLibrary } from '../state/Library';
import { colors, fonts, radius, type } from '../theme';

/** Ventana modal para calificar y reseñar. Se abre sola al terminar un libro. */
export function ReviewScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Review'>) {
  const book = useBook(route.params.bookId);
  const { saveReview } = useLibrary();
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState<number | null>(book?.rating ?? null);
  const [review, setReview] = useState(book?.review ?? '');
  const [ended, setEnded] = useState(book?.finishedAt ? formatDateTime(book.finishedAt) : '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // El libro pudo eliminarse desde otro equipo.
  useEffect(() => {
    if (!book) navigation.goBack();
  }, [book, navigation]);
  if (!book) return null;

  const finished = route.params.justFinished;
  const isRead = book.status === 'leido';
  const endedBefore = book.finishedAt ? formatDateTime(book.finishedAt) : '';
  const changed = rating !== book.rating || review.trim() !== book.review || (isRead && ended.trim() !== endedBefore);

  const save = async () => {
    if (busy) return;
    const finishedAt = isRead ? resolveDate(ended, book.finishedAt) : book.finishedAt;
    if (isRead && ended.trim() && parseDateTime(ended) === null) return setError('Usa el formato 28/12/2026 - 21:30.');
    if (finishedAt !== null && book.startedAt !== null && isRead && finishedAt !== book.finishedAt && finishedAt < book.startedAt) {
      return setError(`No puede ser anterior al inicio, ${formatDateTime(book.startedAt)}.`);
    }
    setBusy(true);
    try {
      await saveReview(book, rating, review, finishedAt);
      navigation.goBack();
    } catch {
      setBusy(false);
      Alert.alert('No se guardó la reseña', 'Inténtalo otra vez.');
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.backdrop, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.sheet} accessibilityViewIsModal>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.head}>
            <Text style={[type.title, styles.center]} accessibilityRole="header">{finished ? '¡Terminaste el libro!' : 'Calificación y reseña'}</Text>
            <Text style={[type.body, styles.center]}>{book.title}</Text>
          </View>
          <StarInput value={rating} onChange={setRating} />
          <View style={styles.field}>
            <Text style={type.label}>Mi reseña</Text>
            <TextInput
              value={review}
              onChangeText={setReview}
              multiline
              maxLength={20000}
              textAlignVertical="top"
              accessibilityLabel="Mi reseña"
              placeholder="Qué te pareció, qué te quedó dando vueltas, una frase que quieras recordar…"
              placeholderTextColor={colors.textSoft}
              style={styles.input}
            />
          </View>
          {isRead && (
            <Field
              label="Término de lectura" value={ended} onChangeText={(t) => { setEnded(t); setError(undefined); }} error={error}
              placeholder="28/12/2026 - 21:30" keyboardType="numbers-and-punctuation" maxLength={18}
              help="Cámbiala si lo leíste antes. Si no la recuerdas, bórrala y no contará para la meta del año."
            />
          )}
          <View style={styles.actions}>
            <Button label={finished ? 'Más tarde' : 'Cancelar'} kind="secondary" onPress={() => navigation.goBack()} style={styles.action} />
            <Button label="Guardar" onPress={save} disabled={busy || !changed} style={styles.action} />
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(26,26,26,0.5)', justifyContent: 'center', paddingHorizontal: 16 },
  sheet: { backgroundColor: colors.surfaceSoft, borderRadius: 20, maxHeight: '100%', flexShrink: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  content: { padding: 20, gap: 16 },
  head: { gap: 4 },
  center: { textAlign: 'center' },
  field: { gap: 6 },
  input: {
    minHeight: 170, maxHeight: 320, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.control, padding: 14,
    fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.text, backgroundColor: colors.surface,
  },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
