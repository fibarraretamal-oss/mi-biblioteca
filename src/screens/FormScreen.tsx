import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert } from '../platform/alert';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Cover } from '../components/Cover';
import { CropModal } from '../components/CropModal';
import { Field } from '../components/Field';
import { ScreenHeader } from '../components/ScreenHeader';
import { cropCover, pickImage } from '../data/covers';
import type { PickedImage } from '../data/covers';
import { DEFAULT_GENRES, formatDateTime, genresOf, normalize, parseInteger, resolveDate, SECTION_NAME, STATUSES, validateForm } from '../domain/books';
import type { FormErrors, FormValues } from '../domain/books';
import { CENTERED } from '../domain/crop';
import type { Framing } from '../domain/crop';
import type { Status } from '../domain/types';
import type { RootStack } from '../navigation';
import { useBook, useLibrary } from '../state/Library';
import type { CoverChange } from '../state/Library';
import { colors, column, type } from '../theme';

const dateText = (ms: number | null | undefined) => (ms ? formatDateTime(ms) : '');

export function FormScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Form'>) {
  const { books, addBook, updateBook } = useLibrary();
  const book = useBook(route.params.bookId ?? '') ?? null;
  const { bottom } = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const [status, setStatus] = useState<Status>(route.params.status);
  const [initial] = useState<FormValues>(() => ({
    title: book?.title ?? '',
    author: book?.author ?? '',
    genre: book?.genre ?? '',
    publisher: book?.publisher ?? '',
    totalPages: book ? String(book.totalPages) : '',
    startedAt: dateText(book?.startedAt),
    finishedAt: dateText(book?.finishedAt),
  }));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [cover, setCover] = useState<CoverChange>({ type: 'keep' });
  const [picked, setPicked] = useState<{ image: PickedImage; framing: Framing } | null>(null);
  const [cropping, setCropping] = useState(false);
  const [busy, setBusy] = useState<'photo' | 'saving' | null>(null);
  const [saved, setSaved] = useState(false);

  const dirty = cover.type !== 'keep' || (Object.keys(initial) as (keyof FormValues)[]).some((k) => values[k] !== initial[k]);

  usePreventRemove(dirty && !saved, ({ data }) => {
    Alert.alert('¿Salir sin guardar?', 'Se perderán los cambios que hiciste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  useEffect(() => {
    if (saved) navigation.goBack();
  }, [saved, navigation]);

  const genres = useMemo(() => {
    const used = genresOf(books);
    const known = new Set(used.map(normalize));
    return [...used, ...DEFAULT_GENRES.filter((g) => !known.has(normalize(g)))];
  }, [books]);

  const set = (key: keyof FormValues) => (text: string) => {
    setValues((v) => ({ ...v, [key]: text }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const applyCrop = async (image: PickedImage, framing: Framing) => {
    setBusy('photo');
    try {
      const tempUri = await cropCover(image, framing);
      setCover({ type: 'new', tempUri });
      setPicked({ image, framing });
    } catch {
      Alert.alert('No se pudo recortar la foto', 'Prueba con otra imagen.');
    } finally {
      setBusy(null);
    }
  };

  const choosePhoto = async (source: 'camera' | 'gallery') => {
    if (busy) return;
    setBusy('photo');
    try {
      const image = await pickImage(source);
      if (image) await applyCrop(image, CENTERED);
    } catch (e) {
      Alert.alert('No se pudo usar la foto', e instanceof Error ? e.message : 'Prueba con otra imagen.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (busy) return;
    const found = validateForm(values, { book, status });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      if (found.title || found.author) scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setBusy('saving');
    const fields = {
      title: values.title.trim(),
      author: values.author.trim(),
      genre: values.genre.trim(),
      publisher: values.publisher.trim(),
      totalPages: parseInteger(values.totalPages)!,
    };
    const showsStart = status === 'leyendo' || status === 'leido';
    const dates = {
      startedAt: showsStart ? resolveDate(values.startedAt, book?.startedAt ?? null) : book?.startedAt ?? null,
      finishedAt: status === 'leido' ? resolveDate(values.finishedAt, book?.finishedAt ?? null) : book?.finishedAt ?? null,
    };
    try {
      if (book) {
        await updateBook(book, fields, cover, dates);
        setSaved(true);
      } else {
        const created = await addBook(fields, status, cover, dates);
        if (status === 'leido') {
          setSaved(true);
          // Se abre después de cerrar el formulario, para calificarlo de inmediato.
          setTimeout(() => navigation.navigate('Review', { bookId: created.id, justFinished: true }), 350);
        } else {
          setSaved(true);
        }
      }
    } catch {
      setBusy(null);
      Alert.alert('No se guardó el libro', 'Revisa que quede espacio libre e inténtalo otra vez.');
    }
  };

  const hasCover = cover.type === 'new' || (cover.type === 'keep' && !!book?.coverFile);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScreenHeader title={book ? 'Editar libro' : 'Añadir libro'} onBack={() => navigation.goBack()} close />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: bottom + 32 }]}>
        {!book && (
          <View style={styles.group}>
            <Text style={type.label}>Sección</Text>
            <View style={styles.chips}>
              {STATUSES.map((s) => <Chip key={s} label={SECTION_NAME[s]} selected={s === status} onPress={() => setStatus(s)} />)}
            </View>
          </View>
        )}

        <View style={styles.coverRow}>
          <Cover
            title={values.title}
            author={values.author}
            width={112}
            uri={cover.type === 'new' ? cover.tempUri : null}
            file={cover.type === 'keep' ? book?.coverFile : null}
          />
          <View style={styles.coverActions}>
            <Button label={busy === 'photo' ? 'Preparando foto…' : 'Tomar foto'} icon="camera-outline" disabled={busy !== null} onPress={() => choosePhoto('camera')} />
            <Button label={Platform.OS === 'web' ? 'Elegir imagen' : 'Elegir de galería'} icon="images-outline" kind="secondary" disabled={busy !== null} onPress={() => choosePhoto('gallery')} />
            {picked && cover.type === 'new' && (
              <Button label="Ajustar encuadre" icon="crop-outline" kind="secondary" disabled={busy !== null} onPress={() => setCropping(true)} />
            )}
            {hasCover && (
              <Button label="Quitar portada" kind="danger" disabled={busy !== null} onPress={() => { setPicked(null); setCover(book?.coverFile ? { type: 'remove' } : { type: 'keep' }); }} />
            )}
          </View>
        </View>

        <Field label="Título" required value={values.title} onChangeText={set('title')} error={errors.title} autoCapitalize="sentences" maxLength={300} />
        <Field label="Autor/a" required value={values.author} onChangeText={set('author')} error={errors.author} autoCapitalize="words" maxLength={300} />
        <Field
          label="Total de páginas" required value={values.totalPages} onChangeText={set('totalPages')} error={errors.totalPages}
          keyboardType="number-pad" maxLength={6}
        />

        <View style={styles.group}>
          <Field label="Género" value={values.genre} onChangeText={set('genre')} help="Escribe el tuyo o elige uno. Los que agregues quedan en la lista." maxLength={60} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.genreScroll} contentContainerStyle={styles.genreRow}>
            {genres.map((g) => {
              const selected = normalize(g) === normalize(values.genre);
              return <Chip key={g} label={g} selected={selected} onPress={() => set('genre')(selected ? '' : g)} />;
            })}
          </ScrollView>
        </View>

        <Field label="Editorial" value={values.publisher} onChangeText={set('publisher')} autoCapitalize="words" maxLength={200} />

        {(status === 'leyendo' || status === 'leido') && (
          <Field
            label="Inicio de lectura" value={values.startedAt} onChangeText={set('startedAt')} error={errors.startedAt}
            placeholder="28/12/2026 - 21:30" keyboardType="numbers-and-punctuation" maxLength={18}
            help={book ? undefined : status === 'leyendo' ? 'Si lo dejas vacío, se registra la fecha y hora de ahora.' : 'Opcional, si recuerdas cuándo lo empezaste.'}
          />
        )}
        {status === 'leido' && (
          <Field
            label="Término de lectura" value={values.finishedAt} onChangeText={set('finishedAt')} error={errors.finishedAt}
            placeholder="28/12/2026 - 21:30" keyboardType="numbers-and-punctuation" maxLength={18}
            help={book ? undefined : 'Si lo dejas vacío, se registra la fecha y hora de ahora.'}
          />
        )}

        <Button
          label={busy === 'saving' ? 'Guardando…' : book ? 'Guardar cambios' : `Añadir a ${SECTION_NAME[status]}`}
          disabled={busy !== null}
          onPress={save}
        />
      </ScrollView>

      {cropping && picked && (
        <CropModal
          image={picked.image}
          initial={picked.framing}
          onCancel={() => setCropping(false)}
          onDone={(framing) => { setCropping(false); void applyCrop(picked.image, framing); }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 20, ...column },
  group: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  coverRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  coverActions: { flex: 1, gap: 10 },
  genreScroll: { marginHorizontal: -16 },
  genreRow: { gap: 8, paddingHorizontal: 16 },
});
