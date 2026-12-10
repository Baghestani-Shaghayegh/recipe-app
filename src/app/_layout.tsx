import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors, SerifFont } from '@/constants/theme';
import { AccountProvider } from '@/store/account';
import { FeedProvider } from '@/store/feed';
import { KitchenProvider } from '@/store/kitchen';
import { PlanProvider } from '@/store/plan';
import { RecipesProvider } from '@/store/recipes';
import { ShoppingProvider } from '@/store/shopping';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const c = dark ? Colors.dark : Colors.light;
  const base = dark ? DarkTheme : DefaultTheme;

  return (
    // Needed for swipe gestures (pantry rows).
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider
        value={{
          ...base,
          colors: {
            ...base.colors,
            primary: c.accent,
            background: c.background,
            card: c.background,
            text: c.text,
            border: c.border,
          },
        }}>
        <AccountProvider>
          <RecipesProvider>
            <KitchenProvider>
              <PlanProvider>
                <ShoppingProvider>
                  <FeedProvider>
                    <Stack
                      screenOptions={{
                        // A solid header: on iOS 26 the default see-through one lets screens slide
                        // under it, cutting off their top.
                        headerStyle: { backgroundColor: c.background },
                        headerShadowVisible: false,
                        // Titles in the middle on Android and web too (iOS already does this).
                        headerTitleAlign: 'center',
                        headerTintColor: c.accent,
                        headerTitleStyle: {
                          color: c.text,
                          fontFamily: SerifFont,
                          fontSize: 20,
                          fontWeight: '500',
                        },
                      }}>
                      <Stack.Screen
                        name="(tabs)"
                        options={{ headerShown: false, title: 'Recipes' }}
                      />
                      <Stack.Screen name="recipe/[id]" options={{ title: '' }} />
                      <Stack.Screen name="plan/pick" options={{ title: 'Choose a meal' }} />
                      <Stack.Screen
                        name="recipe/edit"
                        // Closes only with Save or Cancel: no swiping it away by accident.
                        options={{
                          title: 'New recipe',
                          presentation: 'modal',
                          gestureEnabled: false,
                        }}
                      />
                      <Stack.Screen
                        name="account"
                        options={{ title: 'Account & sync', presentation: 'modal' }}
                      />
                      <Stack.Screen
                        name="backup"
                        options={{ title: 'Backup', presentation: 'modal' }}
                      />
                      <Stack.Screen name="post/[id]" options={{ headerShown: false, title: '' }} />
                      <Stack.Screen
                        name="post/new"
                        options={{ title: 'Post a recipe video', presentation: 'modal' }}
                      />
                      <Stack.Screen
                        name="recipe/import"
                        options={{
                          title: 'Paste a link',
                          presentation: 'modal',
                          gestureEnabled: false,
                        }}
                      />
                    </Stack>
                  </FeedProvider>
                </ShoppingProvider>
              </PlanProvider>
            </KitchenProvider>
          </RecipesProvider>
        </AccountProvider>
        <StatusBar style="auto" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
