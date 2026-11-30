import {
  searchCities,
  fetchWeather,
  formatCityLabel,
} from "../src/services/weatherService";
import { getJson, HttpStatusError } from "../src/services/httpService";

jest.mock("../src/services/httpService", () => ({
  ...jest.requireActual("../src/services/httpService"),
  getJson: jest.fn(),
}));

const mockFetch = getJson as jest.MockedFunction<typeof getJson>;

function jsonResponse(body: unknown) {
  return Promise.resolve(body);
}

describe("weatherService", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe("searchCities", () => {
    it("returns an empty list without calling the API for short queries", async () => {
      expect(await searchCities(" a ")).toEqual([]);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("maps geocoding results to cities", async () => {
      mockFetch.mockImplementation(() =>
        jsonResponse({
          results: [
            {
              id: 3448439,
              name: "São Paulo",
              latitude: -23.5475,
              longitude: -46.63611,
              admin1: "São Paulo",
              country: "Brasil",
            },
            { id: 1, name: "Nowhere", latitude: 1, longitude: 2 },
          ],
        }),
      );

      const result = await searchCities("São Paulo");

      expect(result).toEqual([
        {
          id: 3448439,
          name: "São Paulo",
          region: "São Paulo",
          country: "Brasil",
          latitude: -23.5475,
          longitude: -46.63611,
        },
        {
          id: 1,
          name: "Nowhere",
          region: null,
          country: null,
          latitude: 1,
          longitude: 2,
        },
      ]);
      const url = mockFetch.mock.calls[0][0];
      expect(url).toContain("geocoding-api.open-meteo.com");
      expect(url).toContain(`name=${encodeURIComponent("São Paulo")}`);
    });

    it("returns an empty list when the API has no results", async () => {
      mockFetch.mockImplementation(() => jsonResponse({ generationtime_ms: 0.1 }));
      expect(await searchCities("xqzv")).toEqual([]);
    });

    it("returns null when the request fails", async () => {
      mockFetch.mockRejectedValue(new HttpStatusError(400));
      expect(await searchCities("Recife")).toBeNull();

      mockFetch.mockRejectedValue(new Error("offline"));
      expect(await searchCities("Recife")).toBeNull();
    });
  });

  describe("fetchWeather", () => {
    it("returns the rounded temperature", async () => {
      mockFetch.mockImplementation(() =>
        jsonResponse({ current: { temperature_2m: 23.6 } }),
      );
      expect(await fetchWeather(-23.5, -46.6)).toBe(24);
    });

    it("returns null on error", async () => {
      mockFetch.mockRejectedValue(new Error("offline"));
      expect(await fetchWeather(0, 0)).toBeNull();
    });
  });

  describe("formatCityLabel", () => {
    it("joins name, region and country without repeating parts", () => {
      expect(
        formatCityLabel({
          id: 1,
          name: "São Paulo",
          region: "São Paulo",
          country: "Brasil",
          latitude: 0,
          longitude: 0,
        }),
      ).toBe("São Paulo, Brasil");
      expect(
        formatCityLabel({
          id: 2,
          name: "Lisboa",
          region: null,
          country: "Portugal",
          latitude: 0,
          longitude: 0,
        }),
      ).toBe("Lisboa, Portugal");
    });
  });
});
