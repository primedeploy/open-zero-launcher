import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useClock, useWeather } from "../controllers";
import { useWeatherStore } from "../stores/weatherStore";
import { formatCityLabel } from "../services/weatherService";
import { CityPickerModal } from "./CityPickerModal";
import { wp, hp, fp } from "../utils";

export const Clock = () => {
  const { formattedTime, formattedPeriod, formattedDate } = useClock();
  const { city, isCityLoaded, temperature } = useWeather();
  const selectCity = useWeatherStore((state) => state.selectCity);
  const removeCity = useWeatherStore((state) => state.removeCity);
  const [showCityPicker, setShowCityPicker] = useState(false);

  return (
    <View style={styles.container}>
      <View style={styles.timeRow}>
        <View style={styles.timeContainer}>
          <Text style={styles.time}>{formattedTime}</Text>
          <Text style={styles.period}>{formattedPeriod}</Text>
        </View>
        {isCityLoaded && (
          <TouchableOpacity
            style={styles.weatherButton}
            onPress={() => setShowCityPicker(true)}
            activeOpacity={0.6}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={
              city
                ? `${temperature ?? "--"} degrees in ${formatCityLabel(city)}. Change weather city`
                : "Choose a city for the weather"
            }
          >
            {city ? (
              <Text style={styles.temperature}>{temperature ?? "--"}°</Text>
            ) : (
              <Ionicons
                name="partly-sunny-outline"
                size={fp(26)}
                color="#666666"
              />
            )}
          </TouchableOpacity>
        )}
      </View>
      <Text style={styles.date}>{formattedDate}</Text>
      <CityPickerModal
        visible={showCityPicker}
        currentCity={city}
        onSelect={selectCity}
        onRemove={removeCity}
        onClose={() => setShowCityPicker(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "flex-start",
    paddingHorizontal: wp(24),
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  timeContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  time: {
    fontSize: fp(64),
    fontWeight: "300",
    color: "#FFFFFF",
    letterSpacing: wp(-2),
  },
  period: {
    fontSize: fp(20),
    fontWeight: "300",
    color: "#FFFFFF",
    marginLeft: wp(8),
    marginBottom: hp(10),
  },
  weatherButton: {
    marginLeft: wp(16),
    marginBottom: hp(6),
  },
  temperature: {
    fontSize: fp(32),
    fontWeight: "300",
    color: "#FFFFFF",
  },
  date: {
    fontSize: fp(18),
    color: "#FFFFFF",
    fontWeight: "400",
    marginTop: hp(4),
  },
});
