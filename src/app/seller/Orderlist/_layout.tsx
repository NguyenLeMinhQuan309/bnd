import React from "react";
import { Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/src/hooks/useAuth";
import { theme } from "@/src/styles/theme";

export default function SellerOrderListLayout() {
  const { user } = useAuth();
  const canViewOrders =
    user?.permissions?.some(
      (permission) => permission === "order.read" || permission === "order.create",
    ) ?? false;

  if (!canViewOrders) {
    return (
      <View style={styles.accessDenied}>
        <Text style={styles.title}>Không có quyền truy cập</Text>
        <Text style={styles.description}>
          Tài khoản này chưa được cấp quyền xem danh sách đơn hàng.
        </Text>
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

const styles = StyleSheet.create({
  accessDenied: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: theme.colors.background,
  },
  title: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  description: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    marginTop: 8,
    textAlign: "center",
  },
});
