import type { WidgetSpan } from "../types";

const CELL_HEIGHT_DP = 96;
export const WIDGET_MIN_HEIGHT_DP = 72;
export const WIDGET_MAX_HEIGHT_DP = 480;
export const WIDGET_HEIGHT_STEP_DP = 48;

type WidgetHeightInfo = {
  minHeightDp: number;
  targetCellHeight: number;
};

type WidgetWidthInfo = {
  minWidthDp: number;
  targetCellWidth: number;
};

/** Number of home screen rows a widget asks for. */
export function widgetRows(info: WidgetHeightInfo): number {
  if (info.targetCellHeight > 0) return info.targetCellHeight;
  // Android sizing guideline: a widget n cells tall has a minHeight of about 70n - 30 dp.
  return Math.max(1, Math.ceil((info.minHeightDp + 30) / 70));
}

/** Number of home screen columns a widget asks for. */
export function widgetColumns(info: WidgetWidthInfo): number {
  if (info.targetCellWidth > 0) return info.targetCellWidth;
  return Math.max(1, Math.ceil((info.minWidthDp + 30) / 70));
}

export function clampWidgetHeight(heightDp: number): number {
  return Math.min(
    Math.max(Math.round(heightDp), WIDGET_MIN_HEIGHT_DP),
    WIDGET_MAX_HEIGHT_DP,
  );
}

/** Height in dp used to show a widget on the widgets page. */
export function widgetHeightDp(info: WidgetHeightInfo): number {
  return clampWidgetHeight(
    Math.max(widgetRows(info) * CELL_HEIGHT_DP, info.minHeightDp),
  );
}

/**
 * Widgets up to 2 cells wide start at half the page width; wider ones take
 * the full width. Phones use a 4-column grid, so 2 cells is half the screen.
 */
export function widgetSpan(info: WidgetWidthInfo): WidgetSpan {
  return widgetColumns(info) <= 2 ? 1 : 2;
}
