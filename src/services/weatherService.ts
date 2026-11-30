import { WeatherCity } from "../types";
import { getJson } from "./httpService";

type WeatherResponse = {
  current: {
    temperature_2m: number;
  };
};

type GeocodingResult = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
};

type GeocodingResponse = {
  results?: GeocodingResult[];
};

const MIN_QUERY_LENGTH = 2;
const MAX_RESULTS = 10;

function getSearchLanguage(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return locale.split("-")[0] || "en";
  } catch {
    return "en";
  }
}

export async function fetchWeather(
  latitude: number,
  longitude: number,
): Promise<number | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m`;
    const data = await getJson<WeatherResponse>(url);
    return Math.round(data.current.temperature_2m);
  } catch {
    return null;
  }
}

/**
 * Searches cities by name using the Open-Meteo geocoding API.
 * Returns null when the request fails, so the UI can tell
 * "no results" apart from "network error".
 */
export async function searchCities(
  query: string,
): Promise<WeatherCity[] | null> {
  const trimmed = query.trim();
  if (trimmed.length < MIN_QUERY_LENGTH) {
    return [];
  }

  try {
    const url =
      "https://geocoding-api.open-meteo.com/v1/search" +
      `?name=${encodeURIComponent(trimmed)}` +
      `&count=${MAX_RESULTS}` +
      `&language=${getSearchLanguage()}` +
      "&format=json";
    const data = await getJson<GeocodingResponse>(url);
    return (data.results ?? []).map((result) => ({
      id: result.id,
      name: result.name,
      region: result.admin1 ?? null,
      country: result.country ?? null,
      latitude: result.latitude,
      longitude: result.longitude,
    }));
  } catch {
    return null;
  }
}

export function formatCityLabel(city: WeatherCity): string {
  return [city.name, city.region, city.country]
    .filter((part, index, parts) => part && parts.indexOf(part) === index)
    .join(", ");
}
