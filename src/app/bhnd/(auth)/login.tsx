import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  View,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Image,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { useAuth } from "../../../hooks/useAuth";
import { useResponsive } from "../../../hooks/useResponsive";
import { Button } from "../../../components/common/Button";
import { BarcodeScanner } from "../../../components/common/BarcodeScanner";
import {
  barcodeService,
  CustomerCodeNotFoundError,
} from "../../../services/barcodeService";
import { theme } from "@/src/styles/theme";

export default function LoginScreen() {
  // Hook phải gọi BÊN TRONG component (bản cũ gọi ở cấp module là sai)
  const navigator = useRouter();
  const insets = useSafeAreaInsets();
  const r = useResponsive();
  const styles = useMemo(() => createStyles(r, insets), [r, insets]);

  const { login, setUserFromBarcode, isLoading, error, clearError } = useAuth();
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [employeeCode, setEmployeeCode] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleContinue = async (inputCode = employeeCode) => {
    const code = inputCode.trim();
    if (!code) {
      setLoginError("Vui lòng nhập hoặc quét mã nhân viên/tài khoản.");
      return;
    }

    setShowBarcodeScanner(false);
    setIsProcessing(true);
    setLoginError(null);
    clearError();

    try {
      try {
        const employee = await barcodeService.getCustomerByBarcode(code);
        if (employee.nghiviec) {
          setLoginError("Nhân viên này đã nghỉ việc.");
          return;
        }

        await setUserFromBarcode(employee);
        navigator.replace("/bhnd/(main)/home");
      } catch (lookupError) {
        if (lookupError instanceof CustomerCodeNotFoundError) {
          setPassword("");
          setIsPasswordModalVisible(true);
          return;
        }
        throw lookupError;
      }
    } catch (err: any) {
      setLoginError(err.message || "Không thể kiểm tra mã. Vui lòng thử lại.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAccountLogin = async () => {
    const username = employeeCode.trim();
    if (!password) {
      setLoginError("Vui lòng nhập mật khẩu.");
      return;
    }

    setIsProcessing(true);
    setLoginError(null);
    clearError();
    try {
      await login({ username, password });
      setIsPasswordModalVisible(false);
      setPassword("");
      navigator.replace("/seller");
    } catch (err: any) {
      setLoginError(
        err.message || "Đăng nhập thất bại. Vui lòng kiểm tra tài khoản.",
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const closePasswordModal = () => {
    setIsPasswordModalVisible(false);
    setPassword("");
    setLoginError(null);
    clearError();
  };

  return (
    <ScrollView
      style={styles.container}
      // flexGrow + justifyContent phải nằm ở contentContainerStyle mới có tác dụng
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.content}>
        <View style={styles.logoContainer}>
          <View style={styles.logoBadge}>
            <Ionicons
              name="scan"
              size={r.ms(32)}
              color={theme.colors.onPrimary}
            />
          </View>
          <Text style={styles.title} maxFontSizeMultiplier={1.2}>
            Bannoidia
          </Text>
          <Text style={styles.subtitle} maxFontSizeMultiplier={1.3}>
            Nhập mã nhân viên hoặc tài khoản để tiếp tục
          </Text>
        </View>

        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
              {error}
            </Text>
          </View>
        )}

        {loginError && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
              {loginError}
            </Text>
          </View>
        )}

        <View style={styles.loginContainer}>
          <TextInput
            accessibilityLabel="Mã nhân viên hoặc tài khoản"
            style={styles.codeInput}
            value={employeeCode}
            onChangeText={(value) => {
              setEmployeeCode(value);
              setLoginError(null);
              clearError();
            }}
            placeholder="Mã nhân viên / tài khoản"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void handleContinue()}
            editable={!isProcessing && !isLoading}
          />
          {/* <Text style={styles.flowHint}>
            Mã nhân viên vào BHND; tài khoản sẽ yêu cầu mật khẩu Seller.
          </Text> */}
          <Button
            label="Tiếp tục"
            onPress={() => void handleContinue()}
            loading={isProcessing || isLoading}
            style={styles.reopenButton}
          />
          <Button
            label="Quét mã bằng camera"
            variant="secondary"
            onPress={() => {
              setLoginError(null);
              setShowBarcodeScanner(true);
            }}
            disabled={isProcessing || isLoading}
            style={styles.scanButton}
          />
        </View>
      </View>

      <BarcodeScanner
        isVisible={showBarcodeScanner}
        onBarCodeScanned={(code) => {
          setEmployeeCode(code.trim());
          setShowBarcodeScanner(false);
          setLoginError(null);
          void handleContinue(code);
        }}
        onClose={() => {
          setShowBarcodeScanner(false);
        }}
        title="Quét mã nhân viên hoặc tài khoản"
      />

      <Modal
        visible={isPasswordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closePasswordModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.passwordModal}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeading}>
                <Text style={styles.modalTitle}>Đăng nhập trang Bán Hàng</Text>
                <Text style={styles.modalSubtitle}>
                  Tài khoản {employeeCode.trim()} cần mật khẩu
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                onPress={closePasswordModal}
                style={styles.closeButton}
              >
                <Ionicons
                  name="close"
                  size={r.ms(20)}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
            </View>

            {(loginError || error) && (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
                  {loginError || error}
                </Text>
              </View>
            )}

            <TextInput
              accessibilityLabel="Mật khẩu tài khoản"
              style={styles.codeInput}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setLoginError(null);
                clearError();
              }}
              placeholder="Nhập mật khẩu"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => void handleAccountLogin()}
              editable={!isProcessing && !isLoading}
              autoFocus
            />
            <Button
              label="Đăng nhập trang Bán Hàng"
              onPress={() => void handleAccountLogin()}
              loading={isProcessing || isLoading}
              style={styles.reopenButton}
            />
            <Button
              label="Quay lại"
              variant="secondary"
              onPress={closePasswordModal}
              disabled={isProcessing || isLoading}
              style={styles.cancelButton}
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (
  r: ReturnType<typeof useResponsive>,
  insets: { top: number; bottom: number },
) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "center",
      alignItems: "center", // căn giữa khối nội dung trên tablet
      paddingTop: insets.top + r.ms(24),
      paddingBottom: insets.bottom + r.ms(24),
      paddingHorizontal: r.ms(24),
    },
    content: {
      width: "100%",
      maxWidth: 480, // tablet: không cho giãn hết chiều ngang
    },
    logoContainer: {
      alignItems: "center",
      marginBottom: r.isLandscape ? r.ms(24) : r.ms(48),
    },
    logoImage: {
      width: r.ms(128),
      height: r.ms(128),
      marginBottom: r.ms(16),
    },
    logoBadge: {
      width: r.ms(72),
      height: r.ms(72),
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: r.ms(16),
      ...theme.shadow.card,
      shadowColor: theme.colors.primary,
      shadowOpacity: 0.3,
    },
    title: {
      fontSize: r.font(34),
      fontWeight: "800",
      color: theme.colors.text,
      marginBottom: r.ms(6),
    },
    subtitle: {
      fontSize: r.font(15),
      color: theme.colors.textSecondary,
      fontWeight: "500",
    },
    errorContainer: {
      backgroundColor: theme.colors.dangerBg,
      borderRadius: theme.radius.md,
      padding: r.ms(12),
      marginBottom: r.ms(20),
      borderLeftWidth: 4,
      borderLeftColor: theme.colors.danger,
    },
    errorText: {
      color: theme.colors.danger,
      fontSize: r.font(14),
      fontWeight: "500",
    },
    loginContainer: {
      padding: r.ms(24),
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      ...theme.shadow.card,
    },
    codeInput: {
      width: "100%",
      maxWidth: 280,
      alignSelf: "center",
      backgroundColor: theme.colors.background,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: r.ms(14),
      paddingVertical: r.ms(12),
      marginBottom: r.ms(12),
      color: theme.colors.text,
      fontSize: r.font(16),
    },
    flowHint: {
      maxWidth: 280,
      alignSelf: "center",
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      lineHeight: r.font(18),
      marginBottom: r.ms(12),
    },
    reopenButton: {
      width: "100%",
      maxWidth: 280,
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radius.md,
      alignSelf: "center",
    },
    scanButton: {
      width: "100%",
      maxWidth: 280,
      borderRadius: theme.radius.md,
      alignSelf: "center",
      marginTop: r.ms(10),
    },
    modalOverlay: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: r.ms(20),
      backgroundColor: theme.colors.overlay,
    },
    passwordModal: {
      width: "100%",
      maxWidth: 440,
      padding: r.ms(20),
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      marginBottom: r.ms(18),
    },
    modalHeading: {
      flex: 1,
    },
    modalTitle: {
      color: theme.colors.text,
      fontSize: r.font(20),
      fontWeight: "800",
    },
    modalSubtitle: {
      color: theme.colors.textSecondary,
      fontSize: r.font(13),
      marginTop: r.ms(5),
    },
    closeButton: {
      width: r.ms(36),
      height: r.ms(36),
      alignItems: "center",
      justifyContent: "center",
      marginLeft: r.ms(10),
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surfaceMuted,
    },
    cancelButton: {
      width: "100%",
      maxWidth: 280,
      alignSelf: "center",
      marginTop: r.ms(10),
    },
  });
