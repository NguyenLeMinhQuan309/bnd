import React, { createContext, useState, useCallback, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AuthUser,
  LoginRequest,
  RegisterRequest,
  ChangePasswordRequest,
} from "../types";
import { authService } from "../services/authService";

const isAuthUser = (value: unknown): value is AuthUser =>
  typeof value === "object" &&
  value !== null &&
  "code" in value &&
  typeof value.code === "string" &&
  value.code.length > 0;

export interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  authMode: "employee" | "account" | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (credentials: LoginRequest) => Promise<void>;
  register: (userData: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (data: ChangePasswordRequest) => Promise<void>;
  clearError: () => void;
  setUserFromBarcode: (userData: AuthUser) => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"employee" | "account" | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const savedUser =
          (await AsyncStorage.getItem("authUser")) ??
          (await AsyncStorage.getItem("userData")) ??
          (await AsyncStorage.getItem("user"));
        const savedToken = await AsyncStorage.getItem("authToken");
        const savedMode = await AsyncStorage.getItem("authMode");

        if (savedUser) {
          const parsedUser: unknown = JSON.parse(savedUser);
          if (isAuthUser(parsedUser)) {
            const restoredMode = savedToken
              ? "account"
              : savedMode === "employee"
                ? "employee"
                : null;
            if (isMounted && restoredMode) {
              setUser(parsedUser);
              setToken(savedToken || null);
              setAuthMode(restoredMode);
            }

            if (restoredMode) {
              await AsyncStorage.multiSet([
                ["authUser", JSON.stringify(parsedUser)],
                ["authMode", restoredMode],
              ]);
            } else {
              await AsyncStorage.multiRemove([
                "authUser",
                "authToken",
                "authMode",
                "user",
                "userData",
              ]);
            }
          } else {
            await AsyncStorage.multiRemove([
              "authUser",
              "authToken",
              "authMode",
              "user",
              "userData",
            ]);
          }
        } else {
          await AsyncStorage.multiRemove([
            "authUser",
            "authToken",
            "authMode",
            "user",
            "userData",
          ]);
        }
      } catch (err) {
        console.error("Failed to restore login session:", err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    restoreSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (credentials: LoginRequest) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await authService.login(credentials);
      await AsyncStorage.multiSet([
        ["authUser", JSON.stringify(response.user)],
        ["authToken", response.token],
        ["authMode", "account"],
      ]);
      setUser(response.user);
      setToken(response.token);
      setAuthMode("account");
    } catch (err: any) {
      const errorMessage = err.message || "Login failed";
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (userData: RegisterRequest) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await authService.register(userData);
      await AsyncStorage.multiSet([
        ["authUser", JSON.stringify(response.user)],
        ["authToken", response.token],
        ["authMode", "account"],
      ]);
      setUser(response.user);
      setToken(response.token);
      setAuthMode("account");
    } catch (err: any) {
      const errorMessage = err.message || "Registration failed";
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      setIsLoading(true);

      // Call logout endpoint if needed
      if (token) {
        try {
          await authService.logout();
        } catch (err) {
          console.warn("Logout endpoint failed:", err);
        }
      }

      await AsyncStorage.multiRemove([
        "authToken",
        "authUser",
        "authMode",
        "user",
        "userData",
      ]);
      setUser(null);
      setToken(null);
      setAuthMode(null);
    } catch (err: any) {
      console.error("Logout error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  const changePassword = useCallback(async (data: ChangePasswordRequest) => {
    try {
      setIsLoading(true);
      setError(null);

      await authService.changePassword(data);
    } catch (err: any) {
      const errorMessage = err.message || "Change password failed";
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const setUserFromBarcode = useCallback(async (userData: AuthUser) => {
    await AsyncStorage.multiSet([
      ["authUser", JSON.stringify(userData)],
      ["authMode", "employee"],
    ]);
    await AsyncStorage.multiRemove(["authToken", "user", "userData"]);
    setUser(userData);
    setToken(null);
    setAuthMode("employee");
  }, []);

  const value: AuthContextType = {
    user,
    token,
    authMode,
    isAuthenticated: !!user,
    isLoading,
    error,
    login,
    register,
    logout,
    changePassword,
    clearError,
    setUserFromBarcode,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
