import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  getAvailableWidgets,
  addWidget,
  isWidgetCancelledError,
  AvailableWidget,
  BoundWidget,
} from "../../modules/widget-host";
import { wp, hp, fp, widgetRows, widgetColumns } from "../utils";

type LoadStatus = "loading" | "done" | "error";

type WidgetPickerModalProps = {
  visible: boolean;
  onAdded: (widget: BoundWidget) => void;
  onClose: () => void;
};

export const WidgetPickerModal = ({
  visible,
  onAdded,
  onClose,
}: WidgetPickerModalProps) => {
  const [widgets, setWidgets] = useState<AvailableWidget[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [query, setQuery] = useState("");
  const [addingProvider, setAddingProvider] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery("");
      setAddingProvider(null);
      setAddError(null);
      return;
    }

    let isActive = true;
    setStatus("loading");
    getAvailableWidgets()
      .then((found) => {
        if (!isActive) return;
        const sorted = [...found].sort(
          (a, b) =>
            a.appLabel.localeCompare(b.appLabel) ||
            a.label.localeCompare(b.label),
        );
        setWidgets(sorted);
        setStatus("done");
      })
      .catch(() => {
        if (isActive) setStatus("error");
      });

    return () => {
      isActive = false;
    };
  }, [visible]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return widgets;
    return widgets.filter(
      (widget) =>
        widget.label.toLowerCase().includes(term) ||
        widget.appLabel.toLowerCase().includes(term),
    );
  }, [widgets, query]);

  async function handleSelect(widget: AvailableWidget) {
    if (addingProvider) return;
    setAddingProvider(widget.provider);
    setAddError(null);
    try {
      const bound = await addWidget(widget.provider);
      onAdded(bound);
      onClose();
    } catch (error) {
      if (!isWidgetCancelledError(error)) {
        setAddError("Couldn't add this widget. Try again.");
      }
    } finally {
      setAddingProvider(null);
    }
  }

  function renderStatus() {
    if (status === "loading") {
      return <ActivityIndicator color="#FFFFFF" style={styles.statusArea} />;
    }
    if (status === "error") {
      return (
        <Text style={[styles.statusText, styles.errorText]}>
          {"Couldn't load the widgets installed on this phone."}
        </Text>
      );
    }
    if (filtered.length === 0) {
      return (
        <Text style={styles.statusText}>
          {widgets.length === 0
            ? "No apps on this phone offer widgets"
            : "No widgets found"}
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
            <Ionicons name="grid-outline" size={fp(28)} color="#FFFFFF" />
            <Text style={styles.title}>Add widget</Text>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Search widgets"
            placeholderTextColor="#666666"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            accessibilityLabel="Search widgets"
          />

          {addError && (
            <Text style={[styles.statusText, styles.errorText]}>{addError}</Text>
          )}
          {renderStatus()}

          <FlatList
            data={status === "done" ? filtered : []}
            keyExtractor={(item) => item.provider}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            renderItem={({ item }) => {
              const isAdding = addingProvider === item.provider;
              return (
                <TouchableOpacity
                  style={[
                    styles.item,
                    addingProvider !== null && !isAdding && styles.dimmed,
                  ]}
                  onPress={() => handleSelect(item)}
                  disabled={addingProvider !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${item.label} widget from ${item.appLabel}`}
                >
                  {item.icon ? (
                    <Image
                      source={{ uri: `data:image/png;base64,${item.icon}` }}
                      style={styles.icon}
                    />
                  ) : (
                    <View style={[styles.icon, styles.iconPlaceholder]}>
                      <Ionicons name="apps-outline" size={fp(20)} color="#888888" />
                    </View>
                  )}
                  <View style={styles.itemText}>
                    <Text style={styles.itemLabel} numberOfLines={1}>
                      {item.label}
                    </Text>
                    <Text style={styles.itemDetail} numberOfLines={1}>
                      {item.appLabel} · {widgetColumns(item)}×{widgetRows(item)}
                    </Text>
                  </View>
                  {isAdding ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Ionicons name="add" size={fp(22)} color="#FFFFFF" />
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
    justifyContent: "center",
    alignItems: "center",
    padding: wp(24),
  },
  container: {
    backgroundColor: "#1A1A1A",
    borderRadius: wp(16),
    padding: wp(24),
    width: "100%",
    maxWidth: wp(360),
    maxHeight: hp(640),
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
  input: {
    backgroundColor: "#000000",
    borderRadius: wp(8),
    paddingHorizontal: wp(16),
    paddingVertical: hp(12),
    fontSize: fp(16),
    color: "#FFFFFF",
    marginBottom: hp(8),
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
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: hp(10),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#333333",
    gap: wp(12),
  },
  dimmed: {
    opacity: 0.4,
  },
  icon: {
    width: wp(40),
    height: wp(40),
    borderRadius: wp(8),
  },
  iconPlaceholder: {
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: {
    flex: 1,
  },
  itemLabel: {
    fontSize: fp(16),
    color: "#FFFFFF",
  },
  itemDetail: {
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
