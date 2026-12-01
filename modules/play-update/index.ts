import { Platform } from "react-native";
import { requireOptionalNativeModule, type NativeModule } from "expo";

declare class PlayUpdateNativeModule extends NativeModule {
  getBootId(): Promise<string>;
  isPlayUpdateAvailable(): Promise<boolean>;
}

const nativeModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<PlayUpdateNativeModule>("PlayUpdate")
    : null;

export function getBootId(): Promise<string | null> {
  if (!nativeModule) return Promise.resolve(null);
  return nativeModule.getBootId().catch(() => null);
}

export function isPlayUpdateAvailable(): Promise<boolean> {
  if (!nativeModule) return Promise.resolve(false);
  return nativeModule.isPlayUpdateAvailable();
}
