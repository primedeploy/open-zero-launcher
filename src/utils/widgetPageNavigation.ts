export const WIDGET_PAGE_SWIPE_THRESHOLD = 50;

export type WidgetPageSwipe = "next" | "previous" | "home" | "stay";

type WidgetPageSwipeInput = {
  dx: number;
  dy: number;
  pageIndex: number;
  pageCount: number;
  touchStartedOnWidget: boolean;
};

export function resolveWidgetPageSwipe(input: WidgetPageSwipeInput): WidgetPageSwipe {
  if (input.touchStartedOnWidget) return "stay";
  if (Math.abs(input.dx) <= Math.abs(input.dy)) return "stay";
  if (Math.abs(input.dx) <= WIDGET_PAGE_SWIPE_THRESHOLD) return "stay";
  if (input.dx < 0) {
    return input.pageIndex < input.pageCount - 1 ? "next" : "stay";
  }
  return input.pageIndex > 0 ? "previous" : "home";
}
