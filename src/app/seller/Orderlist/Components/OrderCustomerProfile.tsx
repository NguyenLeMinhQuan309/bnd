import React, { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { getCustomerImageUrl } from "@/src/services/imageService";
import { useResponsive } from "@/src/hooks/useResponsive";
import { theme } from "@/src/styles/theme";

interface OrderCustomerProfileProps {
  code: string;
  name: string;
  isVip: boolean;
}

export function OrderCustomerProfile({
  code,
  name,
  isVip,
}: OrderCustomerProfileProps) {
  const r = useResponsive();
  const [imageFailed, setImageFailed] = useState(false);
  const styles = useMemo(() => createStyles(r), [r]);

  return (
    <View style={styles.container}>
      <View style={styles.avatar}>
        {imageFailed ? (
          <Ionicons
            name="person"
            size={r.ms(28)}
            color={theme.colors.primary}
          />
        ) : (
          <Image
            source={{ uri: getCustomerImageUrl(code) }}
            style={styles.avatarImage}
            resizeMode="cover"
            accessibilityLabel={`Ảnh khách hàng ${name}`}
            onError={() => setImageFailed(true)}
          />
        )}
      </View>
      <View style={styles.identity}>
        <Text style={styles.name}>{name || "Khách hàng"}</Text>
        <View style={styles.metadata}>
          <View style={styles.codeBadge}>
            <Ionicons
              name="person-outline"
              size={r.ms(13)}
              color={theme.colors.textSecondary}
            />
            <Text style={styles.codeText}>{code || "Chưa có mã"}</Text>
          </View>
          {isVip ? (
            <View style={styles.vipBadge}>
              <Text style={styles.vipText}>VIP</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const createStyles = (r: ReturnType<typeof useResponsive>) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(14),
      paddingBottom: r.ms(14),
      marginBottom: r.ms(8),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    avatar: {
      width: r.ms(68),
      height: r.ms(68),
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      borderRadius: theme.radius.pill,
      borderWidth: 2,
      borderColor: theme.colors.primaryBorder,
      backgroundColor: theme.colors.primarySoft,
    },
    avatarImage: {
      width: "100%",
      height: "100%",
    },
    identity: {
      flex: 1,
      gap: r.ms(6),
    },
    name: {
      color: theme.colors.text,
      fontSize: r.font(16),
      fontWeight: "800",
    },
    metadata: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: r.ms(7),
    },
    codeBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(5),
      paddingHorizontal: r.ms(9),
      paddingVertical: r.ms(5),
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    codeText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    vipBadge: {
      paddingHorizontal: r.ms(9),
      paddingVertical: r.ms(5),
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primarySoft,
    },
    vipText: {
      color: theme.colors.primary,
      fontSize: r.font(11),
      fontWeight: "800",
    },
  });
