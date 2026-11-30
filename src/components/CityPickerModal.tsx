import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { searchCities, formatCityLabel } from "../services/weatherService";
import {
  getCurrentCity,
  CurrentCityResult,
} from "../services/locationService";
import { WeatherCity } from "../types";
import { wp, hp, fp } from "../utils";

const SEARCH_DEBOUNCE_MS = 400;
const MIN_QUERY_LENGTH = 2;

type SearchStatus = "idle" | "loading" | "done" | "error";
type LocationError = Extract<CurrentCityResult, { ok: false }>["reason"];

const LOCATION_ERROR_MESSAGES: Record<LocationError, string> = {
  denied: "Location permission denied. You can search for your city instead.",
  blocked:
    "Location access is blocked for this app. Allow it in Android settings or search for your city.",
  disabled: "Location is turned off. Turn it on or search for your city.",
  error: "Couldn't get your location. Try again or search for your city.",
};

type CityPickerModalProps = {
  visible: boolean;
  currentCity: WeatherCity | null;
  onSelect: (city: WeatherCity) => void;
  onRemove: () => void;
  onClose: () => void;
};

export const CityPickerModal = ({
  visible,
  currentCity,
  onSelect,
  onRemove,
  onClose,
}: CityPickerModalProps) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WeatherCity[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [inputFocused, setInputFocused] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<LocationError | null>(
    null,
  );
  const isVisibleRef = useRef(visible);

  useEffect(() => {
    isVisibleRef.current = visible;
    if (!visible) {
      setQuery("");
      setResults([]);
      setStatus("idle");
      setIsLocating(false);
      setLocationError(null);
    }
  }, [visible]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setStatus("idle");
      return;
    }

    setStatus("loading");
    let isStale = false;
    const timeout = setTimeout(async () => {
      const found = await searchCities(trimmed);
      if (isStale) return;
      if (found === null) {
        setResults([]);
        setStatus("error");
      } else {
        setResults(found);
        setStatus("done");
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      isStale = true;
      clearTimeout(timeout);
    };
  }, [query]);

  function handleSelect(city: WeatherCity) {
    onSelect(city);
    onClose();
  }

  async function handleUseLocation() {
    setIsLocating(true);
    setLocationError(null);
    const result = await getCurrentCity();
    if (!isVisibleRef.current) return;
    setIsLocating(false);
    if (result.ok) {
      handleSelect(result.city);
    } else {
      setLocationError(result.reason);
    }
  }

  function handleRemove() {
    onRemove();
    onClose();
  }

  function renderStatus() {
    if (status === "loading") {
      return <ActivityIndicator color="#FFFFFF" style={styles.statusArea} />;
    }
    if (status === "error") {
      return (
        <Text style={[styles.statusText, styles.errorText]}>
          {"Couldn't search. Check your connection and try again."}
        </Text>
      );
    }
    if (status === "done" && results.length === 0) {
      return <Text style={styles.statusText}>No cities found</Text>;
    }
    if (status === "idle") {
      return (
        <Text style={styles.statusText}>
          Type at least {MIN_QUERY_LENGTH} letters to search
        </Text>
      );
    }
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Ionicons name="partly-sunny-outline" size={fp(28)} color="#FFFFFF" />
            <Text style={styles.title}>Weather city</Text>
          </View>

          {currentCity && (
            <View style={styles.currentCity}>
              <Ionicons name="location-outline" size={fp(18)} color="#888888" />
              <Text style={styles.currentCityText} numberOfLines={1}>
                {formatCityLabel(currentCity)}
              </Text>
              <TouchableOpacity
                onPress={handleRemove}
                accessibilityRole="button"
                accessibilityLabel="Remove weather city"
                hitSlop={8}
              >
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            style={[styles.locationButton, isLocating && styles.buttonDisabled]}
            onPress={handleUseLocation}
            disabled={isLocating}
            accessibilityRole="button"
            accessibilityLabel="Use my current location"
            accessibilityState={{ busy: isLocating, disabled: isLocating }}
          >
            {isLocating ? (
              <ActivityIndicator color="#000000" size="small" />
            ) : (
              <Ionicons name="locate-outline" size={fp(18)} color="#000000" />
            )}
            <Text style={styles.locationButtonText}>
              {isLocating ? "Getting location..." : "Use my current location"}
            </Text>
          </TouchableOpacity>

          {locationError && (
            <View style={styles.locationErrorContainer}>
              <Text style={[styles.statusText, styles.errorText]}>
                {LOCATION_ERROR_MESSAGES[locationError]}
              </Text>
              {locationError === "blocked" && (
                <TouchableOpacity
                  onPress={() => Linking.openSettings()}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text style={styles.settingsLink}>Open settings</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          <Text style={styles.dividerText}>or search</Text>

          <TextInput
            style={[styles.input, inputFocused && styles.inputFocused]}
            placeholder="Search city"
            placeholderTextColor="#666666"
            value={query}
            onChangeText={setQuery}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search city"
          />

          {renderStatus()}

          <FlatList
            data={results}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            renderItem={({ item }) => {
              const isCurrent = currentCity?.id === item.id;
              return (
                <TouchableOpacity
                  style={styles.resultItem}
                  onPress={() => handleSelect(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCurrent }}
                >
                  <View style={styles.resultTextContainer}>
                    <Text style={styles.resultName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.resultDetail} numberOfLines={1}>
                      {[item.region, item.country].filter(Boolean).join(", ")}
                    </Text>
                  </View>
                  {isCurrent && (
                    <Ionicons name="checkmark" size={fp(20)} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              );
            }}
          />

          <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    justifyContent: "flex-start",
    alignItems: "center",
    paddingHorizontal: wp(24),
    paddingTop: hp(80),
  },
  container: {
    backgroundColor: "#1A1A1A",
    borderRadius: wp(16),
    padding: wp(24),
    width: "100%",
    maxWidth: wp(360),
    maxHeight: hp(560),
  },
  header: {
    alignItems: "center",
    marginBottom: hp(16),
  },
  title: {
    fontSize: fp(20),
    fontWeight: "600",
    color: "#FFFFFF",
    marginTop: hp(8),
  },
  currentCity: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#000000",
    borderRadius: wp(8),
    paddingHorizontal: wp(12),
    paddingVertical: hp(10),
    marginBottom: hp(12),
    gap: wp(8),
  },
  currentCityText: {
    flex: 1,
    fontSize: fp(14),
    color: "#FFFFFF",
  },
  removeText: {
    fontSize: fp(14),
    fontWeight: "600",
    color: "#FF4444",
  },
  locationButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: wp(8),
    backgroundColor: "#FFFFFF",
    borderRadius: wp(8),
    paddingVertical: hp(14),
  },
  locationButtonText: {
    fontSize: fp(16),
    fontWeight: "600",
    color: "#000000",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  locationErrorContainer: {
    alignItems: "center",
  },
  settingsLink: {
    fontSize: fp(14),
    fontWeight: "600",
    color: "#FFFFFF",
    textDecorationLine: "underline",
    marginBottom: hp(8),
  },
  dividerText: {
    fontSize: fp(13),
    color: "#666666",
    textAlign: "center",
    marginVertical: hp(12),
  },
  input: {
    backgroundColor: "#000000",
    borderRadius: wp(8),
    paddingHorizontal: wp(16),
    paddingVertical: hp(14),
    fontSize: fp(16),
    color: "#FFFFFF",
    marginBottom: hp(8),
  },
  inputFocused: {
    borderColor: "#ccc",
    borderWidth: wp(1),
  },
  statusArea: {
    marginVertical: hp(12),
  },
  statusText: {
    fontSize: fp(14),
    color: "#888888",
    textAlign: "center",
    marginVertical: hp(12),
  },
  errorText: {
    color: "#FF4444",
  },
  list: {
    flexGrow: 0,
  },
  resultItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: hp(12),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#333333",
  },
  resultTextContainer: {
    flex: 1,
    marginRight: wp(8),
  },
  resultName: {
    fontSize: fp(16),
    color: "#FFFFFF",
  },
  resultDetail: {
    fontSize: fp(13),
    color: "#888888",
    marginTop: hp(2),
  },
  cancelButton: {
    backgroundColor: "#333333",
    borderRadius: wp(8),
    paddingVertical: hp(14),
    alignItems: "center",
    marginTop: hp(16),
  },
  cancelButtonText: {
    fontSize: fp(16),
    fontWeight: "600",
    color: "#FFFFFF",
  },
});
