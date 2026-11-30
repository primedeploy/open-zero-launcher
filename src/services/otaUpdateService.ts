import * as Updates from "expo-updates";
import {
  clearOtaRestartPending,
  markOtaRestartPending,
} from "./storageService";

export async function applyAvailableOtaUpdate(
  dev: boolean = typeof __DEV__ !== "undefined" && __DEV__,
): Promise<boolean> {
  try {
    if (dev || !Updates.isEnabled) return false;

    if (Updates.isEmergencyLaunch) {
      await clearOtaRestartPending();
      return false;
    }

    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return false;

    const fetched = await Updates.fetchUpdateAsync();
    if (!fetched.isNew) return false;

    await markOtaRestartPending();
    try {
      await Updates.reloadAsync();
    } catch (error) {
      await clearOtaRestartPending();
      throw error;
    }
    return true;
  } catch (error) {
    console.error("OTA update check failed:", error);
    return false;
  }
}
