import React, { useMemo } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { CustomerData } from "@/src/services/barcodeService";
import { useResponsive } from "@/src/hooks/useResponsive";
import { theme } from "@/src/styles/theme";
import { getCustomerImageUrl } from "@/src/services/imageService";

interface CustomerInfoSectionProps {
  customerCode: string;
  customer: CustomerData | null;
  customerIsSelected: boolean;
  customerError: string | null;
  customerLevel2Name: string;
  isLookingUpCustomer: boolean;
  onCustomerCodeChange: (value: string) => void;
  onCustomerLevel2NameChange: (value: string) => void;
  onLookupCustomer: () => void;
  onScanCustomer: () => void;
}

export function CustomerInfoSection({
  customerCode,
  customer,
  customerIsSelected,
  customerError,
  customerLevel2Name,
  isLookingUpCustomer,
  onCustomerCodeChange,
  onCustomerLevel2NameChange,
  onLookupCustomer,
  onScanCustomer,
}: CustomerInfoSectionProps) {
  const r = useResponsive();
  const styles = useMemo(() => createStyles(r), [r]);

  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionIcon}>
          <Ionicons
            name="person-outline"
            size={r.ms(18)}
            color={theme.colors.primary}
          />
        </View>
        <View style={styles.sectionHeadingText}>
          <Text style={styles.sectionTitle}>Thông tin khách hàng</Text>
          <Text style={styles.sectionSubtitle}>
            Nhập mã khách hoặc quét mã vạch
          </Text>
        </View>
      </View>

      <View style={styles.customerLookupRow}>
        <TextInput
          accessibilityLabel="Mã khách hàng"
          style={styles.customerInput}
          value={customerCode}
          onChangeText={onCustomerCodeChange}
          placeholder="Nhập mã khách hàng"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={onLookupCustomer}
          editable={!isLookingUpCustomer}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quét mã khách hàng"
          style={styles.scanButton}
          onPress={onScanCustomer}
          disabled={isLookingUpCustomer}
        >
          <Ionicons
            name="scan-outline"
            size={r.ms(21)}
            color={theme.colors.primary}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.lookupButton}
          onPress={onLookupCustomer}
          disabled={isLookingUpCustomer}
        >
          {isLookingUpCustomer ? (
            <ActivityIndicator color={theme.colors.onPrimary} />
          ) : (
            <Text style={styles.lookupButtonText}>Tìm</Text>
          )}
        </Pressable>
      </View>

      {customerError ? (
        <Text style={styles.errorText}>{customerError}</Text>
      ) : null}
      {customer && customerIsSelected ? (
        <View style={styles.customerResult}>
          <View style={styles.customerAvatar}>
            <Image
              source={{ uri: getCustomerImageUrl(customer.code) }}
              style={styles.customerAvatarImage}
              resizeMode="cover"
              accessibilityLabel={`Ảnh khách hàng ${customer.name}`}
            />
          </View>
          <View style={styles.customerDetails}>
            <Text style={styles.customerName}>{customer.name}</Text>
            <Text style={styles.customerMeta}>
              Mã {customer.code}
              {customer.address ? ` · ${customer.address}` : ""}
            </Text>
            {customer.isVip ? (
              <Text style={styles.vipTag}>Khách hàng VIP</Text>
            ) : null}
          </View>
          <Ionicons
            name="checkmark-circle"
            size={r.ms(22)}
            color={theme.colors.success}
          />
        </View>
      ) : null}
      {customer && customerIsSelected ? (
        <View style={styles.formField}>
          <Text style={styles.fieldLabel}>Khách hàng cấp 2</Text>
          <TextInput
            accessibilityLabel="Khách hàng cấp 2"
            style={styles.formInput}
            value={customerLevel2Name}
            onChangeText={onCustomerLevel2NameChange}
            placeholder="Tên khách hàng cấp 2 (không bắt buộc)"
            placeholderTextColor={theme.colors.textMuted}
          />
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (r: ReturnType<typeof useResponsive>) =>
  StyleSheet.create({
    sectionCard: {
      padding: r.ms(16),
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      ...theme.shadow.card,
    },
    sectionHeading: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: r.ms(14),
    },
    sectionIcon: {
      width: r.ms(38),
      height: r.ms(38),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primarySoft,
      marginRight: r.ms(10),
    },
    sectionHeadingText: {
      flex: 1,
    },
    sectionTitle: {
      color: theme.colors.text,
      fontSize: r.font(16),
      fontWeight: "800",
    },
    sectionSubtitle: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      marginTop: r.ms(3),
    },
    customerLookupRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
    },
    customerInput: {
      flex: 1,
      minWidth: 0,
      minHeight: r.ms(46),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.background,
      color: theme.colors.text,
      fontSize: r.font(14),
    },
    scanButton: {
      width: r.ms(46),
      height: r.ms(46),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
      backgroundColor: theme.colors.primarySoft,
    },
    lookupButton: {
      minWidth: r.ms(58),
      height: r.ms(46),
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: r.ms(14),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    lookupButtonText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(14),
      fontWeight: "800",
    },
    errorText: {
      color: theme.colors.danger,
      fontSize: r.font(12),
      marginTop: r.ms(8),
    },
    customerResult: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: r.ms(12),
      padding: r.ms(12),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primarySoft,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
    },
    customerAvatar: {
      width: r.ms(80),
      height: r.ms(80),
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.surface,
      marginRight: r.ms(10),
    },
    customerAvatarImage: {
      width: "100%",
      height: "100%",
    },
    customerDetails: {
      flex: 1,
    },
    customerName: {
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "800",
    },
    customerMeta: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      marginTop: r.ms(2),
    },
    vipTag: {
      alignSelf: "flex-start",
      color: "#8A5B00",
      fontSize: r.font(11),
      fontWeight: "800",
      marginTop: r.ms(4),
    },
    formField: {
      marginTop: r.ms(12),
    },
    fieldLabel: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
      marginBottom: r.ms(6),
    },
    formInput: {
      minHeight: r.ms(44),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.background,
      color: theme.colors.text,
      fontSize: r.font(14),
    },
  });
