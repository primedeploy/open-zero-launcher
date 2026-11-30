import * as Location from "expo-location";
import { WeatherCity } from "../types";

/** Id used for a city that came from the device location, not from search. */
export const CURRENT_LOCATION_CITY_ID = -1;

const LAST_KNOWN_MAX_AGE_MS = 30 * 60 * 1000;
const POSITION_TIMEOUT_MS = 15000;

export type CurrentCityResult =
  | { ok: true; city: WeatherCity }
  | { ok: false; reason: "denied" | "blocked" | "disabled" | "error" };

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function getPosition(): Promise<Location.LocationObject> {
  const lastKnown = await Location.getLastKnownPositionAsync({
    maxAge: LAST_KNOWN_MAX_AGE_MS,
  });
  if (lastKnown) {
    return lastKnown;
  }
  return withTimeout(
    Location.getCurrentPositionAsync({
      accuracy: Location.LocationAccuracy.Low,
    }),
    POSITION_TIMEOUT_MS,
  );
}

async function getPlaceName(
  latitude: number,
  longitude: number,
): Promise<Pick<WeatherCity, "name" | "region" | "country">> {
  try {
    const [address] = await Location.reverseGeocodeAsync({
      latitude,
      longitude,
    });
    const name =
      address?.city ?? address?.subregion ?? address?.district ?? null;
    if (address && name) {
      return {
        name,
        region: address.region ?? null,
        country: address.country ?? null,
      };
    }
  } catch {
    // Reverse geocoding needs the system geocoder, which some devices lack.
  }
  return { name: "Current location", region: null, country: null };
}

/**
 * Reads the device location once (approximate accuracy) and turns it into a
 * weather city. The location is only used here, when the user asks for it,
 * and only the coordinates and the place name are kept.
 */
export async function getCurrentCity(): Promise<CurrentCityResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      return {
        ok: false,
        reason: permission.canAskAgain === false ? "blocked" : "denied",
      };
    }

    if (!(await Location.hasServicesEnabledAsync())) {
      return { ok: false, reason: "disabled" };
    }

    const position = await getPosition();
    const latitude = Number(position.coords.latitude.toFixed(4));
    const longitude = Number(position.coords.longitude.toFixed(4));
    const place = await getPlaceName(latitude, longitude);

    return {
      ok: true,
      city: {
        id: CURRENT_LOCATION_CITY_ID,
        ...place,
        latitude,
        longitude,
      },
    };
  } catch (error) {
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      console.warn("[location] Could not get the current city:", error);
    }
    return { ok: false, reason: "error" };
  }
}
