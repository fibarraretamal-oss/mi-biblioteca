import { Literata_400Regular } from '@expo-google-fonts/literata/400Regular';
import { Literata_600SemiBold } from '@expo-google-fonts/literata/600SemiBold';
import { Literata_700Bold } from '@expo-google-fonts/literata/700Bold';
import Ionicons from '@expo/vector-icons/Ionicons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Button } from './src/components/Button';
import { TabBar } from './src/components/TabBar';
import type { RootStack } from './src/navigation';
import { AccountScreen } from './src/screens/AccountScreen';
import { CountsScreen } from './src/screens/CountsScreen';
import { DetailScreen } from './src/screens/DetailScreen';
import { FormScreen } from './src/screens/FormScreen';
import { GoalScreen } from './src/screens/GoalScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { ReviewScreen } from './src/screens/ReviewScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TogetherScreen } from './src/screens/TogetherScreen';
import { LibraryProvider, useLibrary } from './src/state/Library';
import { SyncProvider } from './src/sync/Sync';
import { colors, type, WIDE } from './src/theme';

void SplashScreen.preventAutoHideAsync();

const Stack = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator();

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: colors.blue, background: colors.background, card: colors.surface, text: colors.text, border: colors.border },
};

const Inventory = () => <LibraryScreen status="inventario" />;
const Wishlist = () => <LibraryScreen status="deseado" />;
const Reading = () => <LibraryScreen status="leyendo" />;
const Finished = () => <LibraryScreen status="leido" />;

function Tabs() {
  const wide = useWindowDimensions().width >= WIDE;
  return (
    <Tab.Navigator tabBar={(props) => <TabBar {...props} side={wide} />} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom' }} backBehavior="initialRoute">
      <Tab.Screen name="Mis libros" component={Inventory} />
      <Tab.Screen name="Libros que quiero" component={Wishlist} />
      <Tab.Screen name="Leyendo" component={Reading} />
      <Tab.Screen name="Leídos" component={Finished} />
      <Tab.Screen name="Juntos" component={TogetherScreen} />
    </Tab.Navigator>
  );
}

function Root() {
  const { phase, retry } = useLibrary();
  const [fontsReady, fontError] = useFonts({ Literata_400Regular, Literata_600SemiBold, Literata_700Bold, ...Ionicons.font });
  const ready = phase !== 'loading' && (fontsReady || fontError !== null);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (phase === 'error') {
    return (
      <View style={styles.error}>
        <Text style={type.title}>No se pudo abrir tu biblioteca</Text>
        <Text style={[type.body, styles.center]}>Tus datos siguen guardados. Revisa que quede espacio libre e inténtalo otra vez.</Text>
        <Button label="Reintentar" onPress={retry} />
      </View>
    );
  }
  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Detail" component={DetailScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Account" component={AccountScreen} />
        <Stack.Screen name="Counts" component={CountsScreen} />
        <Stack.Screen name="Goal" component={GoalScreen} options={{ presentation: 'transparentModal', animation: 'fade' }} />
        <Stack.Screen name="Form" component={FormScreen} options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="Review" component={ReviewScreen} options={{ presentation: 'transparentModal', animation: 'fade' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <LibraryProvider>
        <SyncProvider>
          <Root />
        </SyncProvider>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  center: { textAlign: 'center' },
});
