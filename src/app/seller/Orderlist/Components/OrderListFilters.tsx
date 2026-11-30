import React from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { WebDateInput } from "@/src/components/common/WebDateInput";
import { useResponsive } from "@/src/hooks/useResponsive";
import { theme } from "@/src/styles/theme";
import { FilterChip } from "./FilterChip";
import type { OrderListStyles } from "../index";

type SourceFilter = "web" | "app";
type DatePickerTarget = "from" | "to" | null;

interface OrderListFiltersProps {
  styles: OrderListStyles;
  searchText: string;
  onSearchTextChange: (value: string) => void;
  fromDate: Date | null;
  toDate: Date | null;
  onFromDateChange: (value: Date | null) => void;
  onToDateChange: (value: Date | null) => void;
  datePickerTarget: DatePickerTarget;
  onDatePickerTargetChange: (target: DatePickerTarget) => void;
  onDateValueChange: (
    target: Exclude<DatePickerTarget, null>,
    date: Date,
  ) => void;
  sourceFilter: SourceFilter;
  onSourceFilterChange: (filter: SourceFilter) => void;
  appNewOrderCount: number;
  activeAdvancedFilterCount: number;
  isFilterModalVisible: boolean;
  onOpenFilterModal: () => void;
  filteredOrderCount: number;
  orderCount: number;
  formatDate: (date: Date | string) => string;
}

export function OrderListFilters({
  styles,
  searchText,
  onSearchTextChange,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  datePickerTarget,
  onDatePickerTargetChange,
  onDateValueChange,
  sourceFilter,
  onSourceFilterChange,
  appNewOrderCount,
  activeAdvancedFilterCount,
  isFilterModalVisible,
  onOpenFilterModal,
  filteredOrderCount,
  orderCount,
  formatDate,
}: OrderListFiltersProps) {
  const r = useResponsive();

  return (
    <View style={styles.filters}>
      <View style={styles.searchBox}>
        <Ionicons
          name="search-outline"
          size={r.ms(19)}
          color={theme.colors.textMuted}
        />
        <TextInput
          accessibilityLabel="Tìm đơn hàng"
          style={styles.searchInput}
          value={searchText}
          onChangeText={onSearchTextChange}
          placeholder="Mã đơn, mã khách hoặc tên khách"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
        />
        {searchText ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xóa tìm kiếm"
            onPress={() => onSearchTextChange("")}
          >
            <Ionicons
              name="close-circle"
              size={r.ms(19)}
              color={theme.colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.dateFilterRow}>
        <Pressable
          accessibilityRole="button"
          style={styles.dateFilterButton}
          onPress={() => onDatePickerTargetChange("from")}
        >
          <Ionicons
            name="calendar-outline"
            size={r.ms(17)}
            color={theme.colors.primary}
          />
          <Text style={styles.dateFilterText}>
            {fromDate ? `Từ ${formatDate(fromDate)}` : "Từ ngày"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.dateFilterButton}
          onPress={() => onDatePickerTargetChange("to")}
        >
          <Ionicons
            name="calendar-outline"
            size={r.ms(17)}
            color={theme.colors.primary}
          />
          <Text style={styles.dateFilterText}>
            {toDate ? `Đến ${formatDate(toDate)}` : "Đến ngày"}
          </Text>
        </Pressable>
        {fromDate || toDate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xóa lọc ngày"
            style={styles.clearDateButton}
            onPress={() => {
              onFromDateChange(null);
              onToDateChange(null);
            }}
          >
            <Ionicons
              name="close-circle"
              size={r.ms(20)}
              color={theme.colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>

      {Platform.OS === "web" && datePickerTarget ? (
        <View style={styles.webDateInput}>
          <WebDateInput
            value={
              (datePickerTarget === "from" ? fromDate : toDate) || new Date()
            }
            onChange={(date) => onDateValueChange(datePickerTarget, date)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng chọn ngày"
            onPress={() => onDatePickerTargetChange(null)}
          >
            <Ionicons
              name="close"
              size={r.ms(20)}
              color={theme.colors.textSecondary}
            />
          </Pressable>
        </View>
      ) : null}

      {Platform.OS !== "web" && datePickerTarget ? (
        <DateTimePicker
          value={
            (datePickerTarget === "from" ? fromDate : toDate) || new Date()
          }
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(_, date) => {
            if (date) onDateValueChange(datePickerTarget, date);
            else onDatePickerTargetChange(null);
          }}
        />
      ) : null}

      <View style={styles.sourceFilterRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sourceChipRow}
          style={styles.sourceChipScroll}
        >
          {(
            [
              ["web", "Đơn Web"],
              ["app", "Đơn App"],
            ] as const
          ).map(([key, label]) => (
            <FilterChip
              key={key}
              label={label}
              active={sourceFilter === key}
              onPress={() => onSourceFilterChange(key)}
              styles={styles}
              badgeCount={key === "app" ? appNewOrderCount : undefined}
            />
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            activeAdvancedFilterCount
              ? `Bộ lọc, ${activeAdvancedFilterCount} mục đang áp dụng`
              : "Mở bộ lọc"
          }
          accessibilityState={{
            expanded: isFilterModalVisible,
            selected: activeAdvancedFilterCount > 0,
          }}
          style={[
            styles.filterButton,
            activeAdvancedFilterCount > 0 && styles.filterButtonActive,
          ]}
          onPress={onOpenFilterModal}
        >
          <Ionicons
            name="options-outline"
            size={r.ms(17)}
            color={theme.colors.primary}
          />
          <Text style={styles.filterButtonText}>
            Lọc
            {activeAdvancedFilterCount ? ` (${activeAdvancedFilterCount})` : ""}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.resultCount}>
        Hiển thị {filteredOrderCount} / {orderCount} đơn hàng
      </Text>
    </View>
  );
}
