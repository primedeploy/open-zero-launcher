import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  PanResponder,
  BackHandler,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  WidgetView,
  isWidgetHostAvailable,
  BoundWidget,
} from "../../modules/widget-host";
import { useWidgetStore } from "../stores/widgetStore";
import { WidgetPickerModal } from "./WidgetPickerModal";
import { HomeWidget } from "../types";
import { resolveWidgetPageSwipe } from "../utils/widgetPageNavigation";
import type { WidgetPageSwipe } from "../utils/widgetPageNavigation";
import {
  wp,
  hp,
  fp,
  widgetHeightDp,
  widgetSpan,
  WIDGET_MIN_HEIGHT_DP,
  WIDGET_MAX_HEIGHT_DP,
  WIDGET_HEIGHT_STEP_DP,
} from "../utils";

type WidgetsScreenProps = {
  onBack: () => void;
};

export const WidgetsScreen = ({ onBack }: WidgetsScreenProps) => {
  const pages = useWidgetStore((state) => state.pages);
  const isLoaded = useWidgetStore((state) => state.isLoaded);
  const loadWidgets = useWidgetStore((state) => state.loadWidgets);
  const addWidget = useWidgetStore((state) => state.addWidget);
  const removeWidget = useWidgetStore((state) => state.removeWidget);
  const moveWidget = useWidgetStore((state) => state.moveWidget);
  const resizeWidget = useWidgetStore((state) => state.resizeWidget);
  const addPage = useWidgetStore((state) => state.addPage);
  const deletePage = useWidgetStore((state) => state.deletePage);
  const [pageIndex, setPageIndex] = useState(0);
  const [showPicker, setShowPicker] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const pageIndexRef = useRef(pageIndex);
  const pageCountRef = useRef(pages.length);
  pageIndexRef.current = pageIndex;
  // One past the last stored page is the add/delete screen, reached by swiping left.
  const hasPageActions = isWidgetHostAvailable && isLoaded && pages.length > 0;
  pageCountRef.current = hasPageActions ? pages.length + 1 : pages.length;
  const isManagingPages = hasPageActions && pageIndex >= pages.length;
  // Set when the current touch started on a widget: swipes there belong to
  // the widget (lists, carousels), not to changing pages.
  const touchStartedOnWidget = useRef(false);
  const page = pages[pageIndex] ?? null;
  const widgets = page?.widgets ?? [];
  const canEdit = widgets.length > 0 || pages.length > 1;

  const goBackRef = useRef<() => void>(() => {});
  goBackRef.current = () => {
    if (pageIndexRef.current > 0) {
      setPageIndex(pageIndexRef.current - 1);
      return;
    }
    onBackRef.current();
  };

  const goNextRef = useRef<() => void>(() => {});
  goNextRef.current = () => {
    if (pageIndexRef.current < pageCountRef.current - 1) {
      setPageIndex(pageIndexRef.current + 1);
    }
  };

  const applySwipeRef = useRef<(swipe: WidgetPageSwipe) => void>(() => {});
  applySwipeRef.current = (swipe) => {
    switch (swipe) {
      case "next":
        goNextRef.current();
        return;
      case "previous":
      case "home":
        goBackRef.current();
        return;
      case "stay":
        return;
      default: {
        const unexpected: never = swipe;
        return unexpected;
      }
    }
  };

  useEffect(() => {
    loadWidgets();
  }, [loadWidgets]);

  useEffect(() => {
    if (pages.length === 0) return;
    if (pageIndex > pages.length) setPageIndex(pages.length);
  }, [pageIndex, pages.length]);

  useEffect(() => {
    if (!canEdit || pageIndex >= pages.length) setIsEditing(false);
  }, [canEdit, pageIndex, pages.length]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      goBackRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  // Horizontal swipes change pages. Past the last page, a left swipe opens
  // add and delete. Captures only clearly horizontal swipes that did not start
  // on a widget, so scrolling and widget gestures keep working.
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
        !touchStartedOnWidget.current &&
        Math.abs(dx) > 20 &&
        Math.abs(dx) > Math.abs(dy) * 2,
      onPanResponderRelease: (_, { dx, dy }) => {
        applySwipeRef.current(
          resolveWidgetPageSwipe({
            dx,
            dy,
            pageIndex: pageIndexRef.current,
            pageCount: pageCountRef.current,
            touchStartedOnWidget: touchStartedOnWidget.current,
          }),
        );
      },
    }),
  ).current;

  function handleAdded(bound: BoundWidget) {
    if (!page) return;
    void addWidget(page.id, {
      appWidgetId: bound.appWidgetId,
      provider: bound.provider,
      label: bound.label,
      heightDp: widgetHeightDp(bound),
      span: widgetSpan(bound),
    });
  }

  async function handleAddPage() {
    const nextIndex = await addPage();
    setPageIndex(nextIndex);
  }

  async function finishDeletePage(pageId: string) {
    const index = pages.findIndex((page) => page.id === pageId);
    if (index < 0 || pages.length <= 1) return;
    const staying = pageIndexRef.current >= pages.length;
    // Move first so deleting the open page does not land on the add/delete screen.
    if (!staying) setPageIndex(index > 0 ? index - 1 : 0);
    const nextIndex = await deletePage(pageId);
    if (nextIndex === null) return;
    if (staying) setPageIndex(useWidgetStore.getState().pages.length);
  }

  function handleDeletePage(pageId?: string) {
    const id = typeof pageId === "string" ? pageId : pages[pageIndex]?.id;
    const current = pages.find((item) => item.id === id);
    if (!current || pages.length <= 1) return;
    if (current.widgets.length === 0) {
      void finishDeletePage(current.id);
      return;
    }
    Alert.alert("Delete page", "Widgets on this page will be removed.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => finishDeletePage(current.id),
      },
    ]);
  }

  function renderEditBar(widget: HomeWidget, index: number) {
    const span = widget.span ?? 2;
    const actions = [
      {
        icon: "chevron-up" as const,
        label: `Move ${widget.label} widget up`,
        disabled: index === 0,
        onPress: () => moveWidget(widget.appWidgetId, -1),
      },
      {
        icon: "chevron-down" as const,
        label: `Move ${widget.label} widget down`,
        disabled: index === widgets.length - 1,
        onPress: () => moveWidget(widget.appWidgetId, 1),
      },
      {
        icon: "remove" as const,
        label: `Make ${widget.label} widget shorter`,
        disabled: widget.heightDp <= WIDGET_MIN_HEIGHT_DP,
        onPress: () =>
          resizeWidget(widget.appWidgetId, {
            heightDp: widget.heightDp - WIDGET_HEIGHT_STEP_DP,
          }),
      },
      {
        icon: "add" as const,
        label: `Make ${widget.label} widget taller`,
        disabled: widget.heightDp >= WIDGET_MAX_HEIGHT_DP,
        onPress: () =>
          resizeWidget(widget.appWidgetId, {
            heightDp: widget.heightDp + WIDGET_HEIGHT_STEP_DP,
          }),
      },
      {
        icon: span === 2 ? ("contract-outline" as const) : ("expand-outline" as const),
        label:
          span === 2
            ? `Make ${widget.label} widget half width`
            : `Make ${widget.label} widget full width`,
        disabled: false,
        onPress: () =>
          resizeWidget(widget.appWidgetId, { span: span === 2 ? 1 : 2 }),
      },
    ];

    return (
      <View style={styles.editBar}>
        {actions.map((action) => (
          <TouchableOpacity
            key={action.icon}
            style={[styles.editAction, action.disabled && styles.editActionDisabled]}
            onPress={action.onPress}
            disabled={action.disabled}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            accessibilityState={{ disabled: action.disabled }}
          >
            <Ionicons name={action.icon} size={fp(18)} color="#FFFFFF" />
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.editAction, styles.removeAction]}
          onPress={() => removeWidget(widget.appWidgetId)}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${widget.label} widget`}
        >
          <Ionicons name="trash-outline" size={fp(18)} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    );
  }

  const isEmpty = isLoaded && widgets.length === 0;

  return (
    <View
      style={styles.container}
      onTouchStartCapture={() => {
        touchStartedOnWidget.current = false;
      }}
      {...panResponder.panHandlers}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => goBackRef.current()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={pageIndex === 0 ? "Back to home" : "Back to previous page"}
        >
          <Ionicons name="chevron-back" size={fp(24)} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.titleWrap} pointerEvents="none">
          <Text style={styles.title}>Widgets</Text>
        </View>
        <View style={styles.headerActions}>
          {isLoaded ? (
            <TouchableOpacity
              onPress={() => {
                void handleAddPage();
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Add widget page"
            >
              <Ionicons name="add" size={fp(22)} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <View style={styles.headerSpacer} />
          )}
          {canEdit && !isManagingPages ? (
            <TouchableOpacity
              onPress={() => setIsEditing((editing) => !editing)}
              hitSlop={12}
              accessibilityRole="button"
            >
              <Text style={styles.editText}>{isEditing ? "Done" : "Edit"}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        {!isWidgetHostAvailable ? (
          <View style={styles.emptyState}>
            <Ionicons name="grid-outline" size={fp(48)} color="#333333" />
            <Text style={styles.emptyTitle}>Widgets are not available</Text>
            <Text style={styles.emptyText}>
              Widgets need the Android build of the launcher.
            </Text>
          </View>
        ) : isManagingPages ? (
          <ScrollView
            style={styles.scroller}
            contentContainerStyle={styles.pageActions}
            accessibilityLabel="Add or delete pages"
          >
            <Ionicons name="albums-outline" size={fp(48)} color="#333333" />
            <Text style={styles.emptyTitle}>Widget pages</Text>
            <Text style={styles.emptyText}>
              Add another page, or remove one you no longer use.
            </Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => {
                void handleAddPage();
              }}
              accessibilityRole="button"
              accessibilityLabel="New page"
            >
              <Ionicons name="add" size={fp(20)} color="#000000" />
              <Text style={styles.addButtonText}>New page</Text>
            </TouchableOpacity>
            {pages.map((item, index) => {
              const count = item.widgets.length;
              return (
                <View key={item.id} style={styles.pageRow}>
                  <View style={styles.pageRowText}>
                    <Text style={styles.pageRowTitle}>Page {index + 1}</Text>
                    <Text style={styles.pageRowMeta}>
                      {count === 0 ? "Empty" : count === 1 ? "1 widget" : `${count} widgets`}
                    </Text>
                  </View>
                  {pages.length > 1 ? (
                    <TouchableOpacity
                      onPress={() => handleDeletePage(item.id)}
                      hitSlop={12}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete page ${index + 1}`}
                    >
                      <Ionicons name="trash-outline" size={fp(20)} color="#CC2222" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        ) : isEmpty ? (
          <View style={styles.emptyState}>
            <Ionicons name="grid-outline" size={fp(48)} color="#333333" />
            <Text style={styles.emptyTitle}>No widgets yet</Text>
            <Text style={styles.emptyText}>
              Add widgets from the apps installed on your phone.
            </Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => setShowPicker(true)}
              accessibilityRole="button"
            >
              <Ionicons name="add" size={fp(20)} color="#000000" />
              <Text style={styles.addButtonText}>Add widget</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView style={styles.scroller} contentContainerStyle={styles.list}>
            {widgets.map((widget, index) => (
              <View
                key={widget.appWidgetId}
                style={(widget.span ?? 2) === 1 ? styles.halfSlot : styles.fullSlot}
              >
                <View
                  style={styles.widgetCard}
                  onTouchStart={() => {
                    touchStartedOnWidget.current = true;
                  }}
                >
                  <WidgetView
                    appWidgetId={widget.appWidgetId}
                    style={{ height: widget.heightDp, width: "100%" }}
                  />
                  {isEditing && (
                    <View style={styles.editShield}>
                      <Text style={styles.editLabel} numberOfLines={1}>
                        {widget.label}
                      </Text>
                    </View>
                  )}
                </View>
                {isEditing && renderEditBar(widget, index)}
              </View>
            ))}
            {isLoaded && (
              <TouchableOpacity
                style={[styles.fullSlot, styles.addMoreButton]}
                onPress={() => setShowPicker(true)}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={fp(20)} color="#FFFFFF" />
                <Text style={styles.addMoreText}>Add widget</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        )}
      </View>

      {isEditing && pages.length > 1 && !isManagingPages ? (
        <TouchableOpacity
          style={styles.deletePageButton}
          onPress={() => handleDeletePage()}
          accessibilityRole="button"
          accessibilityLabel="Delete page"
        >
          <Text style={styles.deletePageText}>Delete page</Text>
        </TouchableOpacity>
      ) : null}

      {pages.length > 1 || isManagingPages ? (
        <View
          style={styles.pageDots}
          accessibilityLabel={
            isManagingPages ? undefined : `Page ${pageIndex + 1} of ${pages.length}`
          }
        >
          {pages.map((item, index) => (
            <View
              key={item.id}
              style={[styles.pageDot, index === pageIndex ? styles.pageDotActive : null]}
            />
          ))}
          <Ionicons
            name="add"
            size={fp(12)}
            color={isManagingPages ? "#FFFFFF" : "#666666"}
          />
        </View>
      ) : null}

      {isWidgetHostAvailable && (
        <WidgetPickerModal
          visible={showPicker}
          onAdded={handleAdded}
          onClose={() => setShowPicker(false)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  body: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: wp(24),
    paddingVertical: hp(16),
  },
  titleWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  title: {
    fontSize: fp(18),
    fontWeight: "600",
    color: "#FFFFFF",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(16),
  },
  editText: {
    fontSize: fp(16),
    color: "#FFFFFF",
  },
  headerSpacer: {
    width: fp(24),
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: wp(32),
    paddingBottom: hp(80),
  },
  emptyTitle: {
    fontSize: fp(18),
    fontWeight: "600",
    color: "#FFFFFF",
    marginTop: hp(16),
  },
  emptyText: {
    fontSize: fp(14),
    color: "#888888",
    textAlign: "center",
    marginTop: hp(8),
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(8),
    backgroundColor: "#FFFFFF",
    borderRadius: wp(8),
    paddingHorizontal: wp(24),
    paddingVertical: hp(14),
    marginTop: hp(24),
  },
  addButtonText: {
    fontSize: fp(16),
    fontWeight: "600",
    color: "#000000",
  },
  scroller: {
    flex: 1,
  },
  list: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: wp(16),
    paddingBottom: hp(40),
    rowGap: hp(16),
  },
  fullSlot: {
    width: "100%",
  },
  halfSlot: {
    width: "48%",
  },
  widgetCard: {
    borderRadius: wp(16),
    overflow: "hidden",
  },
  editShield: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: wp(8),
  },
  editBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: wp(8),
    marginTop: hp(8),
  },
  editAction: {
    width: wp(36),
    height: wp(36),
    borderRadius: wp(18),
    backgroundColor: "#333333",
    alignItems: "center",
    justifyContent: "center",
  },
  editActionDisabled: {
    opacity: 0.3,
  },
  removeAction: {
    backgroundColor: "#CC2222",
  },
  editLabel: {
    fontSize: fp(16),
    color: "#FFFFFF",
  },
  addMoreButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: wp(8),
    borderRadius: wp(8),
    borderWidth: 1,
    borderColor: "#333333",
    borderStyle: "dashed",
    paddingVertical: hp(16),
  },
  addMoreText: {
    fontSize: fp(16),
    color: "#FFFFFF",
  },
  deletePageButton: {
    alignItems: "center",
    paddingVertical: hp(12),
  },
  deletePageText: {
    fontSize: fp(16),
    color: "#CC2222",
  },
  pageDots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: wp(6),
    paddingBottom: hp(16),
  },
  pageDot: {
    width: wp(6),
    height: wp(6),
    borderRadius: wp(3),
    backgroundColor: "#333333",
  },
  pageDotActive: {
    backgroundColor: "#FFFFFF",
  },
  pageActions: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: wp(24),
    paddingTop: hp(24),
    paddingBottom: hp(40),
  },
  pageRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: hp(16),
    paddingVertical: hp(12),
    borderTopWidth: 1,
    borderTopColor: "#222222",
  },
  pageRowText: {
    flex: 1,
  },
  pageRowTitle: {
    fontSize: fp(16),
    color: "#FFFFFF",
  },
  pageRowMeta: {
    fontSize: fp(13),
    color: "#888888",
    marginTop: hp(4),
  },
});
