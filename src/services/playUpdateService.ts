import { Linking, Platform } from "react-native";
import * as Application from "expo-application";
import { getBootId, isPlayUpdateAvailable } from "../../modules/play-update";
import { applyAvailableOtaUpdate } from "./otaUpdateService";
import {
  clearOtaRestartPending,
  clearPlayUpdatePromptedBootId,
  getOtaRestartPending,
  getPlayUpdateCheckedBootId,
  getPlayUpdatePromptedBootId,
  setPlayUpdateCheckedBootId,
  setPlayUpdatePromptedBootId,
} from "./storageService";

const PLAY_PACKAGE_ID = "com.primedeploy.openzerolauncher";

export type PlayPromptState = {
  updateAvailable: boolean;
  bootId: string | null;
  promptedBootId: string | null;
  checkedBootId: string | null;
  restartedFromOta: boolean;
};

export function shouldPromptPlayUpdate(
  input: Omit<PlayPromptState, "checkedBootId">,
): boolean {
  if (!input.updateAvailable || !input.bootId) return false;
  if (input.promptedBootId === input.bootId) return false;

  const rebootedSincePrompt =
    input.promptedBootId !== null && input.promptedBootId !== input.bootId;
  return input.restartedFromOta || rebootedSincePrompt;
}

export function shouldCheckPlayThisLaunch(
  input: Omit<PlayPromptState, "updateAvailable">,
): boolean {
  if (input.bootId !== null && input.checkedBootId === input.bootId) return false;
  return shouldPromptPlayUpdate({ ...input, updateAvailable: true });
}

export async function resolvePlayUpdatePrompt(): Promise<boolean> {
  if (Platform.OS !== "android") return false;

  const bootId = await getBootId();
  const restartedFromOta = await getOtaRestartPending();
  if (!bootId) {
    if (restartedFromOta) await clearOtaRestartPending();
    return false;
  }

  const [promptedBootId, checkedBootId] = await Promise.all([
    getPlayUpdatePromptedBootId(),
    getPlayUpdateCheckedBootId(),
  ]);

  const launch = { bootId, promptedBootId, checkedBootId, restartedFromOta };
  if (!shouldCheckPlayThisLaunch(launch)) {
    if (restartedFromOta && promptedBootId === bootId) {
      await clearOtaRestartPending();
    }
    return false;
  }

  let updateAvailable = false;
  try {
    updateAvailable = await isPlayUpdateAvailable();
  } catch (error) {
    console.error("Play update check failed:", error);
    await setPlayUpdateCheckedBootId(bootId);
    return false;
  }

  await setPlayUpdateCheckedBootId(bootId);
  await clearOtaRestartPending();

  if (!updateAvailable) {
    await clearPlayUpdatePromptedBootId();
    return false;
  }

  if (!shouldPromptPlayUpdate({ ...launch, updateAvailable })) return false;

  await setPlayUpdatePromptedBootId(bootId);
  return true;
}

export type UserUpdateResult = "ota" | "play" | "current" | "failed";

export async function checkForUserUpdate(
  dev?: boolean,
): Promise<UserUpdateResult> {
  if (await applyAvailableOtaUpdate(dev)) return "ota";
  try {
    return (await isPlayUpdateAvailable()) ? "play" : "current";
  } catch (error) {
    console.error("Play update check failed:", error);
    return "failed";
  }
}

export async function openPlayStoreListing(): Promise<void> {
  const packageName = Application.applicationId || PLAY_PACKAGE_ID;
  const marketUrl = `market://details?id=${packageName}`;
  const webUrl = `https://play.google.com/store/apps/details?id=${packageName}`;
  try {
    await Linking.openURL(marketUrl);
  } catch {
    await Linking.openURL(webUrl);
  }
}
