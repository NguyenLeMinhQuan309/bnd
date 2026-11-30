import React from "react";
import { Pressable, Text } from "react-native";

import type { OrderListStyles } from "../index";

interface FilterChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
  styles: OrderListStyles;
  badgeCount?: number;
}

export function FilterChip({
  label,
  active,
  onPress,
  styles,
  badgeCount,
}: FilterChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        badgeCount ? `${label}, ${badgeCount} đơn mới` : label
      }
      accessibilityState={{ selected: active }}
      style={[
        styles.filterChip,
        badgeCount !== undefined && styles.filterChipWithBadge,
        active && styles.filterChipActive,
      ]}
      onPress={onPress}
    >
      <Text
        style={[styles.filterChipText, active && styles.filterChipTextActive]}
      >
        {label}
      </Text>
      {badgeCount ? (
        <Text style={styles.filterChipBadge}>{badgeCount}</Text>
      ) : null}
    </Pressable>
  );
}
