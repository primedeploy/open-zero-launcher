import AsyncStorage from "@react-native-async-storage/async-storage";
import { HomeWidget, WeatherCity, WidgetPage } from "../types";

const FIRST_LAUNCH_KEY = "@open_fast_launcher:first_launch_complete";
const WEATHER_CITY_KEY = "@open_fast_launcher:weather_city";
const OTA_RESTART_PENDING_KEY = "@open_fast_launcher:ota_restart_pending";
const PLAY_UPDATE_PROMPTED_BOOT_KEY = "@open_fast_launcher:play_update_prompted_boot";
const PLAY_UPDATE_CHECKED_BOOT_KEY = "@open_fast_launcher:play_update_checked_boot";
export const LEGACY_WIDGETS_STORAGE_KEY = "@open_fast_launcher:widgets";
export const WIDGET_PAGES_STORAGE_KEY = "@open_fast_launcher:widget_pages";

function isWeatherCity(value: unknown): value is WeatherCity {
  if (!value || typeof value !== "object") return false;
  const city = value as Record<string, unknown>;
  return (
    typeof city.id === "number" &&
    typeof city.name === "string" &&
    typeof city.latitude === "number" &&
    typeof city.longitude === "number"
  );
}

export async function getWeatherCity(): Promise<WeatherCity | null> {
  try {
    const value = await AsyncStorage.getItem(WEATHER_CITY_KEY);
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    return isWeatherCity(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function setWeatherCity(city: WeatherCity): Promise<void> {
  try {
    await AsyncStorage.setItem(WEATHER_CITY_KEY, JSON.stringify(city));
  } catch {}
}

export async function clearWeatherCity(): Promise<void> {
  try {
    await AsyncStorage.removeItem(WEATHER_CITY_KEY);
  } catch {}
}

export async function checkFirstLaunch(): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(FIRST_LAUNCH_KEY);
    return value !== "true";
  } catch {
    return true;
  }
}

export async function setFirstLaunchComplete(): Promise<void> {
  try {
    await AsyncStorage.setItem(FIRST_LAUNCH_KEY, "true");
  } catch {}
}

function isHomeWidget(value: unknown): value is HomeWidget {
  if (!value || typeof value !== "object") return false;
  const widget = value as Record<string, unknown>;
  return (
    typeof widget.appWidgetId === "number" &&
    typeof widget.provider === "string" &&
    typeof widget.label === "string" &&
    typeof widget.heightDp === "number" &&
    (widget.span === undefined || widget.span === 1 || widget.span === 2)
  );
}

function createWidgetPageId(): string {
  return `widget-page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyWidgetPage(): WidgetPage {
  return { id: createWidgetPageId(), widgets: [] };
}

type StoredWidgetPage = {
  id: string;
  widgets: unknown[];
};

function isStoredWidgetPage(value: unknown): value is StoredWidgetPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return typeof page.id === "string" && page.id.length > 0 && Array.isArray(page.widgets);
}

function parseHomeWidgets(value: unknown): HomeWidget[] {
  return Array.isArray(value) ? value.filter(isHomeWidget) : [];
}

function parseWidgetPages(raw: string): WidgetPage[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const pages = parsed.reduce<WidgetPage[]>((accepted, item) => {
      if (!isStoredWidgetPage(item)) return accepted;
      if (accepted.some((page) => page.id === item.id)) return accepted;
      return [
        ...accepted,
        { id: item.id, widgets: item.widgets.filter(isHomeWidget) },
      ];
    }, []);
    return pages.length > 0 ? pages : null;
  } catch {
    return null;
  }
}

function parseLegacyWidgets(raw: string): HomeWidget[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parseHomeWidgets(parsed);
  } catch {
    return [];
  }
}

async function readItem(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function writeWidgetPages(pages: readonly WidgetPage[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(WIDGET_PAGES_STORAGE_KEY, JSON.stringify(pages));
    return true;
  } catch {
    return false;
  }
}

async function removeLegacyWidgets(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LEGACY_WIDGETS_STORAGE_KEY);
  } catch {
    return;
  }
}

export async function getSavedWidgetPages(): Promise<WidgetPage[]> {
  const storedPagesRaw = await readItem(WIDGET_PAGES_STORAGE_KEY);
  const legacyRaw = await readItem(LEGACY_WIDGETS_STORAGE_KEY);
  const storedPages = storedPagesRaw === null ? null : parseWidgetPages(storedPagesRaw);

  if (storedPages) {
    if (legacyRaw !== null) await removeLegacyWidgets();
    return storedPages;
  }

  if (legacyRaw !== null) {
    const migrated = [
      { id: createWidgetPageId(), widgets: parseLegacyWidgets(legacyRaw) },
    ];
    const saved = await writeWidgetPages(migrated);
    if (saved) await removeLegacyWidgets();
    return migrated;
  }

  const initial = [createEmptyWidgetPage()];
  await writeWidgetPages(initial);
  return initial;
}

export async function saveWidgetPages(pages: readonly WidgetPage[]): Promise<void> {
  await writeWidgetPages(pages);
}

export async function getOtaRestartPending(): Promise<boolean> {
  return (await readItem(OTA_RESTART_PENDING_KEY)) === "1";
}

export async function markOtaRestartPending(): Promise<void> {
  try {
    await AsyncStorage.setItem(OTA_RESTART_PENDING_KEY, "1");
  } catch {}
}

export async function clearOtaRestartPending(): Promise<void> {
  try {
    await AsyncStorage.removeItem(OTA_RESTART_PENDING_KEY);
  } catch {}
}

export async function getPlayUpdatePromptedBootId(): Promise<string | null> {
  return readItem(PLAY_UPDATE_PROMPTED_BOOT_KEY);
}

export async function setPlayUpdatePromptedBootId(bootId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PLAY_UPDATE_PROMPTED_BOOT_KEY, bootId);
  } catch {}
}

export async function clearPlayUpdatePromptedBootId(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PLAY_UPDATE_PROMPTED_BOOT_KEY);
  } catch {}
}

export async function getPlayUpdateCheckedBootId(): Promise<string | null> {
  return readItem(PLAY_UPDATE_CHECKED_BOOT_KEY);
}

export async function setPlayUpdateCheckedBootId(bootId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PLAY_UPDATE_CHECKED_BOOT_KEY, bootId);
  } catch {}
}
