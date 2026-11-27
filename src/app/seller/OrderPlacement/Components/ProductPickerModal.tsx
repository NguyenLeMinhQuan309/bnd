import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { formatPrice } from "@/src/utils/formatting";
import { Product } from "@/src/types";
import { useResponsive } from "@/src/hooks/useResponsive";
import { theme } from "@/src/styles/theme";
import type { OrderPlacementStyles } from "../index";

interface ProductPickerModalProps {
  visible: boolean;
  products: Product[];
  columns: number;
  isLoading: boolean;
  error: string | null;
  searchText: string;
  selectedProduct: Product | null;
  selectedQuantity: number;
  styles: OrderPlacementStyles;
  getProductPrice: (product: Product) => number;
  onClose: () => void;
  onSearchTextChange: (value: string) => void;
  onSelectProduct: (product: Product) => void;
  onSelectedQuantityChange: (value: (quantity: number) => number) => void;
  onAddProduct: (product: Product, quantity: number) => void;
}

export function ProductPickerModal({
  visible,
  products,
  columns,
  isLoading,
  error,
  searchText,
  selectedProduct,
  selectedQuantity,
  styles,
  getProductPrice,
  onClose,
  onSearchTextChange,
  onSelectProduct,
  onSelectedQuantityChange,
  onAddProduct,
}: ProductPickerModalProps) {
  const r = useResponsive();

  const renderProduct = ({ item }: { item: Product }) => {
    const price = getProductPrice(item);
    // const unavailable = item.inStock === false || item.stock <= 0;
    const unavailable = false;

    return (
      <View style={styles.productCard}>
        <View style={styles.productInfo}>
          <Text style={styles.productName} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.productCode}>Mã: {item.id}</Text>
          <Text style={styles.productPrice}>{formatPrice(price)}</Text>
          <Text
            style={[
              styles.stockText,
              unavailable && styles.stockTextUnavailable,
            ]}
          >
            {unavailable
              ? "Hết hàng"
              : `Còn ${item.stock} ${item.unit || "đơn vị"}`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Chọn ${item.name}`}
          style={[
            styles.addButton,
            unavailable && styles.addButtonDisabled,
            selectedProduct?._id === item._id && styles.addButtonSelected,
          ]}
          onPress={() => onSelectProduct(item)}
          disabled={unavailable}
        >
          <Ionicons
            name={selectedProduct?._id === item._id ? "checkmark" : "add"}
            size={r.ms(20)}
            color={
              unavailable ? theme.colors.textMuted : theme.colors.onPrimary
            }
          />
          <Text
            style={[
              styles.addButtonText,
              unavailable && styles.addButtonTextDisabled,
            ]}
          >
            {selectedProduct?._id === item._id ? "Đã chọn" : "Chọn"}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.productModalOverlay}>
        <View style={styles.productModal}>
          <View style={styles.productModalHeader}>
            <View style={styles.productModalHeading}>
              <Text style={styles.sectionTitle}>Danh sách sản phẩm</Text>
              <Text style={styles.sectionSubtitle}>
                {products.length} sản phẩm
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng danh sách sản phẩm"
              style={styles.modalCloseButton}
              onPress={onClose}
            >
              <Ionicons
                name="close"
                size={r.ms(21)}
                color={theme.colors.textSecondary}
              />
            </Pressable>
          </View>

          <View style={styles.searchBox}>
            <Ionicons
              name="search-outline"
              size={r.ms(19)}
              color={theme.colors.textMuted}
            />
            <TextInput
              accessibilityLabel="Tìm sản phẩm"
              style={styles.searchInput}
              value={searchText}
              onChangeText={onSearchTextChange}
              placeholder="Tìm theo tên, mã, danh mục hoặc giá"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
            />
            {searchText ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa nội dung tìm kiếm"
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
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {selectedProduct ? (
            <View style={styles.selectedProductCard}>
              <View style={styles.selectedProductInfo}>
                <Text style={styles.fieldLabel}>Sản phẩm đã chọn</Text>
                <Text style={styles.selectedProductName}>
                  {selectedProduct.name}
                </Text>
                <Text style={styles.customerMeta}>
                  {formatPrice(getProductPrice(selectedProduct))} /{" "}
                  {selectedProduct.unit || "đơn vị"} · Còn{" "}
                  {selectedProduct.stock}
                </Text>
              </View>
              <View style={styles.selectedProductActions}>
                <View style={styles.quantityControls}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Giảm số lượng sản phẩm"
                    style={styles.quantityButton}
                    onPress={() =>
                      onSelectedQuantityChange((quantity) =>
                        Math.max(1, quantity - 1),
                      )
                    }
                  >
                    <Ionicons
                      name="remove"
                      size={r.ms(16)}
                      color={theme.colors.text}
                    />
                  </Pressable>
                  <TextInput
                    accessibilityLabel="Số lượng cần thêm"
                    style={styles.selectedQuantityInput}
                    value={String(selectedQuantity)}
                    keyboardType="number-pad"
                    onChangeText={(value) => {
                      const quantity = Number(value.replace(/\D/g, ""));
                      onSelectedQuantityChange(() => quantity || 1);
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Tăng số lượng sản phẩm"
                    style={styles.quantityButton}
                    onPress={() =>
                      onSelectedQuantityChange((quantity) => quantity + 1)
                    }
                  >
                    <Ionicons
                      name="add"
                      size={r.ms(16)}
                      color={theme.colors.text}
                    />
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={styles.addButton}
                  onPress={() =>
                    onAddProduct(selectedProduct, selectedQuantity)
                  }
                >
                  <Ionicons
                    name="add"
                    size={r.ms(18)}
                    color={theme.colors.onPrimary}
                  />
                  <Text style={styles.addButtonText}>Thêm vào đơn</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <FlatList
            key={`seller-picker-${columns}`}
            style={styles.productModalList}
            data={products}
            numColumns={columns}
            columnWrapperStyle={columns > 1 ? styles.productColumns : undefined}
            keyExtractor={(item) => item._id}
            renderItem={renderProduct}
            ListEmptyComponent={
              isLoading ? (
                <ActivityIndicator
                  style={styles.loadingIndicator}
                  size="large"
                  color={theme.colors.primary}
                />
              ) : (
                <View style={styles.emptyProducts}>
                  <Ionicons
                    name="search-outline"
                    size={r.ms(28)}
                    color={theme.colors.textMuted}
                  />
                  <Text style={styles.emptyProductsText}>
                    {searchText
                      ? "Không tìm thấy sản phẩm phù hợp."
                      : "Chưa có sản phẩm khả dụng."}
                  </Text>
                </View>
              )
            }
            contentContainerStyle={styles.productModalListContent}
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            windowSize={7}
          />
        </View>
      </View>
    </Modal>
  );
}
