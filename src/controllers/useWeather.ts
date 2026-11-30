import { useState, useEffect } from "react";
import { fetchWeather } from "../services/weatherService";
import { useWeatherStore } from "../stores/weatherStore";
import { WeatherCity } from "../types";

const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

type WeatherState = {
  city: WeatherCity | null;
  isCityLoaded: boolean;
  temperature: number | null;
  isLoading: boolean;
};

export function useWeather(): WeatherState {
  const city = useWeatherStore((state) => state.city);
  const isCityLoaded = useWeatherStore((state) => state.isCityLoaded);
  const loadCity = useWeatherStore((state) => state.loadCity);
  const [temperature, setTemperature] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadCity();
  }, [loadCity]);

  const latitude = city?.latitude;
  const longitude = city?.longitude;

  useEffect(() => {
    setTemperature(null);

    if (latitude === undefined || longitude === undefined) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    async function getWeather(lat: number, lon: number) {
      setIsLoading(true);
      const temp = await fetchWeather(lat, lon);
      if (isMounted) {
        setTemperature(temp);
        setIsLoading(false);
      }
    }

    getWeather(latitude, longitude);
    const interval = setInterval(
      () => getWeather(latitude, longitude),
      REFRESH_INTERVAL_MS,
    );

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [latitude, longitude]);

  return { city, isCityLoaded, temperature, isLoading };
}
