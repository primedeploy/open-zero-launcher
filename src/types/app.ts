export type InstalledApp = {
  packageName: string;
  label: string;
  icon: string | null;
  isSystemApp: boolean;
};

export type AppShortcut = {
  id: string;
  packageName: string;
  label: string;
  longLabel?: string;
  icon?: string;
};

export type AppUsage = {
  packageName: string;
  usageCount: number;
  lastUsed: number;
};

export type LauncherState = {
  installedApps: InstalledApp[];
  mostUsedApps: InstalledApp[];
  isLoading: boolean;
};

export type WeatherCity = {
  id: number;
  name: string;
  region: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
};

export type WidgetSpan = 1 | 2;

export type HomeWidget = {
  appWidgetId: number;
  provider: string;
  label: string;
  heightDp: number;
  span?: WidgetSpan;
};

export type WidgetPage = {
  id: string;
  widgets: HomeWidget[];
};
