import React, { useEffect } from "react";
import { Stack, useRouter } from "expo-router";
import { useAuth } from "@/src/hooks/useAuth";

export default function AuthLayout() {
  const { isAuthenticated, isLoading, authMode } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(
        authMode === "employee" ? "/bhnd/(main)/home" : "/seller",
      );
    }
  }, [authMode, isAuthenticated, isLoading, router]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="login" />
    </Stack>
  );
}
