import { StyleSheet } from 'react-native';

export const colors = {
  background: '#FEF9E7',
  surface: '#FFFFFF',
  surfaceSoft: '#FFFDF2',
  border: '#EADFBF',
  text: '#1A1A1A',
  textSoft: '#57534A',
  pink: '#F8C8DC',
  pinkPressed: '#F4B8D0',
  pinkDisabled: '#FCEAF1',
  blue: '#0066FF',
  orange: '#FF6B00',
  orangeSoft: '#FFE6D2',
  /** En las comparaciones: yo en azul, la otra persona en naranjo. */
  mine: '#0066FF',
  theirs: '#FF6B00',
  danger: '#B3261E',
  starEmpty: '#8C8574',
} as const;

export const fonts = {
  title: 'Literata_700Bold',
  titleMedium: 'Literata_600SemiBold',
  text: 'Literata_400Regular',
} as const;

export const radius = { card: 16, control: 12, cover: 6 } as const;

/** En tabletas y computadores el contenido no se estira más allá de lo cómodo para leer. */
export const column = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;
/** Desde este ancho, las secciones pasan al costado y las tarjetas van en columnas. */
export const WIDE = 820;

/** Tamaño mínimo cómodo para el dedo. */
export const TOUCH = 48;

export const type = StyleSheet.create({
  screenTitle: { fontFamily: fonts.title, fontSize: 28, lineHeight: 36, color: colors.text },
  title: { fontFamily: fonts.title, fontSize: 20, lineHeight: 27, color: colors.text },
  cardTitle: { fontFamily: fonts.titleMedium, fontSize: 17, lineHeight: 23, color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.text },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
  small: { fontSize: 13, lineHeight: 18, color: colors.textSoft },
  stamp: { fontSize: 13, lineHeight: 18, color: colors.textSoft, fontVariant: ['tabular-nums'] },
});
