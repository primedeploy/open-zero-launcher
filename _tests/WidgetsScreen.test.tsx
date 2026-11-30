import React from "react";
import { Alert, BackHandler, PanResponder } from "react-native";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import { WidgetsScreen } from "../src/components/WidgetsScreen";
import { useWidgetStore } from "../src/stores/widgetStore";
import { getAvailableWidgets, addWidget, removeWidget } from "../modules/widget-host";

jest.setTimeout(20000);
const FIND_OPTIONS = { timeout: 5000 };

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
  removeItem: jest.fn(() => Promise.resolve()),
}));
jest.mock("../modules/widget-host", () => {
  const { View } = jest.requireActual("react-native");
  return {
    isWidgetHostAvailable: true,
    getAvailableWidgets: jest.fn(),
    getWidgetsInfo: jest.fn(() => Promise.resolve([])),
    addWidget: jest.fn(),
    removeWidget: jest.fn(() => Promise.resolve()),
    isWidgetCancelledError: (error: { code?: string }) =>
      error?.code === "ERR_WIDGET_CANCELLED",
    WidgetView: (props: { appWidgetId: number }) => (
      <View testID={`widget-${props.appWidgetId}`} />
    ),
  };
});

const mockGetAvailableWidgets = getAvailableWidgets as jest.Mock;
const mockAddWidget = addWidget as jest.Mock;
const mockRemoveWidget = removeWidget as jest.Mock;

const clockProvider = {
  provider: "com.clock/.ClockWidget",
  packageName: "com.clock",
  label: "Clock",
  appLabel: "Clock app",
  icon: null,
  minWidthDp: 250,
  minHeightDp: 110,
  targetCellWidth: 0,
  targetCellHeight: 0,
};

describe("WidgetsScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useWidgetStore.setState({ pages: [], isLoaded: false });
  });

  it("shows the empty page and adds a widget from the picker", async () => {
    mockGetAvailableWidgets.mockResolvedValue([clockProvider]);
    mockAddWidget.mockResolvedValue({ ...clockProvider, appWidgetId: 42 });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    expect(await screen.findByText("No widgets yet", {}, FIND_OPTIONS)).toBeTruthy();
    await fireEvent.press(screen.getByText("Add widget"));
    await fireEvent.press(
      await screen.findByLabelText("Add Clock widget from Clock app", {}, FIND_OPTIONS),
    );

    expect(mockAddWidget).toHaveBeenCalledWith("com.clock/.ClockWidget");
    expect(await screen.findByTestId("widget-42", {}, FIND_OPTIONS)).toBeTruthy();
    expect(useWidgetStore.getState().pages[0].widgets).toEqual([
      {
        appWidgetId: 42,
        provider: "com.clock/.ClockWidget",
        label: "Clock",
        heightDp: 192,
        span: 2,
      },
    ]);
  });

  it("stays quiet when the user cancels adding a widget", async () => {
    mockGetAvailableWidgets.mockResolvedValue([clockProvider]);
    mockAddWidget.mockRejectedValue({ code: "ERR_WIDGET_CANCELLED" });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    await fireEvent.press(await screen.findByText("Add widget", {}, FIND_OPTIONS));
    await fireEvent.press(
      await screen.findByLabelText("Add Clock widget from Clock app", {}, FIND_OPTIONS),
    );

    expect(screen.queryByText("Couldn't add this widget. Try again.")).toBeNull();
    expect(useWidgetStore.getState().pages[0].widgets).toEqual([]);
  });

  it("removes a widget in edit mode", async () => {
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [{ appWidgetId: 9, provider: "a/.B", label: "Notes", heightDp: 96 }],
        },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    await fireEvent.press(screen.getByText("Edit"));
    await fireEvent.press(screen.getByLabelText("Remove Notes widget"));

    expect(useWidgetStore.getState().pages[0].widgets).toEqual([]);
    expect(await screen.findByText("No widgets yet", {}, FIND_OPTIONS)).toBeTruthy();
  });

  it("goes back home from the back button", async () => {
    const onBack = jest.fn();
    useWidgetStore.setState({ pages: [{ id: "page-1", widgets: [] }], isLoaded: true });
    await render(<WidgetsScreen onBack={onBack} />);

    await fireEvent.press(screen.getByLabelText("Back to home"));

    expect(onBack).toHaveBeenCalled();
  });

  it("moves and resizes widgets in edit mode", async () => {
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [
            { appWidgetId: 1, provider: "a/.A", label: "Notes", heightDp: 96, span: 1 },
            { appWidgetId: 2, provider: "b/.B", label: "Music", heightDp: 192 },
          ],
        },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    await fireEvent.press(screen.getByText("Edit"));
    await fireEvent.press(screen.getByLabelText("Move Music widget up"));
    expect(useWidgetStore.getState().pages[0].widgets.map((w) => w.appWidgetId)).toEqual([2, 1]);

    await fireEvent.press(screen.getByLabelText("Make Notes widget taller"));
    await fireEvent.press(screen.getByLabelText("Make Notes widget full width"));
    await fireEvent.press(screen.getByLabelText("Make Music widget shorter"));

    const [music, notes] = useWidgetStore.getState().pages[0].widgets;
    expect(notes).toMatchObject({ heightDp: 144, span: 2 });
    expect(music).toMatchObject({ heightDp: 144 });
  });

  it("disables moves past the ends of the list", async () => {
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [{ appWidgetId: 1, provider: "a/.A", label: "Notes", heightDp: 72 }],
        },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    await fireEvent.press(screen.getByText("Edit"));

    expect(screen.getByLabelText("Move Notes widget up")).toBeDisabled();
    expect(screen.getByLabelText("Move Notes widget down")).toBeDisabled();
    expect(screen.getByLabelText("Make Notes widget shorter")).toBeDisabled();
    expect(screen.queryByLabelText("Delete page")).toBeNull();
  });

  it("creates a page and moves back through pages to home", async () => {
    const onBack = jest.fn();
    const backHandlers: Array<() => boolean | null | undefined> = [];
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      backHandlers.push(handler as () => boolean);
      return { remove: jest.fn() };
    });
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [{ appWidgetId: 9, provider: "a/.B", label: "Notes", heightDp: 96 }],
        },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={onBack} />);

    await fireEvent.press(screen.getByLabelText("Add widget page"));

    expect(useWidgetStore.getState().pages).toHaveLength(2);
    expect(useWidgetStore.getState().pages[1].widgets).toEqual([]);
    expect(screen.getByLabelText("Page 2 of 2")).toBeTruthy();
    expect(screen.getByText("No widgets yet")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Back to previous page"));
    expect(onBack).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Page 1 of 2")).toBeTruthy();
    expect(screen.getByTestId("widget-9")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Back to home"));
    expect(onBack).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText("Add widget page"));
    expect(screen.getByLabelText("Page 3 of 3")).toBeTruthy();
    await act(async () => {
      backHandlers[backHandlers.length - 1]();
    });
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Page 2 of 3")).toBeTruthy();
    await act(async () => {
      backHandlers[backHandlers.length - 1]();
    });
    expect(screen.getByLabelText("Page 1 of 3")).toBeTruthy();
    await act(async () => {
      backHandlers[backHandlers.length - 1]();
    });
    expect(onBack).toHaveBeenCalledTimes(2);
  });

  it("deletes an empty page without asking and returns to the previous page", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [{ appWidgetId: 9, provider: "a/.B", label: "Notes", heightDp: 96 }],
        },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText("Add widget page"));
    await fireEvent.press(screen.getByText("Edit"));
    await fireEvent.press(screen.getByLabelText("Delete page"));

    expect(alert).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(useWidgetStore.getState().pages).toHaveLength(1);
    });
    expect(screen.getByTestId("widget-9")).toBeTruthy();
    expect(screen.queryByLabelText("Delete page")).toBeNull();
    expect(screen.queryByLabelText("Page 1 of 1")).toBeNull();
    expect(mockRemoveWidget).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it("asks before deleting a page with widgets and frees their native ids", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [{ appWidgetId: 7, provider: "com.clock/.Widget", label: "Clock", heightDp: 96 }],
        },
        { id: "page-2", widgets: [] },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    await fireEvent.press(screen.getByText("Edit"));
    await fireEvent.press(screen.getByLabelText("Delete page"));

    const buttons = alert.mock.calls[0]?.[2] as { text?: string; onPress?: () => void }[] | undefined;
    expect(buttons?.map((button) => button.text)).toEqual(["Cancel", "Delete"]);
    buttons?.find((button) => button.text === "Cancel")?.onPress?.();
    expect(useWidgetStore.getState().pages).toHaveLength(2);

    await act(async () => {
      await buttons?.find((button) => button.text === "Delete")?.onPress?.();
    });
    await waitFor(() => {
      expect(useWidgetStore.getState().pages.map((page) => page.id)).toEqual(["page-2"]);
    });
    expect(mockRemoveWidget).toHaveBeenCalledWith(7);
    expect(screen.queryByLabelText("Delete page")).toBeNull();
    expect(screen.getByText("No widgets yet")).toBeTruthy();
    alert.mockRestore();
  });

  it("swipes left past the last page to add and delete pages", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const created = jest.spyOn(PanResponder, "create");
    useWidgetStore.setState({
      pages: [
        {
          id: "page-1",
          widgets: [{ appWidgetId: 9, provider: "a/.B", label: "Notes", heightDp: 96 }],
        },
      ],
      isLoaded: true,
    });
    await render(<WidgetsScreen onBack={jest.fn()} />);

    const release = created.mock.calls[created.mock.calls.length - 1][0].onPanResponderRelease;
    const swipe = async (dx: number) => {
      await act(async () => {
        release?.({} as never, { dx, dy: 0 } as never);
      });
    };

    await swipe(-80);
    expect(screen.getByLabelText("Add or delete pages")).toBeTruthy();
    expect(screen.queryByLabelText("Delete page 1")).toBeNull();

    await swipe(80);
    expect(screen.getByTestId("widget-9")).toBeTruthy();

    await swipe(-80);
    await fireEvent.press(screen.getByLabelText("New page"));
    expect(useWidgetStore.getState().pages).toHaveLength(2);
    expect(await screen.findByText("No widgets yet", {}, FIND_OPTIONS)).toBeTruthy();

    await swipe(-80);
    expect(screen.getByText("1 widget")).toBeTruthy();
    expect(screen.getByText("Empty")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Delete page 2"));
    await waitFor(() => {
      expect(useWidgetStore.getState().pages).toHaveLength(1);
    });
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Add or delete pages")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("New page"));
    await swipe(-80);
    await fireEvent.press(screen.getByLabelText("Delete page 1"));
    const buttons = alert.mock.calls[0]?.[2] as { text?: string; onPress?: () => void }[] | undefined;
    expect(buttons?.map((button) => button.text)).toEqual(["Cancel", "Delete"]);
    await act(async () => {
      await buttons?.find((button) => button.text === "Delete")?.onPress?.();
    });
    await waitFor(() => {
      expect(useWidgetStore.getState().pages).toHaveLength(1);
      expect(useWidgetStore.getState().pages[0].widgets).toEqual([]);
    });
    expect(mockRemoveWidget).toHaveBeenCalledWith(9);
    expect(screen.getByLabelText("Add or delete pages")).toBeTruthy();
    alert.mockRestore();
    created.mockRestore();
  });
});
