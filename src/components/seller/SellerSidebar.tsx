import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Header } from "@/src/components/common/Header";
import { useAuth } from "@/src/hooks/useAuth";
import { useResponsive } from "@/src/hooks/useResponsive";
import { theme } from "@/src/styles/theme";

type SellerFeature = "OrderPlacement" | "Orderlist";

interface SellerSidebarProps {
  title: string;
  activeFeature: SellerFeature;
}

export function SellerSidebar({
  title,
  activeFeature,
}: SellerSidebarProps) {
  const r = useResponsive();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, logout } = useAuth();
  const styles = useMemo(() => createStyles(r, insets), [r, insets]);
  const [isOpen, setIsOpen] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const sidebarWidth = Math.min(r.width * 0.84, 360);
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-sidebarWidth, 0],
  });
  const canCreateOrders =
    user?.permissions?.includes("order.create") ?? false;
  const canViewOrders =
    user?.permissions?.some(
      (permission) =>
        permission === "order.read" || permission === "order.create",
    ) ?? false;

  useEffect(() => {
    if (!isOpen) return;

    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();

    return () => animation.stop();
  }, [isOpen, progress]);

  const closeSidebar = useCallback(
    (afterClose?: () => void) => {
      Animated.timing(progress, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        setIsOpen(false);
        afterClose?.();
      });
    },
    [progress],
  );

  const selectFeature = (feature: SellerFeature) => {
    if (feature === activeFeature) {
      closeSidebar();
      return;
    }

    closeSidebar(() => {
      router.replace(
        feature === "OrderPlacement"
          ? "/seller/OrderPlacement"
          : "/seller/Orderlist",
      );
    });
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/bhnd/(auth)/login");
  };

  return (
    <>
      <Header
        title={title}
        showUserActions={false}
        leftIcon={
          <Ionicons
            name="menu-outline"
            size={r.ms(23)}
            color={theme.colors.primary}
          />
        }
        leftAccessibilityLabel="Mở menu chức năng Seller"
        onLeftPress={() => setIsOpen(true)}
      />
      <Modal
        visible={isOpen}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => closeSidebar()}
      >
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng menu"
            style={styles.backdrop}
            onPress={() => closeSidebar()}
          />
          <Animated.View
            style={[styles.drawer, { transform: [{ translateX }] }]}
          >
            <View style={styles.drawerHeader}>
              <View style={styles.drawerHeading}>
                <Text style={styles.drawerTitle}>Chức năng Seller</Text>
                <Text style={styles.drawerSubtitle}>
                  {user?.name || user?.code || "Tài khoản đang đăng nhập"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng menu chức năng"
                style={styles.closeButton}
                onPress={() => closeSidebar()}
              >
                <Ionicons
                  name="close"
                  size={r.ms(21)}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
            </View>

            {canCreateOrders ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: activeFeature === "OrderPlacement",
                }}
                style={[
                  styles.featureItem,
                  activeFeature === "OrderPlacement" &&
                    styles.featureItemActive,
                ]}
                onPress={() => selectFeature("OrderPlacement")}
              >
                <Ionicons
                  name="receipt-outline"
                  size={r.ms(20)}
                  color={
                    activeFeature === "OrderPlacement"
                      ? theme.colors.primary
                      : theme.colors.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.featureText,
                    activeFeature === "OrderPlacement" &&
                      styles.featureTextActive,
                  ]}
                >
                  Đặt hàng
                </Text>
                {activeFeature === "OrderPlacement" ? (
                  <Ionicons
                    name="checkmark"
                    size={r.ms(18)}
                    color={theme.colors.primary}
                  />
                ) : null}
              </Pressable>
            ) : null}

            {canViewOrders ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: activeFeature === "Orderlist",
                }}
                style={[
                  styles.featureItem,
                  activeFeature === "Orderlist" && styles.featureItemActive,
                ]}
                onPress={() => selectFeature("Orderlist")}
              >
                <Ionicons
                  name="list-outline"
                  size={r.ms(20)}
                  color={
                    activeFeature === "Orderlist"
                      ? theme.colors.primary
                      : theme.colors.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.featureText,
                    activeFeature === "Orderlist" && styles.featureTextActive,
                  ]}
                >
                  Danh sách đơn hàng
                </Text>
                {activeFeature === "Orderlist" ? (
                  <Ionicons
                    name="checkmark"
                    size={r.ms(18)}
                    color={theme.colors.primary}
                  />
                ) : null}
              </Pressable>
            ) : null}

            <View style={styles.spacer} />
            <Pressable
              accessibilityRole="button"
              style={styles.logoutButton}
              onPress={() => void handleLogout()}
            >
              <Ionicons
                name="log-out-outline"
                size={r.ms(19)}
                color={theme.colors.danger}
              />
              <Text style={styles.logoutText}>Đăng xuất</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (
  r: ReturnType<typeof useResponsive>,
  insets: { top: number; bottom: number },
) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      flexDirection: "row",
    },
    backdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: theme.colors.overlay,
    },
    drawer: {
      width: Math.min(r.width * 0.84, 360),
      height: "100%",
      paddingTop: insets.top + r.ms(18),
      paddingBottom: insets.bottom + r.ms(16),
      paddingHorizontal: r.ms(18),
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    drawerHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingBottom: r.ms(18),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    drawerHeading: {
      flex: 1,
    },
    drawerTitle: {
      color: theme.colors.text,
      fontSize: r.font(18),
      fontWeight: "800",
    },
    drawerSubtitle: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      marginTop: r.ms(3),
    },
    closeButton: {
      width: r.ms(38),
      height: r.ms(38),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
      marginLeft: r.ms(10),
    },
    featureItem: {
      minHeight: r.ms(50),
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(10),
      paddingHorizontal: r.ms(12),
      marginTop: r.ms(16),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
    },
    featureItemActive: {
      backgroundColor: theme.colors.primarySoft,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
    },
    featureText: {
      flex: 1,
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "700",
    },
    featureTextActive: {
      color: theme.colors.primary,
    },
    spacer: {
      flex: 1,
    },
    logoutButton: {
      minHeight: r.ms(48),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(8),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.dangerBg,
    },
    logoutText: {
      color: theme.colors.danger,
      fontSize: r.font(14),
      fontWeight: "800",
    },
  });
