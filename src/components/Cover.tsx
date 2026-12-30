import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { coverUri } from '../data/covers';
import { colors, fonts, radius } from '../theme';

/** Tapas de tela para los libros sin foto; el color depende del título, así no cambia. */
const CLOTHS = [
  { cloth: '#F8C8DC', spine: '#E79ABA' },
  { cloth: '#CFE0FF', spine: '#7FAEFF' },
  { cloth: '#FFD9B8', spine: '#FFA45C' },
  { cloth: '#FBE9A9', spine: '#E8C75A' },
];

interface Props {
  title: string;
  author?: string;
  width: number;
  file?: string | null;
  /** Imagen temporal del formulario; tiene prioridad sobre file. */
  uri?: string | null;
}

export function Cover({ title, author = '', width, file, uri }: Props) {
  const source = uri ?? (file ? coverUri(file) : null);
  const [failed, setFailed] = useState<string | null>(null);
  const size = { width, height: width * 1.5 };

  if (source && failed !== source) {
    return (
      <Image
        source={{ uri: source }}
        style={[styles.cover, size]}
        resizeMode="cover"
        onError={() => setFailed(source)}
        accessibilityLabel={title ? `Portada de ${title}` : 'Portada'}
      />
    );
  }

  const seed = [...title].reduce((sum, c) => sum + (c.codePointAt(0) ?? 0), 0);
  const { cloth, spine } = CLOTHS[seed % CLOTHS.length];
  const font = Math.max(9, width / 7.5);
  return (
    <View style={[styles.cover, size, { backgroundColor: cloth }]} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={[styles.spine, { width: width * 0.09, backgroundColor: spine }]} />
      <View style={[styles.plate, { marginLeft: width * 0.09, padding: width * 0.08 }]}>
        <Text allowFontScaling={false} numberOfLines={4} style={[styles.plateTitle, { fontSize: font, lineHeight: font * 1.25 }]}>{title}</Text>
        <Text allowFontScaling={false} numberOfLines={2} style={[styles.plateAuthor, { fontSize: font * 0.75, lineHeight: font }]}>{author}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: radius.cover, overflow: 'hidden', backgroundColor: colors.border },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  plate: { flex: 1, justifyContent: 'space-between' },
  plateTitle: { fontFamily: fonts.titleMedium, color: colors.text },
  plateAuthor: { color: colors.text },
});
