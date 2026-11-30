import {
  widgetRows,
  widgetColumns,
  widgetHeightDp,
  widgetSpan,
  clampWidgetHeight,
} from "../src/utils/widgetSize";

describe("widgetSize", () => {
  it("prefers the target cell height from Android 12+", () => {
    expect(widgetRows({ minHeightDp: 40, targetCellHeight: 3 })).toBe(3);
  });

  it("derives rows from minHeight using the 70n - 30 guideline", () => {
    expect(widgetRows({ minHeightDp: 40, targetCellHeight: 0 })).toBe(1);
    expect(widgetRows({ minHeightDp: 110, targetCellHeight: 0 })).toBe(2);
    expect(widgetRows({ minHeightDp: 250, targetCellHeight: 0 })).toBe(4);
  });

  it("keeps the height inside sane limits", () => {
    expect(widgetHeightDp({ minHeightDp: 0, targetCellHeight: 0 })).toBe(96);
    expect(widgetHeightDp({ minHeightDp: 110, targetCellHeight: 0 })).toBe(192);
    expect(widgetHeightDp({ minHeightDp: 2000, targetCellHeight: 0 })).toBe(480);
  });

  it("starts narrow widgets at half width and wide ones at full width", () => {
    expect(widgetColumns({ minWidthDp: 110, targetCellWidth: 0 })).toBe(2);
    expect(widgetSpan({ minWidthDp: 110, targetCellWidth: 0 })).toBe(1);
    expect(widgetSpan({ minWidthDp: 250, targetCellWidth: 0 })).toBe(2);
    expect(widgetSpan({ minWidthDp: 40, targetCellWidth: 4 })).toBe(2);
  });

  it("clamps manual heights", () => {
    expect(clampWidgetHeight(10)).toBe(72);
    expect(clampWidgetHeight(150.4)).toBe(150);
    expect(clampWidgetHeight(5000)).toBe(480);
  });
});
