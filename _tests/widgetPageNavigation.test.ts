import { resolveWidgetPageSwipe } from "../src/utils/widgetPageNavigation";

describe("resolveWidgetPageSwipe", () => {
  it("opens the next page on a left swipe when one exists", () => {
    expect(
      resolveWidgetPageSwipe({
        dx: -80,
        dy: 0,
        pageIndex: 0,
        pageCount: 2,
        touchStartedOnWidget: false,
      }),
    ).toBe("next");
  });

  it("stays on the last page when swiping left", () => {
    expect(
      resolveWidgetPageSwipe({
        dx: -80,
        dy: 10,
        pageIndex: 1,
        pageCount: 2,
        touchStartedOnWidget: false,
      }),
    ).toBe("stay");
  });

  it("returns home from the first page on a right swipe", () => {
    expect(
      resolveWidgetPageSwipe({
        dx: 80,
        dy: 0,
        pageIndex: 0,
        pageCount: 3,
        touchStartedOnWidget: false,
      }),
    ).toBe("home");
  });

  it("opens the previous page on a right swipe", () => {
    expect(
      resolveWidgetPageSwipe({
        dx: 80,
        dy: -10,
        pageIndex: 2,
        pageCount: 3,
        touchStartedOnWidget: false,
      }),
    ).toBe("previous");
  });

  it("ignores swipes that start on a widget", () => {
    expect(
      resolveWidgetPageSwipe({
        dx: 120,
        dy: 0,
        pageIndex: 0,
        pageCount: 2,
        touchStartedOnWidget: true,
      }),
    ).toBe("stay");
    expect(
      resolveWidgetPageSwipe({
        dx: -120,
        dy: 0,
        pageIndex: 0,
        pageCount: 2,
        touchStartedOnWidget: true,
      }),
    ).toBe("stay");
  });

  it("ignores vertical movement and short swipes", () => {
    expect(
      resolveWidgetPageSwipe({
        dx: -40,
        dy: -120,
        pageIndex: 0,
        pageCount: 2,
        touchStartedOnWidget: false,
      }),
    ).toBe("stay");
    expect(
      resolveWidgetPageSwipe({
        dx: 50,
        dy: 0,
        pageIndex: 1,
        pageCount: 2,
        touchStartedOnWidget: false,
      }),
    ).toBe("stay");
  });
});
