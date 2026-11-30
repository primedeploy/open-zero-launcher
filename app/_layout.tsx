import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PlayUpdateModal } from "../src/components";
import { useStartupUpdates } from "../src/controllers";

export default function RootLayout() {
  const { playUpdateVisible, updateFromPlay, dismissPlayUpdate } =
    useStartupUpdates();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "#000000" },
          }}
        />
        <PlayUpdateModal
          visible={playUpdateVisible}
          onUpdate={updateFromPlay}
          onCancel={dismissPlayUpdate}
        />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
