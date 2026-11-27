import React, { useEffect } from "react";
import { Stack, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/src/hooks/useAuth";
import { theme } from "@/src/styles/theme";

export default function SellerLayout() {
  const { isAuthenticated, isLoading, authMode, token, user, logout } =
    useAuth();
  const router = useRouter();
  const hasSellerAccess =
    user?.permissions?.some(
      (permission) => permission === "order.create" || permission === "order.read",
    ) ?? false;

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated || !token) {
      router.replace("/bhnd/(auth)/login");
    } else if (authMode === "employee") {
      router.replace("/bhnd/(main)/home");
    }
  }, [authMode, isAuthenticated, isLoading, router, token]);

  if (isLoading || !isAuthenticated || authMode !== "account" || !token) {
    return null;
  }

  if (!hasSellerAccess) {
    return (
      <View style={styles.accessDenied}>
        <Text style={styles.title}>Không có quyền truy cập</Text>
        <Text style={styles.description}>
          Tài khoản này chưa được cấp quyền xem hoặc tạo đơn hàng.
        </Text>
        <Pressable
          style={styles.logoutButton}
          onPress={async () => {
            await logout();
            router.replace("/bhnd/(auth)/login");
          }}
        >
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </Pressable>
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
  logoutButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 24,
    marginTop: 20,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
  },
  logoutText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
});
