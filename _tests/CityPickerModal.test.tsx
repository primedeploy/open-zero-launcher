import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { searchCities } from "../src/services/weatherService";
import { getCurrentCity } from "../src/services/locationService";
import { WeatherCity } from "../src/types";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/services/weatherService", () => ({
  ...jest.requireActual("../src/services/weatherService"),
  searchCities: jest.fn(),
}));

jest.mock("../src/services/locationService", () => ({
  getCurrentCity: jest.fn(),
}));

const mockGetCurrentCity = getCurrentCity as jest.MockedFunction<
  typeof getCurrentCity
>;
const mockSearchCities = searchCities as jest.MockedFunction<
  typeof searchCities
>;

const recife: WeatherCity = {
  id: 3390760,
  name: "Recife",
  region: "Pernambuco",
  country: "Brasil",
  latitude: -8.05389,
  longitude: -34.88111,
};

// Rendering a Modal + FlatList is slow on a cold or busy machine.
jest.setTimeout(20000);
const FIND_OPTIONS = { timeout: 5000 };

async function type(text: string) {
  await fireEvent.changeText(screen.getByLabelText("Search city"), text);
}

describe("CityPickerModal", () => {
  beforeEach(() => {
    mockSearchCities.mockReset();
    mockGetCurrentCity.mockReset();
  });

  function renderModal(currentCity: WeatherCity | null = null) {
    const props = {
      visible: true,
      currentCity,
      onSelect: jest.fn(),
      onRemove: jest.fn(),
      onClose: jest.fn(),
    };
    return { props, result: render(<CityPickerModal {...props} />) };
  }

  it("searches and selects a city", async () => {
    mockSearchCities.mockResolvedValue([recife]);
    const { props, result } = renderModal();
    await result;

    await type("Reci");

    const item = await screen.findByText("Recife", {}, FIND_OPTIONS);
    expect(mockSearchCities).toHaveBeenCalledTimes(1);
    expect(mockSearchCities.mock.calls[0][0]).toBe("Reci");
    await fireEvent.press(item);
    expect(props.onSelect).toHaveBeenCalledWith(recife);
    expect(props.onClose).toHaveBeenCalled();
  });

  it("does not search with fewer than 2 letters", async () => {
    const { result } = renderModal();
    await result;

    await type("R");
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(mockSearchCities).not.toHaveBeenCalled();
    expect(screen.getByText("Type at least 2 letters to search")).toBeTruthy();
  });

  it("shows an empty state and an error state", async () => {
    const { result } = renderModal();
    await result;

    mockSearchCities.mockResolvedValueOnce([]);
    await type("xqzv");
    expect(
      await screen.findByText("No cities found", {}, FIND_OPTIONS),
    ).toBeTruthy();

    mockSearchCities.mockResolvedValueOnce(null);
    await type("Recife");
    expect(
      await screen.findByText(
        "Couldn't search. Check your connection and try again.",
        {},
        FIND_OPTIONS,
      ),
    ).toBeTruthy();
  });

  it("removes the current city", async () => {
    const { props, result } = renderModal(recife);
    await result;

    expect(screen.getByText("Recife, Pernambuco, Brasil")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Remove weather city"));
    expect(props.onRemove).toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalled();
  });

  it("selects the city from the current location", async () => {
    const here = { ...recife, id: -1 };
    mockGetCurrentCity.mockResolvedValue({ ok: true, city: here });
    const { props, result } = renderModal();
    await result;

    await fireEvent.press(screen.getByLabelText("Use my current location"));

    expect(mockGetCurrentCity).toHaveBeenCalledTimes(1);
    expect(props.onSelect).toHaveBeenCalledWith(here);
    expect(props.onClose).toHaveBeenCalled();
  });

  it("explains a denied location permission and keeps the modal open", async () => {
    mockGetCurrentCity.mockResolvedValue({ ok: false, reason: "denied" });
    const { props, result } = renderModal();
    await result;

    await fireEvent.press(screen.getByLabelText("Use my current location"));

    expect(
      await screen.findByText(
        "Location permission denied. You can search for your city instead.",
        {},
        FIND_OPTIONS,
      ),
    ).toBeTruthy();
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("offers Android settings when location access is blocked", async () => {
    mockGetCurrentCity.mockResolvedValue({ ok: false, reason: "blocked" });
    const { result } = renderModal();
    await result;

    await fireEvent.press(screen.getByLabelText("Use my current location"));

    expect(
      await screen.findByText("Open settings", {}, FIND_OPTIONS),
    ).toBeTruthy();
  });
});
