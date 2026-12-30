import { useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PickedImage } from '../data/covers';
import { CENTERED, clampFraming, COVER_RATIO } from '../domain/crop';
import type { Framing } from '../domain/crop';
import { colors, type } from '../theme';
import { Button, IconButton } from './Button';

interface Props {
  image: PickedImage;
  initial: Framing;
  onCancel: () => void;
  onDone: (framing: Framing) => void;
}

/** Ajuste opcional del encuadre: arrastrar con un dedo, acercar con dos o con los botones. */
export function CropModal({ image, initial, onCancel, onDone }: Props) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [framing, setFraming] = useState<Framing>(initial);

  const frameWidth = Math.min(window.width - 64, (window.height - insets.top - insets.bottom - 280) * COVER_RATIO, 420);
  const frameHeight = frameWidth / COVER_RATIO;
  // Escala con la que la imagen cubre justo el marco cuando zoom = 1.
  const base = Math.max(frameWidth / image.width, frameHeight / image.height);

  const latest = useRef({ framing, base });
  latest.current = { framing, base };
  const gesture = useRef({ x: 0, y: 0, distance: 0, touches: 0 });

  const responder = useMemo(() => {
    const read = (e: GestureResponderEvent) => {
      const t = e.nativeEvent.touches;
      if (t.length < 2) {
        const p = t[0] ?? e.nativeEvent;
        return { x: p.pageX, y: p.pageY, distance: 0, touches: 1 };
      }
      return {
        x: (t[0].pageX + t[1].pageX) / 2,
        y: (t[0].pageY + t[1].pageY) / 2,
        distance: Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY),
        touches: 2,
      };
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => { gesture.current = read(e); },
      onPanResponderMove: (e) => {
        const now = read(e);
        const before = gesture.current;
        gesture.current = now;
        // Al poner o levantar un dedo se parte de nuevo, para que la imagen no salte.
        if (now.touches !== before.touches) return;
        const { framing: f, base: b } = latest.current;
        const zoom = now.touches === 2 && before.distance > 0 ? f.zoom * (now.distance / before.distance) : f.zoom;
        const next = clampFraming({
          zoom,
          centerX: f.centerX - (now.x - before.x) / (image.width * b * f.zoom),
          centerY: f.centerY - (now.y - before.y) / (image.height * b * f.zoom),
        }, image.width, image.height);
        latest.current.framing = next;
        setFraming(next);
      },
    });
  }, [image.width, image.height]);

  const zoomBy = (factor: number) => setFraming((f) => clampFraming({ ...f, zoom: f.zoom * factor }, image.width, image.height));
  const width = image.width * base * framing.zoom;
  const height = image.height * base * framing.zoom;

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Text style={type.title} accessibilityRole="header">Ajustar portada</Text>
        <Text style={type.small}>Arrastra la imagen y usa dos dedos para acercarla.</Text>
        <View style={styles.stage}>
          <View testID="crop-frame" style={[styles.frame, { width: frameWidth, height: frameHeight }]} {...responder.panHandlers}>
            <Image
              source={{ uri: image.uri }}
              style={{
                position: 'absolute', width, height,
                left: frameWidth / 2 - framing.centerX * width,
                top: frameHeight / 2 - framing.centerY * height,
              }}
            />
          </View>
        </View>
        <View style={styles.zoom}>
          <IconButton icon="remove-circle-outline" label="Alejar" color={colors.blue} onPress={() => zoomBy(1 / 1.2)} />
          <Button label="Centrar" kind="secondary" onPress={() => setFraming(CENTERED)} />
          <IconButton icon="add-circle-outline" label="Acercar" color={colors.blue} onPress={() => zoomBy(1.2)} />
        </View>
        <View style={styles.actions}>
          <Button label="Cancelar" kind="secondary" onPress={onCancel} style={styles.action} />
          <Button label="Usar encuadre" onPress={() => onDone(framing)} style={styles.action} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center', paddingHorizontal: 16 },
  stage: { flex: 1, justifyContent: 'center' },
  frame: { overflow: 'hidden', borderRadius: 8, outlineWidth: 3, outlineColor: colors.blue, outlineStyle: 'solid', backgroundColor: colors.border },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  actions: { flexDirection: 'row', gap: 12, alignSelf: 'stretch' },
  action: { flex: 1 },
});
