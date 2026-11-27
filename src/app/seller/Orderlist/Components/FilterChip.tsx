import React from "react";
import { Pressable, Text } from "react-native";

import type { OrderListStyles } from "../index";

interface FilterChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
  styles: OrderListStyles;
}

export function FilterChip({
  label,
  active,
  onPress,
  styles,
}: FilterChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.filterChip, active && styles.filterChipActive]}
      onPress={onPress}
    >
      <Text
        style={[styles.filterChipText, active && styles.filterChipTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
