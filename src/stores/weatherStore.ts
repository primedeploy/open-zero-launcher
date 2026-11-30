import { create } from "zustand";
import { WeatherCity } from "../types";
import {
  getWeatherCity,
  setWeatherCity,
  clearWeatherCity,
} from "../services/storageService";

type WeatherStore = {
  city: WeatherCity | null;
  isCityLoaded: boolean;
  loadCity: () => Promise<void>;
  selectCity: (city: WeatherCity) => Promise<void>;
  removeCity: () => Promise<void>;
};

export const useWeatherStore = create<WeatherStore>((set, get) => ({
  city: null,
  isCityLoaded: false,

  loadCity: async () => {
    if (get().isCityLoaded) return;
    const city = await getWeatherCity();
    set({ city, isCityLoaded: true });
  },

  selectCity: async (city) => {
    set({ city, isCityLoaded: true });
    await setWeatherCity(city);
  },

  removeCity: async () => {
    set({ city: null, isCityLoaded: true });
    await clearWeatherCity();
  },
}));
