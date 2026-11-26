import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Alert,
  Easing,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { BarcodeScanner } from "@/src/components/common/BarcodeScanner";
import { Header } from "@/src/components/common/Header";
import { WebDateInput } from "@/src/components/common/WebDateInput";
import { useAuth } from "@/src/hooks/useAuth";
import { useProducts } from "@/src/hooks/useProducts";
import {
  CustomerCodeNotFoundError,
  CustomerData,
  barcodeService,
} from "@/src/services/barcodeService";
import { orderService } from "@/src/services/orderService";
import { Product } from "@/src/types";
import { formatPrice } from "@/src/utils/formatting";
import { useResponsive } from "@/src/hooks/useResponsive";
import { theme } from "@/src/styles/theme";

type SellerCartItem = {
  product: Product;
  quantity: number;
  unitPrice: number;
};

const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();

const getProductPrice = (product: Product): number => {
  let latestPrice: number | undefined;
  let latestDate = -Infinity;

  for (const priceEntry of product.prices || []) {
    if (typeof priceEntry.price !== "number") continue;

    const parsedDate = priceEntry.date
      ? new Date(priceEntry.date).getTime()
      : 0;
    const priceDate = Number.isFinite(parsedDate) ? parsedDate : 0;
    if (latestPrice === undefined || priceDate > latestDate) {
      latestPrice = priceEntry.price;
      latestDate = priceDate;
    }
  }

  return latestPrice ?? product.originalPrice ?? 0;
};

export default function SellerScreen() {
  const r = useResponsive();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { products, isLoading, error, fetchProducts } = useProducts();
  const columns = r.width >= 900 ? 2 : 1;
  const styles = useMemo(
    () => createStyles(r, insets, columns),
    [r, insets, columns],
  );

  const [customerCode, setCustomerCode] = useState("");
  const [customer, setCustomer] = useState<CustomerData | null>(null);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [isLookingUpCustomer, setIsLookingUpCustomer] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [showSellerMenu, setShowSellerMenu] = useState(false);
  const [sellerMenuProgress] = useState(() => new Animated.Value(0));
  const sellerMenuWidth = Math.min(r.width * 0.84, 360);
  const sellerMenuTranslateX = sellerMenuProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-sellerMenuWidth, 0],
  });
  const [searchText, setSearchText] = useState("");
  const [cart, setCart] = useState<SellerCartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [orderId, setOrderId] = useState("");
  const [issuedByCode, setIssuedByCode] = useState("");
  const [issuedByName, setIssuedByName] = useState("");
  const [issuerLookupMessage, setIssuerLookupMessage] = useState<string | null>(
    null,
  );
  const [issuerLookupIsError, setIssuerLookupIsError] = useState(false);
  const [isLookingUpIssuer, setIsLookingUpIssuer] = useState(false);
  const [customerLevel2Name, setCustomerLevel2Name] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "Tiền mặt" | "Chuyển khoản" | ""
  >("Tiền mặt");
  const [customerPaidInput, setCustomerPaidInput] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date());
  const [showPaymentDatePicker, setShowPaymentDatePicker] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(new Date());
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    if (!showSellerMenu) return;

    sellerMenuProgress.setValue(0);
    Animated.timing(sellerMenuProgress, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    return () => sellerMenuProgress.stopAnimation();
  }, [showSellerMenu, sellerMenuProgress]);

  const closeSellerMenu = useCallback(() => {
    Animated.timing(sellerMenuProgress, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setShowSellerMenu(false);
    });
  }, [sellerMenuProgress]);

  const lookupCustomer = useCallback(
    async (code: string) => {
      const normalizedCode = code.trim();
      if (!normalizedCode) {
        setCustomerError("Vui lòng nhập hoặc quét mã khách hàng.");
        setCustomer(null);
        setCart([]);
        setCustomerLevel2Name("");
        return;
      }

      setIsLookingUpCustomer(true);
      setCustomerError(null);
      try {
        const result = await barcodeService.getCustomerForOrder(
          normalizedCode.toUpperCase(),
        );
        if (result.nghiviec) {
          setCustomerError("Khách hàng này đã nghỉ việc.");
          setCustomer(null);
          setCart([]);
          setCustomerLevel2Name("");
          return;
        }

        if (customer && customer.code !== result.code) {
          setCart([]);
        }
        setCustomer(result);
        setCustomerCode(result.code);
        setCustomerLevel2Name(result.customerLevel2Name || "");
      } catch (lookupError) {
        setCustomer(null);
        setCart([]);
        setCustomerLevel2Name("");
        setCustomerError(
          lookupError instanceof Error
            ? lookupError.message
            : "Không thể tìm khách hàng. Vui lòng thử lại.",
        );
      } finally {
        setIsLookingUpCustomer(false);
      }
    },
    [customer],
  );

  const lookupIssuer = useCallback(async () => {
    const code = issuedByCode.trim().toUpperCase();
    if (!code) return;

    setIsLookingUpIssuer(true);
    setIssuerLookupMessage(null);
    setIssuerLookupIsError(false);
    try {
      const issuer = await barcodeService.getCustomerByBarcode(code);
      setIssuedByCode(code);
      setIssuedByName(issuer.name || "");
      setIssuerLookupMessage("Đã tìm thấy mã khách hàng.");
    } catch (lookupError) {
      setIssuedByName("");
      setIssuerLookupIsError(
        !(lookupError instanceof CustomerCodeNotFoundError),
      );
      setIssuerLookupMessage(
        lookupError instanceof CustomerCodeNotFoundError
          ? "Không tìm thấy mã; bạn có thể nhập tên thủ công."
          : lookupError instanceof Error
            ? lookupError.message
            : "Không thể tra cứu mã người xuất hóa đơn.",
      );
    } finally {
      setIsLookingUpIssuer(false);
    }
  }, [issuedByCode]);

  const filteredProducts = useMemo(() => {
    const keyword = normalizeText(searchText);
    if (!keyword) return products;

    return products.filter((product) => {
      const latestPrice = getProductPrice(product);
      return normalizeText(
        `${product.name} ${product.id} ${product.categoryid?.name || ""} ${latestPrice}`,
      ).includes(keyword);
    });
  }, [products, searchText]);

  const totalQuantity = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );
  const customerIsSelected =
    customer?.code.toUpperCase() === customerCode.trim().toUpperCase();
  const orderTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [cart],
  );
  const customerPaid = Number(customerPaidInput.replace(/\D/g, "")) || 0;
  const refund = Math.max(0, customerPaid - orderTotal);

  const addProduct = useCallback(
    (product: Product, quantity = 1) => {
      const unitPrice = getProductPrice(product);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        Alert.alert("Số lượng không hợp lệ", "Nhập số lượng nguyên lớn hơn 0.");
        return;
      }
      if (!product.id) {
        Alert.alert("Không thể thêm", "Sản phẩm chưa có mã để tạo đơn.");
        return;
      }
      if (product.inStock === false || product.stock <= 0) {
        Alert.alert("Hết hàng", "Sản phẩm này hiện không còn hàng.");
        return;
      }
      if (unitPrice <= 0) {
        Alert.alert("Chưa có giá", "Sản phẩm chưa được cập nhật giá bán.");
        return;
      }

      const existingQuantity =
        cart.find((item) => item.product._id === product._id)?.quantity || 0;
      if (existingQuantity + quantity > product.stock) {
        Alert.alert("Vượt tồn kho", "Số lượng đã đạt mức tồn kho hiện tại.");
        return;
      }

      setCart((currentCart) => {
        const existing = currentCart.some(
          (item) => item.product._id === product._id,
        );
        return existing
          ? currentCart.map((item) =>
              item.product._id === product._id
                ? { ...item, quantity: item.quantity + quantity }
                : item,
            )
          : [...currentCart, { product, quantity, unitPrice }];
      });
      setSelectedProduct(null);
      setSelectedQuantity(1);
    },
    [cart],
  );

  const updateQuantity = useCallback(
    (productId: string, change: number) => {
      const currentItem = cart.find((item) => item.product._id === productId);
      if (
        currentItem &&
        change > 0 &&
        currentItem.product.stock > 0 &&
        currentItem.quantity + change > currentItem.product.stock
      ) {
        Alert.alert("Vượt tồn kho", "Số lượng đã đạt mức tồn kho hiện tại.");
        return;
      }

      setCart((currentCart) =>
        currentCart.flatMap((item) => {
          if (item.product._id !== productId) return [item];
          const nextQuantity = item.quantity + change;
          if (nextQuantity <= 0) return [];
          return [{ ...item, quantity: nextQuantity }];
        }),
      );
    },
    [cart],
  );

  const placeOrder = useCallback(
    async (paymentStatus: "pending" | "completed") => {
      if (isSubmitting) return;
      if (!customer || !customerIsSelected) {
        Alert.alert(
          "Thiếu khách hàng",
          "Hãy tìm hoặc quét mã khách hàng trước.",
        );
        return;
      }
      if (cart.length === 0) {
        Alert.alert(
          "Chưa có sản phẩm",
          "Hãy thêm ít nhất một sản phẩm vào đơn.",
        );
        return;
      }
      if (paymentStatus === "completed" && customerPaid < orderTotal) {
        Alert.alert(
          "Thiếu tiền thanh toán",
          "Tiền khách đưa phải bằng hoặc lớn hơn tổng đơn hàng.",
        );
        return;
      }

      setIsSubmitting(true);
      try {
        const order = await orderService.createOrder({
          orderId: orderId.trim() || undefined,
          customerCode: customer.code,
          customerName: customer.name,
          customerLevel2Name: customerLevel2Name.trim() || undefined,
          issuedByCode: issuedByCode.trim(),
          issuedByName: issuedByName.trim(),
          accountId: user?._id,
          orderDate:
            paymentStatus === "pending"
              ? paymentDate.toISOString()
              : new Date().toISOString(),
          isVip: customer.isVip || false,
          items: cart.map(({ product, quantity, unitPrice }) => {
            const latestPriceDate = product.prices?.reduce(
              (latest, entry) =>
                new Date(entry.date || 0) > new Date(latest?.date || 0)
                  ? entry
                  : latest,
              product.prices[0],
            )?.date;

            return {
              id: product._id,
              productId: product.id,
              productName: product.name,
              specifications: product.specifications || "",
              description: product.description || "",
              unit: product.unit,
              quantity,
              unitPrice,
              priceDate: latestPriceDate
                ? new Date(latestPriceDate).toISOString()
                : undefined,
              totalPrice: unitPrice * quantity,
            };
          }),
          total: orderTotal,
          paymentMethod: paymentMethod || "",
          paymentStatus,
          deliveryStatus: "completed",
          deliveryDate: deliveryDate.toISOString(),
          paymentDate:
            paymentStatus === "completed"
              ? paymentDate.toISOString()
              : undefined,
          customerPay: paymentStatus === "completed" ? customerPaid : 0,
          refund: paymentStatus === "completed" ? refund : 0,
          notes: notes.trim() || undefined,
        });

        setCart([]);
        setCustomer(null);
        setCustomerCode("");
        setOrderId("");
        setIssuedByCode("");
        setIssuedByName("");
        setIssuerLookupMessage(null);
        setIssuerLookupIsError(false);
        setCustomerLevel2Name("");
        setCustomerPaidInput("");
        setNotes("");
        setPaymentMethod("Tiền mặt");
        setPaymentDate(new Date());
        setDeliveryDate(new Date());
        setSelectedProduct(null);
        setSelectedQuantity(1);
        Alert.alert(
          "Tạo đơn thành công",
          `Mã đơn: #${order.orderId}\nTổng tiền: ${formatPrice(order.total)}`,
        );
      } catch (submitError) {
        Alert.alert(
          "Tạo đơn thất bại",
          submitError instanceof Error
            ? submitError.message
            : "Có lỗi xảy ra, vui lòng thử lại.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      cart,
      customer,
      customerIsSelected,
      customerLevel2Name,
      customerPaid,
      deliveryDate,
      issuedByCode,
      issuedByName,
      isSubmitting,
      notes,
      orderId,
      orderTotal,
      paymentDate,
      paymentMethod,
      refund,
      user,
    ],
  );

  const handleLogout = useCallback(async () => {
    await logout();
    router.replace("/bhnd/(auth)/login");
  }, [logout, router]);

  const listHeader = (
    <View style={styles.listHeader}>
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
            onChangeText={(value) => {
              const nextCode = value.toUpperCase();
              setCustomerCode(nextCode);
              setCustomerError(null);
              if (customer && nextCode.trim() !== customer.code.toUpperCase()) {
                setCustomer(null);
                setCart([]);
                setCustomerLevel2Name("");
              }
            }}
            placeholder="Nhập mã khách hàng"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => void lookupCustomer(customerCode)}
            editable={!isLookingUpCustomer}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quét mã khách hàng"
            style={styles.scanButton}
            onPress={() => setShowScanner(true)}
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
            onPress={() => void lookupCustomer(customerCode)}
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
              <Ionicons
                name="person"
                size={r.ms(18)}
                color={theme.colors.primary}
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
              onChangeText={setCustomerLevel2Name}
              placeholder="Tên khách hàng cấp 2 (không bắt buộc)"
              placeholderTextColor={theme.colors.textMuted}
            />
          </View>
        ) : null}
      </View>
    </View>
  );

  const listFooter = (
    <View style={styles.orderCard}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionIcon}>
          <Ionicons
            name="receipt-outline"
            size={r.ms(18)}
            color={theme.colors.primary}
          />
        </View>
        <View style={styles.sectionHeadingText}>
          <Text style={styles.sectionTitle}>Đơn hàng</Text>
          <Text style={styles.sectionSubtitle}>
            {totalQuantity} sản phẩm · {cart.length} mặt hàng
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm sản phẩm vào đơn"
          style={styles.addProductButton}
          onPress={() => setShowProductPicker(true)}
        >
          <Ionicons name="add" size={r.ms(18)} color={theme.colors.onPrimary} />
          <Text style={styles.addProductButtonText}>Thêm sản phẩm</Text>
        </Pressable>
      </View>

      {cart.length === 0 ? (
        <View style={styles.emptyCart}>
          <Ionicons
            name="cart-outline"
            size={r.ms(24)}
            color={theme.colors.textMuted}
          />
          <Text style={styles.emptyCartText}>
            Đơn hàng chưa có sản phẩm. Nhấn “Thêm sản phẩm” để bắt đầu.
          </Text>
        </View>
      ) : (
        cart.map((item) => (
          <View key={item.product._id} style={styles.cartRow}>
            <View style={styles.cartProduct}>
              <Text style={styles.cartProductName} numberOfLines={2}>
                {item.product.name}
              </Text>
              <Text style={styles.cartUnitPrice}>
                {formatPrice(item.unitPrice)} / {item.product.unit || "đơn vị"}
              </Text>
            </View>
            <View style={styles.quantityControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Giảm ${item.product.name}`}
                style={styles.quantityButton}
                onPress={() => updateQuantity(item.product._id, -1)}
              >
                <Ionicons
                  name="remove"
                  size={r.ms(16)}
                  color={theme.colors.text}
                />
              </Pressable>
              <Text style={styles.quantityText}>{item.quantity}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Tăng ${item.product.name}`}
                style={styles.quantityButton}
                onPress={() => updateQuantity(item.product._id, 1)}
              >
                <Ionicons
                  name="add"
                  size={r.ms(16)}
                  color={theme.colors.text}
                />
              </Pressable>
            </View>
            <Text style={styles.cartLineTotal}>
              {formatPrice(item.quantity * item.unitPrice)}
            </Text>
          </View>
        ))
      )}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Tổng cộng</Text>
        <Text style={styles.totalValue}>{formatPrice(orderTotal)}</Text>
      </View>

      <View style={styles.paymentSection}>
        <Text style={styles.sectionTitle}>Thông tin thanh toán</Text>

        <View style={styles.issuerCard}>
          <View style={styles.issuerField}>
            <Text style={styles.fieldLabel}>Mã người xuất hóa đơn</Text>
            <View style={styles.issuerCodeRow}>
              <TextInput
                accessibilityLabel="Mã người xuất hóa đơn"
                style={styles.issuerCodeInput}
                value={issuedByCode}
                onChangeText={(value) => {
                  setIssuedByCode(value.toUpperCase());
                  setIssuedByName("");
                  setIssuerLookupMessage(null);
                  setIssuerLookupIsError(false);
                }}
                onSubmitEditing={() => void lookupIssuer()}
                placeholder="Nhập mã (không bắt buộc)"
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="search"
                editable={!isLookingUpIssuer}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tra cứu mã người xuất hóa đơn"
                style={styles.issuerLookupButton}
                onPress={() => void lookupIssuer()}
                disabled={isLookingUpIssuer || !issuedByCode.trim()}
              >
                {isLookingUpIssuer ? (
                  <ActivityIndicator color={theme.colors.primary} />
                ) : (
                  <Ionicons
                    name="search-outline"
                    size={r.ms(19)}
                    color={theme.colors.primary}
                  />
                )}
              </Pressable>
            </View>
            {issuerLookupMessage ? (
              <Text
                style={[
                  styles.issuerLookupMessage,
                  issuerLookupIsError && styles.errorText,
                ]}
              >
                {issuerLookupMessage}
              </Text>
            ) : null}
          </View>
          <View style={styles.issuerField}>
            <Text style={styles.fieldLabel}>Tên người xuất hóa đơn</Text>
            <TextInput
              accessibilityLabel="Tên người xuất hóa đơn"
              style={styles.formInput}
              value={issuedByName}
              onChangeText={setIssuedByName}
              placeholder="Nhập tên (không bắt buộc)"
              placeholderTextColor={theme.colors.textMuted}
            />
          </View>
        </View>

        <Text style={styles.fieldLabel}>Mã đơn hàng (không bắt buộc)</Text>
        <TextInput
          accessibilityLabel="Mã đơn hàng"
          style={[styles.formInput, styles.orderIdInput]}
          value={orderId}
          onChangeText={setOrderId}
          placeholder="Để trống để tự tạo mã"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="characters"
        />

        <Text style={styles.fieldLabel}>Ngày đặt hàng / thanh toán</Text>
        {Platform.OS === "web" ? (
          <View style={[styles.dateButton, styles.webDateButton]}>
            <WebDateInput
              value={paymentDate}
              onChange={(date) => setPaymentDate(date)}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            style={styles.dateButton}
            onPress={() => setShowPaymentDatePicker(true)}
          >
            <Text style={styles.formInputText}>
              {new Intl.DateTimeFormat("vi-VN").format(paymentDate)}
            </Text>
            <Ionicons
              name="calendar-outline"
              size={r.ms(18)}
              color={theme.colors.primary}
            />
          </Pressable>
        )}
        {Platform.OS !== "web" && showPaymentDatePicker ? (
          <DateTimePicker
            value={paymentDate}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={(_, selectedDate) => {
              setShowPaymentDatePicker(false);
              if (selectedDate) setPaymentDate(selectedDate);
            }}
          />
        ) : null}

        <Text style={styles.fieldLabel}>Ngày giao hàng</Text>
        {Platform.OS === "web" ? (
          <View style={[styles.dateButton, styles.webDateButton]}>
            <WebDateInput
              value={deliveryDate}
              minimumDate={new Date()}
              onChange={(date) => setDeliveryDate(date)}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            style={styles.dateButton}
            onPress={() => setShowDeliveryDatePicker(true)}
          >
            <Text style={styles.formInputText}>
              {new Intl.DateTimeFormat("vi-VN").format(deliveryDate)}
            </Text>
            <Ionicons
              name="calendar-outline"
              size={r.ms(18)}
              color={theme.colors.primary}
            />
          </Pressable>
        )}
        {Platform.OS !== "web" && showDeliveryDatePicker ? (
          <DateTimePicker
            value={deliveryDate}
            mode="date"
            minimumDate={new Date()}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={(_, selectedDate) => {
              setShowDeliveryDatePicker(false);
              if (selectedDate) setDeliveryDate(selectedDate);
            }}
          />
        ) : null}

        <Text style={styles.fieldLabel}>Phương thức thanh toán</Text>
        <View style={styles.paymentMethodOptions}>
          {(["Tiền mặt", "Chuyển khoản", ""] as const).map((method) => (
            <Pressable
              key={method || "none"}
              accessibilityRole="button"
              accessibilityState={{ selected: paymentMethod === method }}
              style={[
                styles.paymentMethodOption,
                paymentMethod === method && styles.paymentMethodOptionActive,
              ]}
              onPress={() => setPaymentMethod(method)}
            >
              <Text
                style={[
                  styles.paymentMethodText,
                  paymentMethod === method && styles.paymentMethodTextActive,
                ]}
              >
                {method || "Không"}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.fieldLabel}>Tiền khách đưa</Text>
        <TextInput
          accessibilityLabel="Tiền khách đưa"
          style={styles.formInput}
          value={customerPaidInput}
          onChangeText={(value) =>
            setCustomerPaidInput(value.replace(/\D/g, ""))
          }
          placeholder="Nhập số tiền khách đưa"
          placeholderTextColor={theme.colors.textMuted}
          keyboardType="number-pad"
        />
        <View style={styles.refundRow}>
          <Text style={styles.refundLabel}>Tiền thối lại</Text>
          <Text style={styles.refundValue}>{formatPrice(refund)}</Text>
        </View>

        <Text style={styles.fieldLabel}>Ghi chú đơn hàng</Text>
        <TextInput
          accessibilityLabel="Ghi chú đơn hàng"
          style={[styles.formInput, styles.notesInput]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Mục đích sử dụng hoặc ghi chú"
          placeholderTextColor={theme.colors.textMuted}
          multiline
          textAlignVertical="top"
        />
      </View>

      <View style={styles.submitActions}>
        <Pressable
          accessibilityRole="button"
          style={[
            styles.submitButton,
            (!customerIsSelected || cart.length === 0 || isSubmitting) &&
              styles.submitButtonDisabled,
          ]}
          onPress={() => void placeOrder("completed")}
          disabled={!customerIsSelected || cart.length === 0 || isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color={theme.colors.onPrimary} />
          ) : (
            <>
              <Ionicons
                name="card-outline"
                size={r.ms(18)}
                color={theme.colors.onPrimary}
              />
              <Text style={styles.submitButtonText}>Thanh toán ngay</Text>
            </>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[
            styles.submitButton,
            styles.submitButtonDeferred,
            (!customerIsSelected || cart.length === 0 || isSubmitting) &&
              styles.submitButtonDisabled,
          ]}
          onPress={() => void placeOrder("pending")}
          disabled={!customerIsSelected || cart.length === 0 || isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color={theme.colors.text} />
          ) : (
            <>
              <Ionicons
                name="time-outline"
                size={r.ms(18)}
                color={theme.colors.text}
              />
              <Text style={[styles.submitButtonText, styles.deferredText]}>
                Đặt hàng trả sau
              </Text>
            </>
          )}
        </Pressable>
      </View>
      {!customerIsSelected ? (
        <Text style={styles.submitHint}>
          Cần chọn khách hàng trước khi tạo đơn
        </Text>
      ) : null}
    </View>
  );

  const renderProduct = ({ item }: { item: Product }) => {
    const price = getProductPrice(item);
    const unavailable = item.inStock === false || item.stock <= 0;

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
          onPress={() => {
            setSelectedProduct(item);
            setSelectedQuantity(1);
          }}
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
    <View style={styles.container}>
      <Header
        title="Đặt hàng"
        showUserActions={false}
        leftIcon={
          <Ionicons
            name="menu-outline"
            size={r.ms(23)}
            color={theme.colors.primary}
          />
        }
        leftAccessibilityLabel="Mở menu chức năng Seller"
        onLeftPress={() => setShowSellerMenu(true)}
      />
      <ScrollView
        style={styles.orderScreenScroll}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {listHeader}
        {listFooter}
      </ScrollView>
      <Modal
        visible={showSellerMenu}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeSellerMenu}
      >
        <View style={styles.sellerMenuOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng menu"
            style={styles.sellerMenuBackdrop}
            onPress={closeSellerMenu}
          />
          <Animated.View
            style={[
              styles.sellerMenuDrawer,
              { transform: [{ translateX: sellerMenuTranslateX }] },
            ]}
          >
            <View style={styles.sellerMenuHeader}>
              <View>
                <Text style={styles.sellerMenuTitle}>Chức năng Seller</Text>
                <Text style={styles.sectionSubtitle}>
                  {user?.name || user?.code || "Tài khoản đang đăng nhập"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng menu chức năng"
                style={styles.modalCloseButton}
                onPress={closeSellerMenu}
              >
                <Ionicons
                  name="close"
                  size={r.ms(21)}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: true }}
              style={[styles.sellerMenuItem, styles.sellerMenuItemActive]}
              onPress={closeSellerMenu}
            >
              <Ionicons
                name="receipt-outline"
                size={r.ms(20)}
                color={theme.colors.primary}
              />
              <Text style={styles.sellerMenuItemText}>Đặt hàng</Text>
              <Ionicons
                name="checkmark"
                size={r.ms(18)}
                color={theme.colors.primary}
              />
            </Pressable>

            <View style={styles.sellerMenuSpacer} />
            <Pressable
              accessibilityRole="button"
              style={styles.sellerMenuLogout}
              onPress={() => void handleLogout()}
            >
              <Ionicons
                name="log-out-outline"
                size={r.ms(19)}
                color={theme.colors.danger}
              />
              <Text style={styles.sellerMenuLogoutText}>Đăng xuất</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
      <Modal
        visible={showProductPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowProductPicker(false)}
      >
        <View style={styles.productModalOverlay}>
          <View style={styles.productModal}>
            <View style={styles.productModalHeader}>
              <View style={styles.productModalHeading}>
                <Text style={styles.sectionTitle}>Danh sách sản phẩm</Text>
                <Text style={styles.sectionSubtitle}>
                  {filteredProducts.length} sản phẩm
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng danh sách sản phẩm"
                style={styles.modalCloseButton}
                onPress={() => setShowProductPicker(false)}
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
                onChangeText={setSearchText}
                placeholder="Tìm theo tên, mã, danh mục hoặc giá"
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="none"
              />
              {searchText ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Xóa nội dung tìm kiếm"
                  onPress={() => setSearchText("")}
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
                        setSelectedQuantity((quantity) =>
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
                        setSelectedQuantity(quantity || 1);
                      }}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Tăng số lượng sản phẩm"
                      style={styles.quantityButton}
                      onPress={() =>
                        setSelectedQuantity((quantity) => quantity + 1)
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
                      addProduct(selectedProduct, selectedQuantity)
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
              data={filteredProducts}
              numColumns={columns}
              columnWrapperStyle={
                columns > 1 ? styles.productColumns : undefined
              }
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
      <BarcodeScanner
        isVisible={showScanner}
        title="Quét mã khách hàng"
        onClose={() => setShowScanner(false)}
        onBarCodeScanned={(code) => {
          setShowScanner(false);
          setCustomerCode(code.toUpperCase());
          void lookupCustomer(code);
        }}
      />
    </View>
  );
}

const createStyles = (
  r: ReturnType<typeof useResponsive>,
  insets: { bottom: number; left: number; right: number; top: number },
  columns: number,
) => {
  const horizontalPadding = r.ms(16) + insets.left + insets.right;
  const maxWidth = Math.min(
    r.width - horizontalPadding,
    r.width >= 900 ? 1200 : 680,
  );

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    orderScreenScroll: {
      flex: 1,
    },
    listContent: {
      width: maxWidth,
      alignSelf: "center",
      paddingTop: r.ms(12),
      paddingBottom: insets.bottom + r.ms(28),
    },
    listHeader: {
      marginBottom: r.ms(12),
    },
    sellerMenuOverlay: {
      flex: 1,
      flexDirection: "row",
    },
    sellerMenuBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: theme.colors.overlay,
    },
    sellerMenuDrawer: {
      width: Math.min(r.width * 0.84, 360),
      height: "100%",
      paddingTop: insets.top + r.ms(18),
      paddingBottom: insets.bottom + r.ms(16),
      paddingHorizontal: r.ms(18),
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    sellerMenuHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingBottom: r.ms(18),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    sellerMenuTitle: {
      color: theme.colors.text,
      fontSize: r.font(18),
      fontWeight: "800",
    },
    sellerMenuItem: {
      minHeight: r.ms(50),
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(10),
      paddingHorizontal: r.ms(12),
      marginTop: r.ms(16),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
    },
    sellerMenuItemActive: {
      backgroundColor: theme.colors.primarySoft,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
    },
    sellerMenuItemText: {
      flex: 1,
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "700",
    },
    sellerMenuSpacer: {
      flex: 1,
    },
    sellerMenuLogout: {
      minHeight: r.ms(48),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(8),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.dangerBg,
    },
    sellerMenuLogoutText: {
      color: theme.colors.danger,
      fontSize: r.font(14),
      fontWeight: "800",
    },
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
      width: r.ms(36),
      height: r.ms(36),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
      marginRight: r.ms(10),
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
    formInputText: {
      color: theme.colors.text,
      fontSize: r.font(14),
    },
    errorText: {
      color: theme.colors.danger,
      fontSize: r.font(12),
      marginTop: r.ms(8),
    },
    searchBox: {
      minHeight: r.ms(46),
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
      paddingHorizontal: r.ms(12),
      marginBottom: r.ms(10),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    searchInput: {
      flex: 1,
      color: theme.colors.text,
      fontSize: r.font(14),
      paddingVertical: r.ms(8),
    },
    selectedProductCard: {
      flexDirection: r.width < 580 ? "column" : "row",
      alignItems: r.width < 580 ? "stretch" : "center",
      justifyContent: "space-between",
      gap: r.ms(12),
      padding: r.ms(12),
      marginBottom: r.ms(10),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
      backgroundColor: theme.colors.primarySoft,
    },
    selectedProductInfo: {
      flex: 1,
    },
    selectedProductName: {
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "800",
    },
    selectedProductActions: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: r.ms(8),
    },
    selectedQuantityInput: {
      width: r.ms(48),
      minHeight: r.ms(34),
      paddingHorizontal: r.ms(4),
      color: theme.colors.text,
      fontSize: r.font(13),
      fontWeight: "800",
      textAlign: "center",
    },
    productColumns: {
      gap: r.ms(10),
    },
    productCard: {
      flex: 1,
      minHeight: r.ms(112),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: r.ms(12),
      marginBottom: r.ms(10),
      borderRadius: theme.radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    productInfo: {
      flex: 1,
      marginRight: r.ms(8),
    },
    productName: {
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "700",
    },
    productCode: {
      color: theme.colors.textMuted,
      fontSize: r.font(11),
      marginTop: r.ms(4),
    },
    productPrice: {
      color: theme.colors.primaryDark,
      fontSize: r.font(14),
      fontWeight: "800",
      marginTop: r.ms(5),
    },
    stockText: {
      color: theme.colors.success,
      fontSize: r.font(11),
      marginTop: r.ms(3),
    },
    stockTextUnavailable: {
      color: theme.colors.danger,
    },
    addButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      minHeight: r.ms(38),
      paddingHorizontal: r.ms(10),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    addButtonDisabled: {
      backgroundColor: theme.colors.surfaceMuted,
    },
    addButtonSelected: {
      backgroundColor: theme.colors.primaryDark,
    },
    addButtonText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(12),
      fontWeight: "700",
      marginLeft: r.ms(2),
    },
    addButtonTextDisabled: {
      color: theme.colors.textMuted,
    },
    orderCard: {
      padding: r.ms(16),
      marginTop: r.ms(10),
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    addProductButton: {
      minHeight: r.ms(40),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(3),
      paddingHorizontal: r.ms(9),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    addProductButtonText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(11),
      fontWeight: "800",
    },
    emptyCart: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: r.ms(12),
      gap: r.ms(10),
    },
    emptyCartText: {
      flex: 1,
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      lineHeight: r.font(18),
    },
    cartRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: r.ms(10),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
      gap: r.ms(8),
    },
    cartProduct: {
      flex: 1,
      minWidth: 0,
    },
    cartProductName: {
      color: theme.colors.text,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    cartUnitPrice: {
      color: theme.colors.textSecondary,
      fontSize: r.font(11),
      marginTop: r.ms(3),
    },
    quantityControls: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(5),
    },
    quantityButton: {
      width: r.ms(30),
      height: r.ms(30),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surfaceMuted,
    },
    quantityText: {
      minWidth: r.ms(18),
      color: theme.colors.text,
      fontSize: r.font(13),
      fontWeight: "800",
      textAlign: "center",
    },
    cartLineTotal: {
      minWidth: r.ms(75),
      color: theme.colors.text,
      fontSize: r.font(11),
      fontWeight: "700",
      textAlign: "right",
    },
    totalRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: r.ms(14),
      marginTop: r.ms(4),
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    totalLabel: {
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "700",
    },
    totalValue: {
      color: theme.colors.primaryDark,
      fontSize: r.font(19),
      fontWeight: "900",
    },
    paymentSection: {
      paddingTop: r.ms(14),
      marginTop: r.ms(12),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    issuerCard: {
      flexDirection: r.width < 580 ? "column" : "row",
      gap: r.ms(12),
      padding: r.ms(12),
      marginVertical: r.ms(12),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
    },
    issuerField: {
      flex: 1,
    },
    issuerCodeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
    },
    issuerCodeInput: {
      flex: 1,
      minHeight: r.ms(44),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.background,
      color: theme.colors.text,
      fontSize: r.font(14),
    },
    issuerLookupButton: {
      width: r.ms(44),
      height: r.ms(44),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
      backgroundColor: theme.colors.surface,
    },
    issuerLookupMessage: {
      color: theme.colors.textSecondary,
      fontSize: r.font(11),
      marginTop: r.ms(5),
    },
    orderIdInput: {
      marginBottom: r.ms(12),
    },
    dateButton: {
      minHeight: r.ms(44),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: r.ms(12),
      marginBottom: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.background,
    },
    webDateButton: {
      paddingHorizontal: 0,
      overflow: "hidden",
    },
    paymentMethodOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: r.ms(8),
      marginBottom: r.ms(12),
    },
    paymentMethodOption: {
      minHeight: r.ms(38),
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    paymentMethodOptionActive: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.primarySoft,
    },
    paymentMethodText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    paymentMethodTextActive: {
      color: theme.colors.primaryDark,
    },
    refundRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: r.ms(10),
    },
    refundLabel: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    refundValue: {
      color: theme.colors.success,
      fontSize: r.font(13),
      fontWeight: "800",
    },
    notesInput: {
      minHeight: r.ms(76),
      paddingTop: r.ms(10),
      marginBottom: r.ms(10),
    },
    submitActions: {
      flexDirection: r.width < 580 ? "column" : "row",
      gap: r.ms(8),
      marginTop: r.ms(4),
    },
    submitButton: {
      flex: 1,
      minHeight: r.ms(48),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(8),
      marginTop: r.ms(14),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    submitButtonDeferred: {
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceMuted,
    },
    submitButtonDisabled: {
      opacity: 0.5,
    },
    submitButtonText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(14),
      fontWeight: "800",
    },
    deferredText: {
      color: theme.colors.text,
    },
    submitHint: {
      color: theme.colors.textMuted,
      fontSize: r.font(11),
      textAlign: "center",
      marginTop: r.ms(8),
    },
    emptyProducts: {
      alignItems: "center",
      justifyContent: "center",
      padding: r.ms(28),
      gap: r.ms(8),
    },
    emptyProductsText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(13),
      textAlign: "center",
    },
    loadingIndicator: {
      marginVertical: r.ms(24),
    },
    productModalOverlay: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingTop: insets.top + r.ms(12),
      paddingBottom: insets.bottom + r.ms(12),
      paddingHorizontal: r.ms(12),
      backgroundColor: theme.colors.overlay,
    },
    productModal: {
      width: "100%",
      maxWidth: 860,
      height: Math.min(r.height * 0.9, 820),
      maxHeight: "100%",
      padding: r.ms(16),
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    productModalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: r.ms(12),
    },
    productModalHeading: {
      flex: 1,
    },
    modalCloseButton: {
      width: r.ms(40),
      height: r.ms(40),
      alignItems: "center",
      justifyContent: "center",
      marginLeft: r.ms(10),
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surfaceMuted,
    },
    productModalList: {
      flex: 1,
      minHeight: 0,
    },
    productModalListContent: {
      paddingTop: r.ms(4),
      paddingBottom: r.ms(12),
    },
  });
};
