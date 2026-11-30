import * as React from "react";
import { Platform, StyleProp, ViewStyle } from "react-native";
import {
  requireOptionalNativeModule,
  requireNativeView,
  type NativeModule,
} from "expo";

export type WidgetProviderInfo = {
  /** Flattened Android ComponentName of the widget provider. */
  provider: string;
  packageName: string;
  label: string;
  minWidthDp: number;
  minHeightDp: number;
  /** Default size in home screen cells (Android 12+), 0 when unknown. */
  targetCellWidth: number;
  targetCellHeight: number;
};

export type AvailableWidget = WidgetProviderInfo & {
  appLabel: string;
  /** Base64 PNG of the widget or app icon. */
  icon: string | null;
};

export type BoundWidget = WidgetProviderInfo & {
  appWidgetId: number;
};

declare class WidgetHostNativeModule extends NativeModule {
  getAvailableWidgets(): Promise<AvailableWidget[]>;
  getWidgetsInfo(appWidgetIds: number[]): Promise<BoundWidget[]>;
  addWidget(provider: string): Promise<BoundWidget>;
  removeWidget(appWidgetId: number): Promise<void>;
}

const nativeModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<WidgetHostNativeModule>("WidgetHost")
    : null;

/** False on iOS, web, tests, or a native build without the module. */
export const isWidgetHostAvailable = nativeModule !== null;

function getModule(): WidgetHostNativeModule {
  if (!nativeModule) {
    throw new Error("Widgets are only available on Android");
  }
  return nativeModule;
}

export function getAvailableWidgets(): Promise<AvailableWidget[]> {
  return getModule().getAvailableWidgets();
}

export function getWidgetsInfo(appWidgetIds: number[]): Promise<BoundWidget[]> {
  return getModule().getWidgetsInfo(appWidgetIds);
}

/**
 * Binds and configures a widget. Rejects with code `ERR_WIDGET_CANCELLED`
 * when the user declines the permission or cancels the widget setup.
 */
export function addWidget(provider: string): Promise<BoundWidget> {
  return getModule().addWidget(provider);
}

export function removeWidget(appWidgetId: number): Promise<void> {
  return getModule().removeWidget(appWidgetId);
}

export function isWidgetCancelledError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "ERR_WIDGET_CANCELLED"
  );
}

export type WidgetViewProps = {
  appWidgetId: number;
  style?: StyleProp<ViewStyle>;
  onWidgetError?: (event: { nativeEvent: { appWidgetId: number } }) => void;
};

const NativeWidgetView: React.ComponentType<WidgetViewProps> | null =
  isWidgetHostAvailable ? requireNativeView("WidgetHost") : null;

export function WidgetView(props: WidgetViewProps) {
  if (!NativeWidgetView) return null;
  return React.createElement(NativeWidgetView, props);
}
