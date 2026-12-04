import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  Image,
  type LayoutChangeEvent,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { theme } from "../../styles/theme";
import { useResponsive } from "../../hooks/useResponsive";
import { useAuth } from "../../hooks/useAuth";
import { getCustomerImageUrl } from "../../services/imageService";
import {
  CustomerNotification,
  notificationService,
} from "../../services/notificationService";

interface HeaderProps {
  title: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  onLeftPress?: () => void;
  leftAccessibilityLabel?: string;
  onRightPress?: () => void;
  showUserActions?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  leftIcon,
  onLeftPress,
  leftAccessibilityLabel,
  showUserActions = true,
}) => {
  const router = useRouter();
  const r = useResponsive();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();

  const [headerHeight, setHeaderHeight] = React.useState(0);
  const styles = React.useMemo(
    () => createStyles(r, insets, headerHeight),
    [r.width, r.height, insets.top, insets.right, insets.left, headerHeight],
  );

  const [isNotificationModalVisible, setNotificationModalVisible] =
    React.useState(false);
  const [notifications, setNotifications] = React.useState<
    CustomerNotification[]
  >([]);
  const [readNotificationIds, setReadNotificationIds] = React.useState<
    string[]
  >([]);
  const [isEmployeeModalVisible, setEmployeeModalVisible] =
    React.useState(false);
  const [failedAvatarCode, setFailedAvatarCode] = React.useState<string | null>(
    null,
  );

  const customerCode = user?.code;

  const loadNotifications = React.useCallback(async () => {
    if (!showUserActions || !customerCode) return;
    try {
      const storedReadIds = await AsyncStorage.getItem(
        `readNotifications:${customerCode}`,
      );
      setReadNotificationIds(storedReadIds ? JSON.parse(storedReadIds) : []);
      const data = await notificationService.getByCustomerCode(customerCode);
      setNotifications(data);
    } catch (error) {
      console.warn("Không thể tải thông báo:", error);
    }
  }, [customerCode, showUserActions]);

  React.useEffect(() => {
    if (!showUserActions || !customerCode) return;
    const initialLoad = setTimeout(() => void loadNotifications(), 0);
    const interval = setInterval(() => void loadNotifications(), 30000);
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [customerCode, loadNotifications, showUserActions]);

  const toggleNotificationModal = () => {
    setNotificationModalVisible((prev) => !prev);
    if (!isNotificationModalVisible) void loadNotifications();
  };

  const unreadCount = notifications.filter(
    (n) => !readNotificationIds.includes(n._id),
  ).length;

  const persistReadIds = async (ids: string[]) => {
    setReadNotificationIds(ids);
    if (customerCode) {
      await AsyncStorage.setItem(
        `readNotifications:${customerCode}`,
        JSON.stringify(ids),
      );
    }
  };

  const handleNotificationPress = async (
    notification: CustomerNotification,
  ) => {
    if (!readNotificationIds.includes(notification._id)) {
      await persistReadIds([...readNotificationIds, notification._id]);
    }
    setNotificationModalVisible(false);
    router.push(`/bhnd/order/${notification.order}`);
  };

  const handleMarkAllRead = async () => {
    await persistReadIds(notifications.map((n) => n._id));
  };

  const handleLogout = async () => {
    setEmployeeModalVisible(false);
    try {
      await AsyncStorage.multiRemove(["user", "userData"]);
      await logout();
      router.replace("/bhnd/(auth)/login");
    } catch (error) {
      console.error("Không thể đăng xuất:", error);
    }
  };

  const initials = user?.name
    ?.trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const employee = user as
    | (NonNullable<typeof user> & { address?: string; nghiviec?: boolean })
    | null;

  const avatarFailed = !user?.code || failedAvatarCode === user.code;

  return (
    <View
      style={styles.header}
      onLayout={(e: LayoutChangeEvent) =>
        setHeaderHeight(e.nativeEvent.layout.height)
      }
    >
      <View style={styles.sideSlot}>
        {showUserActions ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Thông tin nhân viên"
            onPress={() => setEmployeeModalVisible(true)}
            style={styles.avatarButton}
            activeOpacity={0.8}
          >
            {!avatarFailed ? (
              <Image
                source={{ uri: getCustomerImageUrl(user!.code) }}
                style={styles.avatar}
                onError={() => setFailedAvatarCode(user!.code)}
              />
            ) : (
              <View style={styles.avatarFallback}>
                {initials ? (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                ) : (
                  <Ionicons
                    name="person"
                    size={r.ms(19)}
                    color={theme.colors.primary}
                  />
                )}
              </View>
            )}
          </TouchableOpacity>
        ) : null}
        {leftIcon ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={leftAccessibilityLabel || "Điều hướng"}
            onPress={onLeftPress}
            style={styles.iconButton}
          >
            {leftIcon}
          </TouchableOpacity>
        ) : null}
      </View>

      <Text style={styles.title} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {title}
      </Text>

      <View style={[styles.sideSlot, styles.sideSlotRight]}>
        {showUserActions ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount > 0
                ? `Thông báo, ${unreadCount} chưa đọc`
                : "Thông báo"
            }
            onPress={toggleNotificationModal}
            style={styles.bellButton}
            activeOpacity={0.8}
          >
            <Ionicons
              name={unreadCount > 0 ? "notifications" : "notifications-outline"}
              size={r.ms(21)}
              color={theme.colors.primary}
            />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText} maxFontSizeMultiplier={1.1}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Thông tin cá nhân */}
      <Modal
        visible={isEmployeeModalVisible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setEmployeeModalVisible(false)}
        supportedOrientations={["portrait", "landscape"]}
      >
        <TouchableOpacity
          style={styles.employeeOverlay}
          activeOpacity={1}
          onPress={() => setEmployeeModalVisible(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.employeeCard}
            onPress={() => {}}
          >
            <View style={styles.popupHeader}>
              <Text style={styles.popupTitle} maxFontSizeMultiplier={1.2}>
                Thông tin cá nhân
              </Text>
              <TouchableOpacity
                onPress={() => setEmployeeModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                style={styles.closeButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="close"
                  size={r.ms(18)}
                  color={theme.colors.textMuted}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.employeeIdentity}>
              {!avatarFailed ? (
                <Image
                  source={{ uri: getCustomerImageUrl(user!.code) }}
                  style={styles.employeeAvatar}
                  onError={() => setFailedAvatarCode(user!.code)}
                />
              ) : (
                <View style={[styles.employeeAvatar, styles.avatarFallback]}>
                  <Ionicons
                    name="person"
                    size={r.ms(30)}
                    color={theme.colors.primary}
                  />
                </View>
              )}
              <Text style={styles.employeeName} maxFontSizeMultiplier={1.2}>
                {user?.name || "Nhân viên"}
              </Text>
              <View style={styles.codePill}>
                <Text style={styles.codePillText} maxFontSizeMultiplier={1.2}>
                  Mã: {user?.code || "Chưa cập nhật"}
                </Text>
              </View>
            </View>

            {employee?.address ? (
              <InfoRow
                icon="location-outline"
                text={employee.address}
                styles={styles}
                size={r.ms(18)}
              />
            ) : null}
            {typeof employee?.nghiviec === "boolean" ? (
              <InfoRow
                icon="briefcase-outline"
                text={employee.nghiviec ? "Đã nghỉ việc" : "Đang làm việc"}
                styles={styles}
                size={r.ms(18)}
              />
            ) : null}

            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
              activeOpacity={0.85}
            >
              <Ionicons
                name="log-out-outline"
                size={r.ms(19)}
                color={theme.colors.danger}
              />
              <Text style={styles.logoutText} maxFontSizeMultiplier={1.2}>
                Đăng xuất
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Thông báo */}
      <Modal
        visible={isNotificationModalVisible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={toggleNotificationModal}
        supportedOrientations={["portrait", "landscape"]}
      >
        {/* Chạm ra ngoài để đóng */}
        <TouchableOpacity
          style={styles.popupOverlay}
          activeOpacity={1}
          onPress={toggleNotificationModal}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.popupCard}
            onPress={() => {}}
          >
            <View style={styles.popupHeader}>
              <Text style={styles.popupTitle} maxFontSizeMultiplier={1.2}>
                Thông báo
              </Text>
              <View style={styles.popupHeaderActions}>
                {unreadCount > 0 && (
                  <TouchableOpacity
                    onPress={handleMarkAllRead}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text
                      style={styles.markAllText}
                      maxFontSizeMultiplier={1.2}
                    >
                      Đọc tất cả
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={toggleNotificationModal}
                  style={styles.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="close"
                    size={r.ms(18)}
                    color={theme.colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {notifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name="notifications-off-outline"
                    size={r.ms(26)}
                    color={theme.colors.primary}
                  />
                </View>
                <Text style={styles.emptyText} maxFontSizeMultiplier={1.3}>
                  Chưa có thông báo
                </Text>
              </View>
            ) : (
              <FlatList
                data={notifications}
                keyExtractor={(item) => item._id}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const isRead = readNotificationIds.includes(item._id);
                  return (
                    <TouchableOpacity
                      style={[
                        styles.notificationItem,
                        !isRead && styles.unreadNotificationItem,
                      ]}
                      onPress={() => handleNotificationPress(item)}
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          styles.notificationIcon,
                          isRead && styles.notificationIconRead,
                        ]}
                      >
                        <Ionicons
                          name="receipt-outline"
                          size={r.ms(17)}
                          color={
                            isRead
                              ? theme.colors.textMuted
                              : theme.colors.primary
                          }
                        />
                      </View>
                      <View style={styles.notificationBody}>
                        <Text
                          style={[
                            styles.notificationTitle,
                            isRead && styles.notificationTitleRead,
                          ]}
                          numberOfLines={2}
                          maxFontSizeMultiplier={1.3}
                        >
                          {item.title}
                        </Text>
                        <Text
                          style={styles.notificationDate}
                          maxFontSizeMultiplier={1.3}
                        >
                          {new Date(item.createdAt).toLocaleString("vi-VN")}
                        </Text>
                      </View>
                      {!isRead && <View style={styles.unreadDot} />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

function InfoRow({
  icon,
  text,
  styles,
  size,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  text: string;
  styles: ReturnType<typeof createStyles>;
  size: number;
}) {
  return (
    <View style={styles.employeeInfoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={size} color={theme.colors.primary} />
      </View>
      <Text style={styles.employeeInfoText} maxFontSizeMultiplier={1.3}>
        {text}
      </Text>
    </View>
  );
}

const createStyles = (
  r: ReturnType<typeof useResponsive>,
  insets: { top: number; left: number; right: number },
  headerHeight: number,
) => {
  const BOX = r.ms(40);

  return StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingTop: insets.top + r.ms(8),
      paddingBottom: r.ms(10),
      paddingLeft: insets.left + r.ms(16),
      paddingRight: insets.right + r.ms(16),
      backgroundColor: theme.colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    // Hai bên cùng bề rộng để tiêu đề luôn nằm chính giữa
    sideSlot: {
      width: BOX + r.ms(8),
      flexDirection: "row",
      alignItems: "center",
    },
    sideSlotRight: { justifyContent: "flex-end" },
    avatarButton: {
      width: BOX,
      height: BOX,
      borderRadius: theme.radius.pill,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.primarySoft,
      borderWidth: 2,
      borderColor: theme.colors.primaryBorder,
    },
    avatar: {
      width: "100%",
      height: "100%",
      backgroundColor: theme.colors.surfaceMuted,
    },
    avatarFallback: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.primarySoft,
    },
    avatarInitials: {
      color: theme.colors.primary,
      fontSize: r.font(13),
      fontWeight: "800",
    },
    title: {
      flex: 1,
      textAlign: "center",
      fontSize: r.font(18),
      fontWeight: "800",
      letterSpacing: -0.2,
      color: theme.colors.text,
    },
    iconButton: {
      width: BOX,
      height: BOX,
      alignItems: "center",
      justifyContent: "center",
    },
    bellButton: {
      width: BOX,
      height: BOX,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.primarySoft,
      borderRadius: theme.radius.pill,
    },
    badge: {
      position: "absolute",
      top: -3,
      right: -3,
      minWidth: r.ms(18),
      height: r.ms(18),
      borderRadius: r.ms(9),
      paddingHorizontal: 4,
      backgroundColor: theme.colors.primary,
      borderWidth: 2,
      borderColor: theme.colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(10),
      fontWeight: "800",
    },

    // Popup thông báo
    popupOverlay: {
      flex: 1,
      alignItems: "flex-end",
      backgroundColor: "rgba(24, 12, 12, 0.3)",
    },
    popupCard: {
      width: Math.min(380, r.width * 0.92),
      maxHeight: r.height * 0.7,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      padding: r.ms(16),
      marginTop: headerHeight + 6,
      marginRight: insets.right + r.ms(12),
      ...theme.shadow.card,
      shadowOpacity: 0.18,
      elevation: 10,
    },
    popupHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: r.ms(12),
    },
    popupHeaderActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(12),
    },
    popupTitle: {
      fontSize: r.font(17),
      fontWeight: "800",
      color: theme.colors.text,
    },
    markAllText: {
      color: theme.colors.primary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    closeButton: {
      width: r.ms(30),
      height: r.ms(30),
      borderRadius: theme.radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.surfaceMuted,
    },
    emptyBox: { alignItems: "center", paddingVertical: r.ms(24) },
    emptyIcon: {
      width: r.ms(56),
      height: r.ms(56),
      borderRadius: theme.radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.primarySoft,
      marginBottom: r.ms(10),
    },
    emptyText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(14),
      textAlign: "center",
    },
    notificationItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(10),
      paddingVertical: r.ms(10),
      paddingHorizontal: r.ms(10),
      borderRadius: theme.radius.md,
      marginBottom: 4,
    },
    unreadNotificationItem: { backgroundColor: theme.colors.primarySoft },
    notificationIcon: {
      width: r.ms(34),
      height: r.ms(34),
      borderRadius: theme.radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.surface,
    },
    notificationIconRead: { backgroundColor: theme.colors.surfaceMuted },
    notificationBody: { flex: 1 },
    notificationTitle: {
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "700",
    },
    notificationTitleRead: {
      fontWeight: "500",
      color: theme.colors.textSecondary,
    },
    notificationDate: {
      color: theme.colors.textMuted,
      fontSize: r.font(12),
      marginTop: 3,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.primary,
    },

    // Popup nhân viên
    employeeOverlay: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: r.ms(20),
      backgroundColor: theme.colors.overlay,
    },
    employeeCard: {
      width: "100%",
      maxWidth: 420,
      padding: r.ms(20),
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
      shadowOpacity: 0.18,
      elevation: 10,
    },
    employeeIdentity: {
      alignItems: "center",
      paddingVertical: r.ms(8),
      marginBottom: r.ms(12),
    },
    employeeAvatar: {
      width: r.ms(84),
      height: r.ms(84),
      marginBottom: r.ms(12),
      borderRadius: theme.radius.pill,
      borderWidth: 3,
      borderColor: theme.colors.primarySoft,
      backgroundColor: theme.colors.surfaceMuted,
    },
    employeeName: {
      color: theme.colors.text,
      fontSize: r.font(19),
      fontWeight: "800",
      textAlign: "center",
    },
    codePill: {
      marginTop: r.ms(8),
      paddingVertical: r.ms(4),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primarySoft,
    },
    codePillText: {
      color: theme.colors.primary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    employeeInfoRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(12),
      paddingVertical: r.ms(10),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    infoIcon: {
      width: r.ms(32),
      height: r.ms(32),
      borderRadius: theme.radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.primarySoft,
    },
    employeeInfoText: {
      flex: 1,
      color: theme.colors.text,
      fontSize: r.font(14),
    },
    logoutButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(8),
      minHeight: 48,
      marginTop: r.ms(16),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.dangerBg,
    },
    logoutText: {
      color: theme.colors.danger,
      fontSize: r.font(14),
      fontWeight: "700",
    },
  });
};
