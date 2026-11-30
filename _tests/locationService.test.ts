import * as Location from "expo-location";
import {
  getCurrentCity,
  CURRENT_LOCATION_CITY_ID,
} from "../src/services/locationService";

jest.mock("expo-location", () => ({
  LocationAccuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

const mocked = Location as jest.Mocked<typeof Location>;

function position(latitude: number, longitude: number) {
  return { coords: { latitude, longitude } } as Location.LocationObject;
}

describe("getCurrentCity", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mocked.requestForegroundPermissionsAsync.mockResolvedValue({
      status: "granted",
      canAskAgain: true,
    } as Location.LocationPermissionResponse);
    mocked.hasServicesEnabledAsync.mockResolvedValue(true);
    mocked.getLastKnownPositionAsync.mockResolvedValue(null);
    mocked.getCurrentPositionAsync.mockResolvedValue(
      position(-8.0538912, -34.8811134),
    );
    mocked.reverseGeocodeAsync.mockResolvedValue([
      {
        city: "Recife",
        subregion: null,
        district: "Boa Vista",
        region: "Pernambuco",
        country: "Brasil",
      } as Location.LocationGeocodedAddress,
    ]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns the city for the current position with rounded coordinates", async () => {
    const result = await getCurrentCity();

    expect(result).toEqual({
      ok: true,
      city: {
        id: CURRENT_LOCATION_CITY_ID,
        name: "Recife",
        region: "Pernambuco",
        country: "Brasil",
        latitude: -8.0539,
        longitude: -34.8811,
      },
    });
    expect(mocked.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.LocationAccuracy.Low,
    });
  });

  it("uses a recent last known position when available", async () => {
    mocked.getLastKnownPositionAsync.mockResolvedValue(position(1, 2));

    const result = await getCurrentCity();

    expect(result.ok && result.city.latitude).toBe(1);
    expect(mocked.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it("reports a denied permission", async () => {
    mocked.requestForegroundPermissionsAsync.mockResolvedValue({
      status: "denied",
      canAskAgain: true,
    } as Location.LocationPermissionResponse);

    expect(await getCurrentCity()).toEqual({ ok: false, reason: "denied" });
    expect(mocked.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it("reports a permanently blocked permission", async () => {
    mocked.requestForegroundPermissionsAsync.mockResolvedValue({
      status: "denied",
      canAskAgain: false,
    } as Location.LocationPermissionResponse);

    expect(await getCurrentCity()).toEqual({ ok: false, reason: "blocked" });
  });

  it("reports location services turned off", async () => {
    mocked.hasServicesEnabledAsync.mockResolvedValue(false);

    expect(await getCurrentCity()).toEqual({ ok: false, reason: "disabled" });
  });

  it("reports an error when the position cannot be read", async () => {
    mocked.getCurrentPositionAsync.mockRejectedValue(new Error("no fix"));

    expect(await getCurrentCity()).toEqual({ ok: false, reason: "error" });
  });

  it("falls back to a generic name when reverse geocoding fails", async () => {
    mocked.reverseGeocodeAsync.mockRejectedValue(new Error("no geocoder"));

    const result = await getCurrentCity();

    expect(result.ok && result.city.name).toBe("Current location");
  });

  it("uses the subregion when the address has no city", async () => {
    mocked.reverseGeocodeAsync.mockResolvedValue([
      {
        city: null,
        subregion: "Jaboatão",
        region: "Pernambuco",
        country: "Brasil",
      } as Location.LocationGeocodedAddress,
    ]);

    const result = await getCurrentCity();

    expect(result.ok && result.city.name).toBe("Jaboatão");
  });
});
