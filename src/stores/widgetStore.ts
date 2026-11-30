import { create } from "zustand";
import { HomeWidget, WidgetPage, WidgetSpan } from "../types";
import { clampWidgetHeight } from "../utils/widgetSize";
import {
  createEmptyWidgetPage,
  getSavedWidgetPages,
  saveWidgetPages,
} from "../services/storageService";
import {
  getWidgetsInfo,
  isWidgetHostAvailable,
  removeWidget as removeNativeWidget,
} from "../../modules/widget-host";

type WidgetStore = {
  pages: WidgetPage[];
  isLoaded: boolean;
  loadWidgets: () => Promise<void>;
  addWidget: (pageId: string, widget: HomeWidget) => Promise<void>;
  removeWidget: (appWidgetId: number) => Promise<void>;
  /** Moves a widget one place up (-1) or down (+1) inside its page. */
  moveWidget: (appWidgetId: number, direction: -1 | 1) => Promise<void>;
  resizeWidget: (
    appWidgetId: number,
    size: { heightDp?: number; span?: WidgetSpan },
  ) => Promise<void>;
  addPage: () => Promise<number>;
  /** Returns the page index to show, or null when the page cannot be deleted. */
  deletePage: (pageId: string) => Promise<number | null>;
};

function placeWidget(
  pages: readonly WidgetPage[],
  pageId: string,
  widget: HomeWidget,
): WidgetPage[] {
  const targetId = pages.some((page) => page.id === pageId) ? pageId : pages[0]?.id;
  if (!targetId) return [...pages];
  return pages.map((page) => {
    const remaining = page.widgets.filter((item) => item.appWidgetId !== widget.appWidgetId);
    if (page.id !== targetId) return { ...page, widgets: remaining };
    return { ...page, widgets: [...remaining, widget] };
  });
}

function relocateWidget(
  widgets: readonly HomeWidget[],
  appWidgetId: number,
  direction: -1 | 1,
): readonly HomeWidget[] | null {
  const index = widgets.findIndex((widget) => widget.appWidgetId === appWidgetId);
  if (index < 0) return null;
  const target = index + direction;
  if (target < 0 || target >= widgets.length) return widgets;
  const moved = widgets[index];
  const displaced = widgets[target];
  return widgets.map((widget, widgetIndex) => {
    if (widgetIndex === index) return displaced;
    if (widgetIndex === target) return moved;
    return widget;
  });
}

async function releaseNativeWidget(appWidgetId: number): Promise<void> {
  if (!isWidgetHostAvailable) return;
  try {
    await removeNativeWidget(appWidgetId);
  } catch {
    return;
  }
}

async function releaseNativeWidgets(widgets: readonly HomeWidget[]): Promise<void> {
  for (const widget of widgets) {
    await releaseNativeWidget(widget.appWidgetId);
  }
}

export const useWidgetStore = create<WidgetStore>((set, get) => ({
  pages: [],
  isLoaded: false,

  loadWidgets: async () => {
    if (get().isLoaded) return;
    const saved = await getSavedWidgetPages();
    const ids = saved.flatMap((page) => page.widgets.map((widget) => widget.appWidgetId));

    if (!isWidgetHostAvailable || ids.length === 0) {
      set({ pages: [...saved], isLoaded: true });
      return;
    }

    try {
      const bound = await getWidgetsInfo(ids);
      const boundIds = new Set(bound.map((widget) => widget.appWidgetId));
      const pages = saved.map((page) => ({
        ...page,
        widgets: page.widgets.filter((widget) => boundIds.has(widget.appWidgetId)),
      }));
      const dropped = pages.some(
        (page, index) => page.widgets.length !== saved[index].widgets.length,
      );
      if (dropped) await saveWidgetPages(pages);
      set({ pages, isLoaded: true });
    } catch {
      set({ pages: [...saved], isLoaded: true });
    }
  },

  addWidget: async (pageId, widget) => {
    const current = get().pages;
    if (current.length === 0) return;
    const pages = placeWidget(current, pageId, widget);
    set({ pages });
    await saveWidgetPages(pages);
  },

  moveWidget: async (appWidgetId, direction) => {
    const current = get().pages;
    const pages = current.map((page) => {
      const widgets = relocateWidget(page.widgets, appWidgetId, direction);
      if (widgets === null || widgets === page.widgets) return page;
      return { ...page, widgets: [...widgets] };
    });
    const changed = pages.some((page, index) => page !== current[index]);
    if (!changed) return;
    set({ pages });
    await saveWidgetPages(pages);
  },

  resizeWidget: async (appWidgetId, size) => {
    const pages = get().pages.map((page) => ({
      ...page,
      widgets: page.widgets.map((widget) =>
        widget.appWidgetId === appWidgetId
          ? {
              ...widget,
              ...(size.heightDp !== undefined && {
                heightDp: clampWidgetHeight(size.heightDp),
              }),
              ...(size.span !== undefined && { span: size.span }),
            }
          : widget,
      ),
    }));
    set({ pages });
    await saveWidgetPages(pages);
  },

  removeWidget: async (appWidgetId) => {
    const pages = get().pages.map((page) => ({
      ...page,
      widgets: page.widgets.filter((widget) => widget.appWidgetId !== appWidgetId),
    }));
    set({ pages });
    await saveWidgetPages(pages);
    await releaseNativeWidget(appWidgetId);
  },

  addPage: async () => {
    const pages = [...get().pages, createEmptyWidgetPage()];
    set({ pages });
    await saveWidgetPages(pages);
    return pages.length - 1;
  },

  deletePage: async (pageId) => {
    const current = get().pages;
    if (current.length <= 1) return null;
    const index = current.findIndex((page) => page.id === pageId);
    if (index < 0) return null;
    const removed = current[index];
    const pages = current.filter((page) => page.id !== pageId);
    set({ pages });
    await saveWidgetPages(pages);
    await releaseNativeWidgets(removed.widgets);
    return index > 0 ? index - 1 : 0;
  },
}));
