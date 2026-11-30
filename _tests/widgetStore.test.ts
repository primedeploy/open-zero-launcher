import AsyncStorage from "@react-native-async-storage/async-storage";
import { useWidgetStore } from "../src/stores/widgetStore";
import { getWidgetsInfo, removeWidget } from "../modules/widget-host";
import { HomeWidget } from "../src/types";
import {
  LEGACY_WIDGETS_STORAGE_KEY,
  WIDGET_PAGES_STORAGE_KEY,
} from "../src/services/storageService";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock("../modules/widget-host", () => ({
  isWidgetHostAvailable: true,
  getWidgetsInfo: jest.fn(),
  removeWidget: jest.fn(),
}));

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockGetWidgetsInfo = getWidgetsInfo as jest.Mock;
const mockRemoveWidget = removeWidget as jest.Mock;

const clock: HomeWidget = {
  appWidgetId: 7,
  provider: "com.clock/.Widget",
  label: "Clock",
  heightDp: 96,
};
const calendar: HomeWidget = {
  appWidgetId: 8,
  provider: "com.calendar/.Widget",
  label: "Calendar",
  heightDp: 192,
};

describe("widgetStore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useWidgetStore.setState({ pages: [], isLoaded: false });
  });

  it("migrates the legacy list into page 1 and drops unbound widgets", async () => {
    mockStorage.getItem.mockResolvedValue(JSON.stringify([clock, calendar]));
    mockGetWidgetsInfo.mockResolvedValue([{ appWidgetId: 7 }]);

    await useWidgetStore.getState().loadWidgets();

    const pages = useWidgetStore.getState().pages;
    expect(mockGetWidgetsInfo).toHaveBeenCalledWith([7, 8]);
    expect(pages).toHaveLength(1);
    expect(pages[0].widgets).toEqual([clock]);
    expect(mockStorage.setItem).toHaveBeenLastCalledWith(
      WIDGET_PAGES_STORAGE_KEY,
      JSON.stringify(pages),
    );
    expect(mockStorage.removeItem).toHaveBeenCalledWith(LEGACY_WIDGETS_STORAGE_KEY);
  });

  it("drops unbound widgets on every saved page", async () => {
    const saved = [
      { id: "page-1", widgets: [clock] },
      { id: "page-2", widgets: [calendar] },
    ];
    mockStorage.getItem.mockImplementation(async (key: string) =>
      key === WIDGET_PAGES_STORAGE_KEY ? JSON.stringify(saved) : null,
    );
    mockGetWidgetsInfo.mockResolvedValue([{ appWidgetId: 8 }]);

    await useWidgetStore.getState().loadWidgets();

    const pages = useWidgetStore.getState().pages;
    expect(mockGetWidgetsInfo).toHaveBeenCalledWith([7, 8]);
    expect(pages[0].widgets).toEqual([]);
    expect(pages[1].widgets).toEqual([calendar]);
    expect(mockStorage.setItem).toHaveBeenCalledWith(
      WIDGET_PAGES_STORAGE_KEY,
      JSON.stringify(pages),
    );
  });

  it("keeps the saved pages when the native check fails", async () => {
    mockStorage.getItem.mockResolvedValue(JSON.stringify([clock]));
    mockGetWidgetsInfo.mockRejectedValue(new Error("boom"));

    await useWidgetStore.getState().loadWidgets();

    expect(useWidgetStore.getState().pages[0].widgets).toEqual([clock]);
  });

  it("ignores invalid saved data and still opens one page", async () => {
    mockStorage.getItem.mockResolvedValue('[{"label":"broken"}]');

    await useWidgetStore.getState().loadWidgets();

    expect(useWidgetStore.getState().pages).toHaveLength(1);
    expect(useWidgetStore.getState().pages[0].widgets).toEqual([]);
    expect(useWidgetStore.getState().isLoaded).toBe(true);
  });

  it("adds and saves a widget on the chosen page", async () => {
    useWidgetStore.setState({
      pages: [{ id: "page-1", widgets: [] }],
      isLoaded: true,
    });

    await useWidgetStore.getState().addWidget("page-1", clock);
    await useWidgetStore.getState().addWidget("page-1", calendar);

    expect(useWidgetStore.getState().pages[0].widgets).toEqual([clock, calendar]);
    expect(mockStorage.setItem).toHaveBeenLastCalledWith(
      WIDGET_PAGES_STORAGE_KEY,
      JSON.stringify(useWidgetStore.getState().pages),
    );
  });

  it("removes a widget and frees its native id", async () => {
    useWidgetStore.setState({
      pages: [{ id: "page-1", widgets: [clock, calendar] }],
      isLoaded: true,
    });

    await useWidgetStore.getState().removeWidget(7);

    expect(useWidgetStore.getState().pages[0].widgets).toEqual([calendar]);
    expect(mockRemoveWidget).toHaveBeenCalledWith(7);
  });

  it("moves a widget and ignores moves past the ends", async () => {
    useWidgetStore.setState({
      pages: [{ id: "page-1", widgets: [clock, calendar] }],
      isLoaded: true,
    });

    await useWidgetStore.getState().moveWidget(8, -1);
    expect(useWidgetStore.getState().pages[0].widgets).toEqual([calendar, clock]);

    await useWidgetStore.getState().moveWidget(8, -1);
    expect(useWidgetStore.getState().pages[0].widgets).toEqual([calendar, clock]);
  });

  it("resizes a widget within the height limits", async () => {
    useWidgetStore.setState({
      pages: [{ id: "page-1", widgets: [clock] }],
      isLoaded: true,
    });

    await useWidgetStore.getState().resizeWidget(7, { heightDp: 10, span: 1 });
    expect(useWidgetStore.getState().pages[0].widgets[0]).toMatchObject({
      heightDp: 72,
      span: 1,
    });

    await useWidgetStore.getState().resizeWidget(7, { heightDp: 9999 });
    expect(useWidgetStore.getState().pages[0].widgets[0]).toMatchObject({
      heightDp: 480,
      span: 1,
    });
    expect(mockStorage.setItem).toHaveBeenLastCalledWith(
      WIDGET_PAGES_STORAGE_KEY,
      JSON.stringify(useWidgetStore.getState().pages),
    );
  });

  it("loads widgets saved before resizing existed", async () => {
    mockStorage.getItem.mockResolvedValue(
      JSON.stringify([{ appWidgetId: 7, provider: "x/.Y", label: "Old", heightDp: 96 }]),
    );
    mockGetWidgetsInfo.mockResolvedValue([{ appWidgetId: 7 }]);

    await useWidgetStore.getState().loadWidgets();

    expect(useWidgetStore.getState().pages[0].widgets).toHaveLength(1);
  });

  it("creates an empty page at the end", async () => {
    useWidgetStore.setState({
      pages: [{ id: "page-1", widgets: [clock] }],
      isLoaded: true,
    });

    const index = await useWidgetStore.getState().addPage();

    const pages = useWidgetStore.getState().pages;
    expect(index).toBe(1);
    expect(pages).toHaveLength(2);
    expect(pages[0].widgets).toEqual([clock]);
    expect(pages[1].widgets).toEqual([]);
    expect(mockStorage.setItem).toHaveBeenCalledWith(
      WIDGET_PAGES_STORAGE_KEY,
      JSON.stringify(pages),
    );
  });

  it("deletes a page, frees every native id, and points at the previous page", async () => {
    useWidgetStore.setState({
      pages: [
        { id: "page-1", widgets: [] },
        { id: "page-2", widgets: [clock, calendar] },
        { id: "page-3", widgets: [] },
      ],
      isLoaded: true,
    });

    const index = await useWidgetStore.getState().deletePage("page-2");

    expect(index).toBe(0);
    expect(useWidgetStore.getState().pages.map((page) => page.id)).toEqual([
      "page-1",
      "page-3",
    ]);
    expect(mockRemoveWidget).toHaveBeenCalledWith(7);
    expect(mockRemoveWidget).toHaveBeenCalledWith(8);
  });

  it("opens the following page when the first page is deleted", async () => {
    useWidgetStore.setState({
      pages: [
        { id: "page-1", widgets: [clock] },
        { id: "page-2", widgets: [calendar] },
      ],
      isLoaded: true,
    });

    const index = await useWidgetStore.getState().deletePage("page-1");

    expect(index).toBe(0);
    expect(useWidgetStore.getState().pages.map((page) => page.id)).toEqual(["page-2"]);
    expect(mockRemoveWidget).toHaveBeenCalledWith(7);
  });

  it("keeps freeing the other widgets when one native remove fails", async () => {
    mockRemoveWidget.mockImplementation(async (id: number) => {
      if (id === 7) throw new Error("busy");
    });
    useWidgetStore.setState({
      pages: [
        { id: "page-1", widgets: [clock, calendar] },
        { id: "page-2", widgets: [] },
      ],
      isLoaded: true,
    });

    await useWidgetStore.getState().deletePage("page-1");

    expect(mockRemoveWidget).toHaveBeenCalledWith(7);
    expect(mockRemoveWidget).toHaveBeenCalledWith(8);
    expect(useWidgetStore.getState().pages.map((page) => page.id)).toEqual(["page-2"]);
  });

  it("refuses to delete the last page and does not free its widgets", async () => {
    useWidgetStore.setState({
      pages: [{ id: "page-1", widgets: [clock] }],
      isLoaded: true,
    });

    const index = await useWidgetStore.getState().deletePage("page-1");

    expect(index).toBeNull();
    expect(useWidgetStore.getState().pages).toEqual([{ id: "page-1", widgets: [clock] }]);
    expect(mockRemoveWidget).not.toHaveBeenCalled();
  });
});
