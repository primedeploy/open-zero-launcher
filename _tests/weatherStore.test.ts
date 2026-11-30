import AsyncStorage from "@react-native-async-storage/async-storage";
import { useWeatherStore } from "../src/stores/weatherStore";
import { WeatherCity } from "../src/types";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const mockAsyncStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const KEY = "@open_fast_launcher:weather_city";

const recife: WeatherCity = {
  id: 3390760,
  name: "Recife",
  region: "Pernambuco",
  country: "Brasil",
  latitude: -8.05389,
  longitude: -34.88111,
};

describe("weatherStore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useWeatherStore.setState({ city: null, isCityLoaded: false });
  });

  it("loads the saved city", async () => {
    mockAsyncStorage.getItem.mockResolvedValue(JSON.stringify(recife));

    await useWeatherStore.getState().loadCity();

    expect(mockAsyncStorage.getItem).toHaveBeenCalledWith(KEY);
    expect(useWeatherStore.getState().city).toEqual(recife);
    expect(useWeatherStore.getState().isCityLoaded).toBe(true);
  });

  it("ignores invalid saved data", async () => {
    mockAsyncStorage.getItem.mockResolvedValue('{"name":"broken"}');

    await useWeatherStore.getState().loadCity();

    expect(useWeatherStore.getState().city).toBeNull();
    expect(useWeatherStore.getState().isCityLoaded).toBe(true);
  });

  it("treats a storage error as no city", async () => {
    mockAsyncStorage.getItem.mockRejectedValue(new Error("Storage error"));

    await useWeatherStore.getState().loadCity();

    expect(useWeatherStore.getState().city).toBeNull();
    expect(useWeatherStore.getState().isCityLoaded).toBe(true);
  });

  it("saves the selected city", async () => {
    await useWeatherStore.getState().selectCity(recife);

    expect(useWeatherStore.getState().city).toEqual(recife);
    expect(mockAsyncStorage.setItem).toHaveBeenCalledWith(
      KEY,
      JSON.stringify(recife),
    );
  });

  it("removes the city", async () => {
    useWeatherStore.setState({ city: recife, isCityLoaded: true });

    await useWeatherStore.getState().removeCity();

    expect(useWeatherStore.getState().city).toBeNull();
    expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith(KEY);
  });
});
