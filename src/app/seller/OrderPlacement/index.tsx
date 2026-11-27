import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BarcodeScanner } from "@/src/components/common/BarcodeScanner";
import { WebDateInput } from "@/src/components/common/WebDateInput";
import { SellerSidebar } from "@/src/components/seller/SellerSidebar";
import { CustomerInfoSection } from "./Components/CustomerInfoSection";
import { ProductPickerModal } from "./Components/ProductPickerModal";
import { useAuth } from "@/src/hooks/useAuth";
import { useProducts } from "@/src/hooks/useProducts";
import {
  CustomerCodeNotFoundError,
  CustomerData,
  barcodeService,
} from "@/src/services/barcodeService";
import { orderService } from "@/src/services/orderService";
import { CreateOrderRequest, Order, Product } from "@/src/types";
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
  const { user } = useAuth();
  const router = useRouter();
  const routeParams = useLocalSearchParams<{ editOrderId?: string }>();
  const editingOrderId =
    typeof routeParams.editOrderId === "string"
      ? routeParams.editOrderId
      : undefined;
  const isEditMode = Boolean(editingOrderId);
  const canCreateOrders = user?.permissions?.includes("order.create") ?? false;
  const canUpdateOrders = user?.permissions?.includes("order.update") ?? false;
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
  const [existingOrder, setExistingOrder] = useState<Order | null>(null);
  const [areProductsReady, setAreProductsReady] = useState(false);
  const [loadedEditOrderId, setLoadedEditOrderId] = useState<string | null>(
    null,
  );
  const [editErrorState, setEditErrorState] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const editError =
    editErrorState && editErrorState.orderId === editingOrderId
      ? editErrorState.message
      : null;
  const isLoadingEditOrder = Boolean(
    isEditMode && loadedEditOrderId !== editingOrderId && !editError,
  );

  useEffect(() => {
    let active = true;
    void fetchProducts().finally(() => {
      if (active) setAreProductsReady(true);
    });
    return () => {
      active = false;
    };
  }, [fetchProducts]);

  useEffect(() => {
    if (!editingOrderId || !canUpdateOrders || !areProductsReady || isLoading) {
      return;
    }

    let active = true;
    void orderService
      .getOrderById(editingOrderId)
      .then((order) => {
        if (!active) return;
        if (order.paymentStatus === "completed") {
          Alert.alert(
            "Không thể chỉnh sửa đơn",
            "Seller không được chỉnh sửa đơn hàng đã thanh toán.",
          );
          router.back();
          return;
        }

        const cartItems = order.items.map((item) => {
          const populatedProduct =
            item.id && typeof item.id === "object" ? item.id : null;
          const product =
            products.find(
              (candidate) =>
                candidate.id === item.productId ||
                candidate._id === item.productId ||
                candidate._id === populatedProduct?._id,
            ) || populatedProduct;
          return product
            ? { product, quantity: item.quantity, unitPrice: item.unitPrice }
            : null;
        });
        const missingProducts = order.items.filter(
          (_, index) => !cartItems[index],
        );
        if (missingProducts.length) {
          setExistingOrder(order);
          setLoadedEditOrderId(editingOrderId);
          setEditErrorState({
            orderId: editingOrderId,
            message: `Không tìm thấy sản phẩm trong đơn: ${missingProducts
              .map((item) => item.productName || item.productId)
              .join(", ")}`,
          });
          return;
        }

        setExistingOrder(order);
        setLoadedEditOrderId(editingOrderId);
        setCustomerCode(order.customerCode);
        setCustomer({
          code: order.customerCode,
          name: order.customerName,
          address: order.address || "",
          nghiviec: false,
          isVip: order.isVip,
          customerLevel2Name: order.customerLevel2Name,
        });
        setCustomerLevel2Name(order.customerLevel2Name || "");
        setIssuedByCode(order.issuedByCode || "");
        setIssuedByName(order.issuedByName || "");
        setOrderId(order.orderId);
        setCart(
          cartItems.filter((item): item is SellerCartItem => item !== null),
        );
        setPaymentMethod(order.paymentMethod || "Tiền mặt");
        setCustomerPaidInput(String(order.customerPay || ""));
        setNotes(order.notes || "");
        setPaymentDate(new Date(order.paymentDate || order.orderDate));
        setDeliveryDate(new Date(order.deliveryDate || order.orderDate));
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setEditErrorState({
          orderId: editingOrderId,
          message:
            loadError instanceof Error
              ? loadError.message
              : "Đã xảy ra lỗi khi tải đơn cần chỉnh sửa.",
        });
      });

    return () => {
      active = false;
    };
  }, [
    areProductsReady,
    canUpdateOrders,
    editingOrderId,
    isLoading,
    products,
    router,
  ]);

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
  const canSubmitOrder =
    customerIsSelected &&
    cart.length > 0 &&
    !isSubmitting &&
    !isLoadingEditOrder &&
    !editError &&
    (!isEditMode || Boolean(existingOrder));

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
      if (!isEditMode && !canCreateOrders) {
        Alert.alert("Không có quyền", "Bạn không có quyền tạo đơn hàng.");
        return;
      }
      if (isEditMode && !canUpdateOrders) {
        Alert.alert("Không có quyền", "Bạn không có quyền chỉnh sửa đơn hàng.");
        return;
      }
      if (isEditMode && existingOrder?.paymentStatus === "completed") {
        Alert.alert(
          "Không thể chỉnh sửa đơn",
          "Seller không được chỉnh sửa đơn hàng đã thanh toán.",
        );
        return;
      }
      if (isEditMode && !existingOrder) {
        Alert.alert("Chưa tải xong đơn hàng", "Vui lòng thử lại sau.");
        return;
      }
      if (isEditMode && editError) {
        Alert.alert("Không thể chỉnh sửa đơn", editError);
        return;
      }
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
        const items = cart.map(({ product, quantity, unitPrice }) => {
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
        });
        const payload: CreateOrderRequest = {
          orderId: isEditMode
            ? existingOrder?.orderId
            : orderId.trim() || undefined,
          customerCode: customer.code,
          customerName: customer.name,
          customerLevel2Name: customerLevel2Name.trim() || undefined,
          issuedByCode: issuedByCode.trim(),
          issuedByName: issuedByName.trim(),
          accountId: isEditMode ? undefined : user?._id,
          orderDate: isEditMode
            ? paymentDate.toISOString()
            : paymentStatus === "pending"
              ? paymentDate.toISOString()
              : new Date().toISOString(),
          isVip: isEditMode
            ? existingOrder?.isVip || false
            : customer.isVip || false,
          items,
          total: orderTotal,
          paymentMethod: paymentMethod || "",
          paymentStatus: isEditMode
            ? existingOrder?.paymentStatus || "pending"
            : paymentStatus,
          deliveryStatus: isEditMode
            ? existingOrder?.deliveryStatus
            : "completed",
          deliveryDate: isEditMode
            ? deliveryDate.toISOString()
            : deliveryDate.toISOString(),
          paymentDate: isEditMode
            ? existingOrder?.paymentDate
            : paymentStatus === "completed"
              ? paymentDate.toISOString()
              : undefined,
          customerPay: isEditMode
            ? existingOrder?.customerPay || 0
            : paymentStatus === "completed"
              ? customerPaid
              : 0,
          refund: isEditMode
            ? existingOrder?.refund || 0
            : paymentStatus === "completed"
              ? refund
              : 0,
          notes: notes.trim() || undefined,
        };
        const order =
          isEditMode && existingOrder
            ? await orderService.updateOrder(existingOrder._id, payload)
            : await orderService.createOrder(payload);

        if (isEditMode) {
          Alert.alert(
            "Cập nhật thành công",
            `Đơn hàng #${order.orderId} đã được cập nhật.`,
            [{ text: "OK", onPress: () => router.back() }],
          );
          return;
        }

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
          isEditMode ? "Cập nhật thất bại" : "Tạo đơn thất bại",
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
      canUpdateOrders,
      canCreateOrders,
      deliveryDate,
      editError,
      existingOrder,
      issuedByCode,
      issuedByName,
      isEditMode,
      isSubmitting,
      notes,
      orderId,
      orderTotal,
      paymentDate,
      paymentMethod,
      refund,
      router,
      user,
    ],
  );

  const listHeader = (
    <View style={styles.listHeader}>
      <CustomerInfoSection
        customerCode={customerCode}
        customer={customer}
        customerIsSelected={customerIsSelected}
        customerError={customerError}
        customerLevel2Name={customerLevel2Name}
        isLookingUpCustomer={isLookingUpCustomer}
        onCustomerCodeChange={(value) => {
          const nextCode = value.toUpperCase();
          setCustomerCode(nextCode);
          setCustomerError(null);
          if (customer && nextCode.trim() !== customer.code.toUpperCase()) {
            setCustomer(null);
            setCart([]);
            setCustomerLevel2Name("");
          }
        }}
        onCustomerLevel2NameChange={setCustomerLevel2Name}
        onLookupCustomer={() => void lookupCustomer(customerCode)}
        onScanCustomer={() => setShowScanner(true)}
      />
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

        <Text style={styles.fieldLabel}>
          {isEditMode ? "Ngày đặt hàng" : "Ngày đặt hàng / thanh toán"}
        </Text>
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

        {!isEditMode ? (
          <>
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
          </>
        ) : null}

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
        {isEditMode ? (
          <Pressable
            accessibilityRole="button"
            style={[
              styles.submitButton,
              !canSubmitOrder && styles.submitButtonDisabled,
            ]}
            onPress={() => void placeOrder("pending")}
            disabled={!canSubmitOrder}
          >
            {isSubmitting ? (
              <ActivityIndicator color={theme.colors.onPrimary} />
            ) : (
              <>
                <Ionicons
                  name="save-outline"
                  size={r.ms(18)}
                  color={theme.colors.onPrimary}
                />
                <Text style={styles.submitButtonText}>Lưu chỉnh sửa</Text>
              </>
            )}
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              style={[
                styles.submitButton,
                !canSubmitOrder && styles.submitButtonDisabled,
              ]}
              onPress={() => void placeOrder("completed")}
              disabled={!canSubmitOrder}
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
                !canSubmitOrder && styles.submitButtonDisabled,
              ]}
              onPress={() => void placeOrder("pending")}
              disabled={!canSubmitOrder}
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
          </>
        )}
      </View>
      {!customerIsSelected ? (
        <Text style={styles.submitHint}>
          {isEditMode
            ? "Cần chọn khách hàng trước khi lưu chỉnh sửa"
            : "Cần chọn khách hàng trước khi tạo đơn"}
        </Text>
      ) : null}
    </View>
  );

  if ((isEditMode && !canUpdateOrders) || (!isEditMode && !canCreateOrders)) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: r.ms(24),
          backgroundColor: theme.colors.background,
        }}
      >
        <Text style={{ color: theme.colors.text, fontWeight: "700" }}>
          Bạn không có quyền thực hiện chức năng này.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SellerSidebar
        title={isEditMode ? "Chỉnh sửa đơn hàng" : "Đặt hàng"}
        activeFeature="OrderPlacement"
      />
      <ScrollView
        style={styles.orderScreenScroll}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {isEditMode && (isLoadingEditOrder || !areProductsReady) ? (
          <View style={styles.editLoading}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.editLoadingText}>
              Đang tải đơn hàng cần chỉnh sửa...
            </Text>
          </View>
        ) : editError ? (
          <View style={styles.editErrorCard}>
            <Text style={styles.errorText}>{editError}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.back()}>
              <Text style={styles.retryText}>Quay lại</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {listHeader}
            {listFooter}
          </>
        )}
      </ScrollView>
      <ProductPickerModal
        visible={showProductPicker}
        products={filteredProducts}
        columns={columns}
        isLoading={isLoading}
        error={error}
        searchText={searchText}
        selectedProduct={selectedProduct}
        selectedQuantity={selectedQuantity}
        styles={styles}
        getProductPrice={getProductPrice}
        onClose={() => setShowProductPicker(false)}
        onSearchTextChange={setSearchText}
        onSelectProduct={(product) => {
          setSelectedProduct(product);
          setSelectedQuantity(1);
        }}
        onSelectedQuantityChange={setSelectedQuantity}
        onAddProduct={addProduct}
      />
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
    editLoading: {
      minHeight: r.ms(220),
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(10),
    },
    editLoadingText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(13),
    },
    editErrorCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: r.ms(12),
      padding: r.ms(14),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.dangerBg,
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
    customerMeta: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      marginTop: r.ms(2),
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
    retryText: {
      color: theme.colors.primary,
      fontSize: r.font(13),
      fontWeight: "700",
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

export type OrderPlacementStyles = ReturnType<typeof createStyles>;
