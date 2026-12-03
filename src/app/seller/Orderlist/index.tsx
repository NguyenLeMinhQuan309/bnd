import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/src/components/common/EmptyState";
import { Loading } from "@/src/components/common/Loading";
import { WebDateInput } from "@/src/components/common/WebDateInput";
import { SellerSidebar } from "@/src/components/seller/SellerSidebar";
import { FilterChip } from "./Components/FilterChip";
import { OrderCustomerProfile } from "./Components/OrderCustomerProfile";
import { OrderListFilters } from "./Components/OrderListFilters";
import {
  OrderCard,
  getEffectiveOrderStatus,
  getOrderPayable,
  getOrderStatusInfo,
} from "@/src/components/order/OrderCard";
import { useAuth } from "@/src/hooks/useAuth";
import { useResponsive } from "@/src/hooks/useResponsive";
import { orderService } from "@/src/services/orderService";
import { productService } from "@/src/services/productService";
import { Order, OrderStatus, PaymentMethod, Product } from "@/src/types";
import { formatPrice } from "@/src/utils/formatting";
import { getLatestProductPrice } from "@/src/utils/productPrice";
import { theme } from "@/src/styles/theme";

type StatusFilter = "all" | OrderStatus;
type SourceFilter = "web" | "app";
type OrderTypeFilter = "all" | "normal" | "split";
type VipFilter = "all" | "vip" | "normal";
type PaymentFilter = "all" | "completed" | "pending";
type DatePickerTarget = "from" | "to" | null;
type StyrofoamBoxDraft = {
  id: string;
  quantity: string;
  unitPrice: string;
};
type DeliveryConfirmationStatus =
  | "pending"
  | "confirmed"
  | "changed"
  | "cancelled";
const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "pending", label: "Chờ xác nhận" },
  { key: "confirmed", label: "Đã xác nhận" },
  { key: "preparing", label: "Đang chuẩn bị" },
  { key: "shipping", label: "Đang giao" },
  { key: "delivered", label: "Đã giao" },
  { key: "cancelled", label: "Đã hủy" },
];

const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();

const formatDate = (date: Date | string) =>
  new Date(date).toLocaleDateString("vi-VN");

const displayStatus = (status: StatusFilter) =>
  STATUS_FILTERS.find((item) => item.key === status)?.label ?? status;

const normalizeAddress = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();

const isCompanyDeliveryAddress = (value?: string) =>
  normalizeAddress(value || "").includes("nhan tai cong ty");

const isStyrofoamProduct = (product: Product) =>
  product.id.toUpperCase().includes("THUNGMOP");

const ORDERS_PAGE_SIZE = 20;

const getBoxProductId = (
  id?: string | { _id?: string; id?: string; name?: string },
) => (typeof id === "string" ? id : id?._id || id?.id || "");

const formatDeliveryConfirmationStatus = (
  status?: DeliveryConfirmationStatus,
) => {
  switch (status) {
    case "confirmed":
      return "Đã xác nhận đúng yêu cầu";
    case "changed":
      return "Đã xác nhận lịch khác";
    case "cancelled":
      return "Đã từ chối yêu cầu";
    default:
      return "Chờ xác nhận";
  }
};

const isAppOrderConfirmed = (order: Order) => {
  if (order.source !== "app") return true;
  if (
    order.orderStatus === "cancelled" ||
    order.deliveryConfirmation?.status === "cancelled"
  ) {
    return false;
  }
  return (
    order.deliveryConfirmation?.status === "confirmed" ||
    order.deliveryConfirmation?.status === "changed" ||
    ["confirmed", "preparing", "shipping", "delivered"].includes(
      order.orderStatus || "",
    )
  );
};

export default function SellerOrderListScreen() {
  const r = useResponsive();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const styles = useMemo(() => createStyles(r, insets), [r, insets]);
  const canUpdateOrders = user?.permissions?.includes("order.update") ?? false;
  const canDeleteOrders = user?.permissions?.includes("order.delete") ?? false;

  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [isAppConfirmationVisible, setIsAppConfirmationVisible] =
    useState(false);
  const [showAppDatePicker, setShowAppDatePicker] = useState(false);
  const [confirmedDeliveryDate, setConfirmedDeliveryDate] = useState(
    new Date(),
  );
  const [confirmedTimeSlot, setConfirmedTimeSlot] = useState("");
  const [confirmationNote, setConfirmationNote] = useState("");
  const [shippingFeeInput, setShippingFeeInput] = useState("0");
  const [styrofoamBoxes, setStyrofoamBoxes] = useState<StyrofoamBoxDraft[]>([]);
  const [styrofoamProducts, setStyrofoamProducts] = useState<Product[]>([]);
  const [isLoadingStyrofoamProducts, setIsLoadingStyrofoamProducts] =
    useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [isFilterModalVisible, setIsFilterModalVisible] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("web");
  const [orderTypeFilter, setOrderTypeFilter] =
    useState<OrderTypeFilter>("all");
  const [vipFilter, setVipFilter] = useState<VipFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [datePickerTarget, setDatePickerTarget] =
    useState<DatePickerTarget>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Tiền mặt");
  const nextOrdersPageRef = useRef(1);
  const hasMoreOrdersRef = useRef(true);
  const isLoadingMoreOrdersRef = useRef(false);
  const ordersRequestGenerationRef = useRef(0);
  const [isLoadingMoreOrders, setIsLoadingMoreOrders] = useState(false);

  const loadOrders = useCallback(async () => {
    const requestGeneration = ++ordersRequestGenerationRef.current;
    nextOrdersPageRef.current = 1;
    hasMoreOrdersRef.current = true;
    isLoadingMoreOrdersRef.current = false;
    setIsLoadingMoreOrders(false);
    setOrders([]);
    setIsLoading(true);

    try {
      const result = await orderService.getOrders({
        page: 1,
        limit: ORDERS_PAGE_SIZE,
      });
      if (requestGeneration !== ordersRequestGenerationRef.current) return;

      setOrders(result.data);
      nextOrdersPageRef.current = result.pagination.page + 1;
      hasMoreOrdersRef.current =
        result.pagination.page < result.pagination.pages;
      setError(null);
    } catch (loadError) {
      if (requestGeneration !== ordersRequestGenerationRef.current) return;
      hasMoreOrdersRef.current = false;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải danh sách đơn hàng.",
      );
    } finally {
      if (requestGeneration === ordersRequestGenerationRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  const loadMoreOrders = useCallback(async () => {
    if (
      isLoading ||
      isLoadingMoreOrdersRef.current ||
      !hasMoreOrdersRef.current
    ) {
      return;
    }

    isLoadingMoreOrdersRef.current = true;
    setIsLoadingMoreOrders(true);
    const requestGeneration = ordersRequestGenerationRef.current;
    const page = nextOrdersPageRef.current;

    try {
      const result = await orderService.getOrders({
        page,
        limit: ORDERS_PAGE_SIZE,
      });
      if (requestGeneration !== ordersRequestGenerationRef.current) return;

      setOrders((currentOrders) => {
        const existingIds = new Set(currentOrders.map((order) => order._id));
        return [
          ...currentOrders,
          ...result.data.filter((order) => !existingIds.has(order._id)),
        ];
      });
      nextOrdersPageRef.current = result.pagination.page + 1;
      hasMoreOrdersRef.current =
        result.pagination.page < result.pagination.pages;
      setError(null);
    } catch (loadError) {
      if (requestGeneration !== ordersRequestGenerationRef.current) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Không thể tải thêm đơn hàng.",
      );
    } finally {
      if (requestGeneration === ordersRequestGenerationRef.current) {
        isLoadingMoreOrdersRef.current = false;
        setIsLoadingMoreOrders(false);
      }
    }
  }, [isLoading]);

  useFocusEffect(
    useCallback(() => {
      void loadOrders();
    }, [loadOrders]),
  );

  const filteredOrders = useMemo(() => {
    const query = normalizeText(searchText);
    return orders
      .filter((order) => {
        const orderStatus = getEffectiveOrderStatus(order);
        if (statusFilter !== "all" && orderStatus !== statusFilter)
          return false;
        if (sourceFilter === "app" && order.source !== "app") return false;
        if (sourceFilter === "web" && order.source === "app") return false;
        if (orderTypeFilter === "split" && !order.isSplit) return false;
        if (
          orderTypeFilter === "normal" &&
          (order.isSplit ||
            order.parentOrderId ||
            (order.childrenOrderId?.length ?? 0) > 0)
        ) {
          return false;
        }
        if (vipFilter === "vip" && !order.isVip) return false;
        if (vipFilter === "normal" && order.isVip) return false;
        if (paymentFilter !== "all" && order.paymentStatus !== paymentFilter) {
          return false;
        }

        const orderDate = new Date(order.orderDate);
        if (fromDate) {
          const firstDay = new Date(fromDate);
          firstDay.setHours(0, 0, 0, 0);
          if (orderDate < firstDay) return false;
        }
        if (toDate) {
          const lastDay = new Date(toDate);
          lastDay.setHours(23, 59, 59, 999);
          if (orderDate > lastDay) return false;
        }

        if (query) {
          const searchableValues = [
            order.orderId,
            order.customerName,
            order.customerCode,
            order.customerLevel2Name,
            order.issuedByName,
            order.issuedByCode,
          ];
          if (
            !searchableValues.some((value) =>
              normalizeText(value || "").includes(query),
            )
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((left, right) => {
        const hasMilkItem = (order: Order) =>
          order.items?.some(
            (item) =>
              String(
                item.productId ||
                  (typeof item.id === "object" ? item.id?.id : item.id) ||
                  "",
              )
                .trim()
                .toUpperCase() === "VTSUA",
          ) ?? false;
        const leftHasMilk = hasMilkItem(left);
        const rightHasMilk = hasMilkItem(right);
        if (leftHasMilk !== rightHasMilk) return leftHasMilk ? 1 : -1;
        return (
          new Date(right.orderDate).getTime() -
          new Date(left.orderDate).getTime()
        );
      });
  }, [
    fromDate,
    orders,
    orderTypeFilter,
    paymentFilter,
    searchText,
    sourceFilter,
    statusFilter,
    toDate,
    vipFilter,
  ]);

  const pendingAppOrderCount = useMemo(
    () =>
      orders.filter(
        (order) => order.source === "app" && order.orderStatus === "pending",
      ).length,
    [orders],
  );
  const appNewOrderCount = pendingAppOrderCount;

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const order of orders) {
      const status = getEffectiveOrderStatus(order);
      counts[status] = (counts[status] || 0) + 1;
    }
    return counts;
  }, [orders]);

  const refreshOrders = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadOrders();
    } finally {
      setIsRefreshing(false);
    }
  }, [loadOrders]);

  const updatePayment = useCallback(async () => {
    if (!selectedOrder) return;
    if (!canUpdateOrders) {
      Alert.alert("Không có quyền", "Bạn không có quyền cập nhật đơn hàng.");
      return;
    }
    if (selectedOrder.paymentStatus === "completed") {
      Alert.alert("Đơn đã thanh toán", "Đơn hàng này đã được thanh toán.");
      return;
    }
    if (!isAppOrderConfirmed(selectedOrder)) {
      Alert.alert(
        "Đơn App chưa được xác nhận",
        "Cần xác nhận đơn App trước khi ghi nhận thanh toán.",
      );
      return;
    }
    const amount = Number(paymentAmount.replace(/\D/g, "")) || 0;
    const payable = getOrderPayable(selectedOrder);
    if (amount < payable) {
      Alert.alert(
        "Số tiền chưa đủ",
        `Số tiền khách đưa phải từ ${formatPrice(payable)} trở lên.`,
      );
      return;
    }

    setIsMutating(true);
    try {
      const updatedOrder = await orderService.updateOrder(selectedOrder._id, {
        paymentStatus: "completed",
        paymentMethod,
        paymentDate: new Date().toISOString(),
        customerPay: amount,
        refund: Math.max(0, amount - payable),
      });
      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order._id === selectedOrder._id
            ? { ...order, ...updatedOrder }
            : order,
        ),
      );
      setSelectedOrder({ ...selectedOrder, ...updatedOrder });
      setPaymentAmount(String(updatedOrder.customerPay || amount));
    } catch (updateError) {
      Alert.alert(
        "Không thể cập nhật",
        updateError instanceof Error
          ? updateError.message
          : "Không thể cập nhật thanh toán đơn hàng.",
      );
    } finally {
      setIsMutating(false);
    }
  }, [canUpdateOrders, paymentAmount, paymentMethod, selectedOrder]);

  const deleteOrder = useCallback(
    async (order: Order) => {
      if (!canDeleteOrders) {
        Alert.alert("Không có quyền", "Bạn không có quyền xóa đơn hàng.");
        return;
      }
      if (order.paymentStatus === "completed") {
        Alert.alert(
          "Không thể xóa đơn",
          "Seller không được xóa đơn hàng đã thanh toán.",
        );
        return;
      }
      setIsMutating(true);
      try {
        await orderService.deleteOrder(order.orderId);
        setOrders((currentOrders) =>
          currentOrders.filter((item) => item._id !== order._id),
        );
        setSelectedOrder(null);
      } catch (deleteError) {
        Alert.alert(
          "Không thể xóa đơn",
          deleteError instanceof Error
            ? deleteError.message
            : "Đã xảy ra lỗi khi xóa đơn hàng.",
        );
      } finally {
        setIsMutating(false);
      }
    },
    [canDeleteOrders],
  );

  const confirmDeleteOrder = useCallback(() => {
    if (!selectedOrder) return;
    if (!canDeleteOrders || selectedOrder.paymentStatus === "completed") {
      Alert.alert(
        "Không thể xóa đơn",
        selectedOrder.paymentStatus === "completed"
          ? "Seller không được xóa đơn hàng đã thanh toán."
          : "Bạn không có quyền xóa đơn hàng.",
      );
      return;
    }
    Alert.alert("Xóa đơn hàng", "Bạn có chắc muốn xóa đơn hàng này?", [
      { text: "Giữ lại", style: "cancel" },
      {
        text: "Xóa",
        style: "destructive",
        onPress: () => void deleteOrder(selectedOrder),
      },
    ]);
  }, [canDeleteOrders, deleteOrder, selectedOrder]);

  const handleEditOrder = useCallback(() => {
    if (!selectedOrder) return;
    if (!canUpdateOrders) {
      Alert.alert("Không có quyền", "Bạn không có quyền chỉnh sửa đơn hàng.");
      return;
    }
    if (selectedOrder.paymentStatus === "completed") {
      Alert.alert(
        "Không thể chỉnh sửa đơn",
        "Seller không được chỉnh sửa đơn hàng đã thanh toán.",
      );
      return;
    }

    const editOrderId = selectedOrder._id;
    setSelectedOrder(null);
    router.push({
      pathname: "/seller/OrderPlacement",
      params: { editOrderId },
    });
  }, [canUpdateOrders, router, selectedOrder]);

  const setDateValue = (
    target: Exclude<DatePickerTarget, null>,
    date: Date,
  ) => {
    if (target === "from") setFromDate(date);
    else setToDate(date);
    setDatePickerTarget(null);
  };

  const openAppConfirmation = useCallback(async () => {
    if (!selectedOrder) return;

    const request = selectedOrder.deliveryRequest;
    const confirmation = selectedOrder.deliveryConfirmation;
    const initialDate = confirmation?.confirmedDate || request?.desiredDate;
    const parsedDate = initialDate ? new Date(initialDate) : new Date();
    setConfirmedDeliveryDate(
      Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
    );
    setConfirmedTimeSlot(
      confirmation?.confirmedTimeSlot || request?.desiredTimeSlot || "",
    );
    setConfirmationNote(
      confirmation?.confirmationNote || confirmation?.note || "",
    );
    setShippingFeeInput(String(confirmation?.shippingFee || 0));
    setStyrofoamBoxes(
      (confirmation?.styrofoamBox || []).map((box) => ({
        id: getBoxProductId(box.id),
        quantity: String(box.quantity || 1),
        unitPrice: String(box.unitPrice || 0),
      })),
    );
    setIsAppConfirmationVisible(true);

    if (request?.hasStyrofoamBox && styrofoamProducts.length === 0) {
      setIsLoadingStyrofoamProducts(true);
      try {
        const response = await productService.getProducts();
        setStyrofoamProducts(response.data.filter(isStyrofoamProduct));
      } catch (productError) {
        Alert.alert(
          "Không thể tải danh sách thùng xốp",
          productError instanceof Error
            ? productError.message
            : "Đã xảy ra lỗi khi tải sản phẩm.",
        );
      } finally {
        setIsLoadingStyrofoamProducts(false);
      }
    }
  }, [selectedOrder, styrofoamProducts]);

  const applyOrderUpdate = useCallback((updatedOrder: Order) => {
    setOrders((currentOrders) =>
      currentOrders.map((order) =>
        order._id === updatedOrder._id
          ? {
              ...order,
              ...updatedOrder,
              deliveryConfirmation:
                updatedOrder.deliveryConfirmation || order.deliveryConfirmation,
            }
          : order,
      ),
    );
    setSelectedOrder((currentOrder) =>
      currentOrder
        ? {
            ...currentOrder,
            ...updatedOrder,
            deliveryConfirmation:
              updatedOrder.deliveryConfirmation ||
              currentOrder.deliveryConfirmation,
          }
        : currentOrder,
    );
  }, []);

  const confirmAppOrder = useCallback(async () => {
    if (!selectedOrder || selectedOrder.orderStatus !== "pending") return;
    if (!confirmedTimeSlot) {
      Alert.alert("Thiếu khung giờ", "Vui lòng chọn khung giờ giao hàng.");
      return;
    }

    const request = selectedOrder.deliveryRequest;
    const needsShipping = !isCompanyDeliveryAddress(request?.deliveryAddress);
    const needsBoxes = Boolean(request?.hasStyrofoamBox);
    const boxes = needsBoxes
      ? styrofoamBoxes.map((box) => ({
          id: box.id,
          quantity: Number(box.quantity) || 1,
          unitPrice: Number(box.unitPrice) || 0,
        }))
      : [];
    if (boxes.some((box) => !box.id || box.unitPrice < 0)) {
      Alert.alert(
        "Thông tin thùng xốp chưa đủ",
        "Vui lòng chọn loại thùng và nhập đơn giá hợp lệ.",
      );
      return;
    }

    const sameDate =
      !request?.desiredDate ||
      confirmedDeliveryDate.toDateString() ===
        new Date(request.desiredDate).toDateString();
    const sameTimeSlot =
      !request?.desiredTimeSlot ||
      confirmedTimeSlot === request.desiredTimeSlot;
    const confirmationStatus =
      sameDate && sameTimeSlot ? "confirmed" : "changed";

    setIsMutating(true);
    try {
      const updatedOrder = await orderService.updateOrder(selectedOrder._id, {
        orderStatus: "confirmed",
        deliveryConfirmation: {
          confirmedDate: confirmedDeliveryDate.toISOString(),
          confirmedTimeSlot,
          confirmationNote: confirmationNote.trim(),
          shippingFee: needsShipping ? Number(shippingFeeInput) || 0 : 0,
          styrofoamBox: boxes,
          confirmedByCode: user?.code || "",
          confirmedByName: user?.name || user?.code || "",
          confirmedAt: new Date().toISOString(),
          status: confirmationStatus,
        },
      });
      applyOrderUpdate(updatedOrder);
      setIsAppConfirmationVisible(false);
      Alert.alert(
        "Đã xử lý đơn App",
        confirmationStatus === "confirmed"
          ? "Đã xác nhận đúng yêu cầu giao hàng của khách."
          : "Đã xác nhận lịch giao khác yêu cầu của khách.",
      );
    } catch (updateError) {
      Alert.alert(
        "Không thể xác nhận đơn",
        updateError instanceof Error
          ? updateError.message
          : "Đã xảy ra lỗi khi xác nhận đơn App.",
      );
    } finally {
      setIsMutating(false);
    }
  }, [
    applyOrderUpdate,
    confirmedDeliveryDate,
    confirmedTimeSlot,
    confirmationNote,
    selectedOrder,
    shippingFeeInput,
    styrofoamBoxes,
    user,
  ]);

  const rejectAppOrder = useCallback(async () => {
    if (!selectedOrder || selectedOrder.orderStatus !== "pending") return;
    const reason = confirmationNote.trim();
    if (!reason) {
      Alert.alert(
        "Thiếu lý do từ chối",
        "Vui lòng nhập lý do để khách biết vì sao đơn bị từ chối.",
      );
      return;
    }

    setIsMutating(true);
    try {
      const updatedOrder = await orderService.updateOrder(selectedOrder._id, {
        orderStatus: "cancelled",
        deliveryConfirmation: {
          status: "cancelled",
          confirmedByCode: user?.code || "",
          confirmedByName: user?.name || user?.code || "",
          confirmedAt: new Date().toISOString(),
          confirmationNote: reason,
        },
      });
      applyOrderUpdate(updatedOrder);
      setIsAppConfirmationVisible(false);
      Alert.alert("Đã từ chối đơn", "Yêu cầu đặt hàng App đã được từ chối.");
    } catch (updateError) {
      Alert.alert(
        "Không thể từ chối đơn",
        updateError instanceof Error
          ? updateError.message
          : "Đã xảy ra lỗi khi từ chối đơn App.",
      );
    } finally {
      setIsMutating(false);
    }
  }, [applyOrderUpdate, confirmationNote, selectedOrder, user]);

  const selectedOrderStatus = selectedOrder
    ? getOrderStatusInfo(selectedOrder)
    : null;
  const selectedPayable = selectedOrder ? getOrderPayable(selectedOrder) : 0;
  const selectedShippingFee =
    selectedOrder?.deliveryConfirmation?.shippingFee || 0;
  const selectedStyrofoamBoxFee =
    selectedOrder?.deliveryConfirmation?.styrofoamBox?.reduce(
      (sum, box) => sum + (box.unitPrice || 0) * (box.quantity || 0),
      0,
    ) || 0;
  const selectedOrderCanBePaid =
    selectedOrder?.paymentStatus !== "completed" &&
    selectedOrder?.orderStatus !== "cancelled" &&
    (selectedOrder ? isAppOrderConfirmed(selectedOrder) : false);
  const selectedOrderCanBeEdited =
    canUpdateOrders && selectedOrder?.paymentStatus !== "completed";
  const selectedOrderCanBeDeleted =
    canDeleteOrders && selectedOrder?.paymentStatus !== "completed";
  const activeAdvancedFilterCount = [
    statusFilter !== "all",
    orderTypeFilter !== "all",
    vipFilter !== "all",
    paymentFilter !== "all",
  ].filter(Boolean).length;

  const listHeader = (
    <OrderListFilters
      styles={styles}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      fromDate={fromDate}
      toDate={toDate}
      onFromDateChange={setFromDate}
      onToDateChange={setToDate}
      datePickerTarget={datePickerTarget}
      onDatePickerTargetChange={setDatePickerTarget}
      onDateValueChange={setDateValue}
      sourceFilter={sourceFilter}
      onSourceFilterChange={setSourceFilter}
      appNewOrderCount={appNewOrderCount}
      activeAdvancedFilterCount={activeAdvancedFilterCount}
      isFilterModalVisible={isFilterModalVisible}
      onOpenFilterModal={() => setIsFilterModalVisible(true)}
      filteredOrderCount={filteredOrders.length}
      orderCount={orders.length}
      formatDate={formatDate}
    />
  );

  return (
    <View style={styles.container}>
      <SellerSidebar title="Danh sách đơn hàng" activeFeature="Orderlist" />

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void refreshOrders()}
          >
            <Text style={styles.retryText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.filtersContainer}>{listHeader}</View>

      <FlatList
        style={styles.ordersList}
        data={filteredOrders}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            style={styles.orderItem}
            onPress={() => {
              setSelectedOrder(item);
              setPaymentAmount(
                String(item.customerPay || getOrderPayable(item)),
              );
              setPaymentMethod(item.paymentMethod || "Tiền mặt");
            }}
          >
            <View style={styles.customerRow}>
              <Text style={styles.customerName} numberOfLines={1}>
                {item.customerName || "Khách hàng"} -{" "}
                {item.customerCode || "Chưa có mã"}
              </Text>
              {/* <Text style={styles.customerCode}>{item.customerCode}</Text> */}
            </View>
            <OrderCard order={item} />
            <View style={styles.orderBadges}>
              <Text style={styles.sourceLabel}>
                {item.source === "app" ? "App" : "Web/Admin"}
              </Text>
              {item.isVip ? <Text style={styles.vipLabel}>VIP</Text> : null}
              <Text
                style={[
                  styles.paymentLabel,
                  item.paymentStatus === "completed"
                    ? styles.paymentCompleted
                    : styles.paymentPending,
                ]}
              >
                {item.paymentStatus === "completed"
                  ? "Đã thanh toán"
                  : "Chưa thanh toán"}
              </Text>
            </View>
          </Pressable>
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.loadingContainer}>
              <Loading />
            </View>
          ) : (
            <EmptyState
              title={
                orders.length ? "Không tìm thấy đơn hàng" : "Chưa có đơn hàng"
              }
              description={
                orders.length
                  ? "Thử đổi từ khóa hoặc bộ lọc."
                  : "Các đơn hàng sẽ xuất hiện tại đây."
              }
            />
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refreshOrders()}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        }
        onEndReached={() => void loadMoreOrders()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isLoadingMoreOrders ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={theme.colors.primary} />
            </View>
          ) : undefined
        }
        showsVerticalScrollIndicator={false}
      />

      <Modal
        visible={isFilterModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIsFilterModalVisible(false)}
      >
        <View style={styles.filterOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng bộ lọc"
            style={styles.filterBackdrop}
            onPress={() => setIsFilterModalVisible(false)}
          />
          <View style={styles.filterSheet}>
            <View style={styles.filterHeader}>
              <Text style={styles.filterTitle}>Bộ lọc đơn hàng</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng bộ lọc"
                style={styles.closeButton}
                onPress={() => setIsFilterModalVisible(false)}
              >
                <Ionicons
                  name="close"
                  size={r.ms(22)}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
            </View>
            <ScrollView
              style={styles.filterContent}
              contentContainerStyle={styles.filterContentContainer}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.filterGroup}>
                <Text style={styles.filterGroupTitle}>Trạng thái đơn</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {STATUS_FILTERS.map((filter) => (
                    <FilterChip
                      key={filter.key}
                      label={
                        filter.key === "all"
                          ? `${filter.label} (${orders.length})`
                          : `${filter.label} (${statusCounts[filter.key] || 0})`
                      }
                      active={statusFilter === filter.key}
                      onPress={() => setStatusFilter(filter.key)}
                      styles={styles}
                    />
                  ))}
                </ScrollView>
              </View>
              <View style={styles.filterGroup}>
                <Text style={styles.filterGroupTitle}>Loại đơn</Text>
                <View style={styles.filterOptions}>
                  {(
                    [
                      ["all", "Mọi loại"],
                      ["normal", "Đơn thường"],
                      ["split", "Đơn tách"],
                    ] as const
                  ).map(([key, label]) => (
                    <FilterChip
                      key={key}
                      label={label}
                      active={orderTypeFilter === key}
                      onPress={() => setOrderTypeFilter(key)}
                      styles={styles}
                    />
                  ))}
                </View>
              </View>
              <View style={styles.filterGroup}>
                <Text style={styles.filterGroupTitle}>Khách hàng</Text>
                <View style={styles.filterOptions}>
                  {(
                    [
                      ["all", "VIP + thường"],
                      ["vip", "VIP"],
                      ["normal", "Thường"],
                    ] as const
                  ).map(([key, label]) => (
                    <FilterChip
                      key={key}
                      label={label}
                      active={vipFilter === key}
                      onPress={() => setVipFilter(key)}
                      styles={styles}
                    />
                  ))}
                </View>
              </View>
              <View style={styles.filterGroup}>
                <Text style={styles.filterGroupTitle}>Thanh toán</Text>
                <View style={styles.filterOptions}>
                  {(
                    [
                      ["all", "Mọi thanh toán"],
                      ["pending", "Chưa thanh toán"],
                      ["completed", "Đã thanh toán"],
                    ] as const
                  ).map(([key, label]) => (
                    <FilterChip
                      key={key}
                      label={label}
                      active={paymentFilter === key}
                      onPress={() => setPaymentFilter(key)}
                      styles={styles}
                    />
                  ))}
                </View>
              </View>
            </ScrollView>
            <View style={styles.filterActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.filterResetButton}
                onPress={() => {
                  setStatusFilter("all");
                  setOrderTypeFilter("all");
                  setVipFilter("all");
                  setPaymentFilter("all");
                }}
              >
                <Text style={styles.filterResetText}>Xóa lọc</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.filterDoneButton}
                onPress={() => setIsFilterModalVisible(false)}
              >
                <Text style={styles.filterDoneText}>Xong</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(selectedOrder) && !isAppConfirmationVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSelectedOrder(null)}
      >
        <View style={styles.detailOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng chi tiết đơn hàng"
            style={styles.detailBackdrop}
            onPress={() => setSelectedOrder(null)}
          />
          {selectedOrder ? (
            <View style={styles.detailSheet}>
              <View style={styles.detailHeader}>
                <View style={styles.detailTitleGroup}>
                  <Text style={styles.detailTitle}>
                    Đơn #{selectedOrder.orderId}
                  </Text>
                  {selectedOrderStatus ? (
                    <Text
                      style={[
                        styles.detailStatus,
                        { color: selectedOrderStatus.color },
                      ]}
                    >
                      {displayStatus(getEffectiveOrderStatus(selectedOrder))}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đóng chi tiết"
                  style={styles.closeButton}
                  onPress={() => setSelectedOrder(null)}
                >
                  <Ionicons
                    name="close"
                    size={r.ms(22)}
                    color={theme.colors.textSecondary}
                  />
                </Pressable>
              </View>

              <ScrollView
                style={styles.detailScroll}
                contentContainerStyle={styles.detailContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.infoCard}>
                  <OrderCustomerProfile
                    key={selectedOrder.customerCode}
                    code={selectedOrder.customerCode}
                    name={selectedOrder.customerName}
                    isVip={selectedOrder.isVip}
                  />
                  {selectedOrder.customerLevel2Name ? (
                    <InfoRow
                      label="Khách hàng cấp 2"
                      value={selectedOrder.customerLevel2Name}
                      styles={styles}
                    />
                  ) : null}
                  {selectedOrder.issuedByName || selectedOrder.issuedByCode ? (
                    <InfoRow
                      label="Người xuất hóa đơn"
                      value={`${selectedOrder.issuedByName || ""}${selectedOrder.issuedByCode ? ` · ${selectedOrder.issuedByCode}` : ""}`}
                      styles={styles}
                    />
                  ) : null}
                  <InfoRow
                    label="Ngày đặt"
                    value={formatDate(selectedOrder.orderDate)}
                    styles={styles}
                  />
                  <InfoRow
                    label="Nguồn"
                    value={selectedOrder.source === "app" ? "App" : "Web/Admin"}
                    styles={styles}
                  />
                  <InfoRow
                    label="Thanh toán"
                    value={
                      selectedOrder.paymentStatus === "completed"
                        ? `Đã thanh toán · ${selectedOrder.paymentMethod || "—"}`
                        : "Chưa thanh toán"
                    }
                    styles={styles}
                  />
                  {selectedOrder.address ? (
                    <InfoRow
                      label="Địa chỉ"
                      value={selectedOrder.address}
                      styles={styles}
                    />
                  ) : null}
                </View>

                {selectedOrder.source === "app" ? (
                  <View style={[styles.infoCard, styles.appDeliveryCard]}>
                    <Text style={styles.sectionTitle}>
                      Yêu cầu giao hàng App
                    </Text>
                    <InfoRow
                      label="Địa chỉ nhận"
                      value={
                        selectedOrder.deliveryRequest?.deliveryAddress ||
                        selectedOrder.address ||
                        "—"
                      }
                      styles={styles}
                    />
                    <InfoRow
                      label="Ngày khách yêu cầu"
                      value={
                        selectedOrder.deliveryRequest?.desiredDate
                          ? formatDate(
                              selectedOrder.deliveryRequest.desiredDate,
                            )
                          : "Không yêu cầu"
                      }
                      styles={styles}
                    />
                    <InfoRow
                      label="Khung giờ yêu cầu"
                      value={
                        selectedOrder.deliveryRequest?.desiredTimeSlot ||
                        "Không yêu cầu"
                      }
                      styles={styles}
                    />
                    <InfoRow
                      label="Yêu cầu thêm"
                      value={
                        [
                          selectedOrder.deliveryRequest?.hasIce ? "Có đá" : "",
                          selectedOrder.deliveryRequest?.hasStyrofoamBox
                            ? "Có thùng xốp"
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"
                      }
                      styles={styles}
                    />
                    {selectedOrder.deliveryRequest?.note ||
                    selectedOrder.deliveryRequest?.requestNote ? (
                      <InfoRow
                        label="Ghi chú khách"
                        value={
                          selectedOrder.deliveryRequest.note ||
                          selectedOrder.deliveryRequest.requestNote ||
                          ""
                        }
                        styles={styles}
                      />
                    ) : null}
                    <View style={styles.appConfirmationSummary}>
                      <Text
                        style={[
                          styles.appConfirmationStatus,
                          selectedOrder.deliveryConfirmation?.status ===
                            "confirmed" && styles.appConfirmationStatusSuccess,
                          selectedOrder.deliveryConfirmation?.status ===
                            "changed" && styles.appConfirmationStatusChanged,
                          selectedOrder.deliveryConfirmation?.status ===
                            "cancelled" && styles.appConfirmationStatusRejected,
                        ]}
                      >
                        {formatDeliveryConfirmationStatus(
                          selectedOrder.deliveryConfirmation?.status,
                        )}
                      </Text>
                      {selectedOrder.deliveryConfirmation?.confirmedDate ? (
                        <Text style={styles.appConfirmationText}>
                          Lịch đã chốt:{" "}
                          {formatDate(
                            selectedOrder.deliveryConfirmation.confirmedDate,
                          )}
                          {selectedOrder.deliveryConfirmation.confirmedTimeSlot
                            ? ` · ${selectedOrder.deliveryConfirmation.confirmedTimeSlot}`
                            : ""}
                        </Text>
                      ) : null}
                      {selectedOrder.deliveryConfirmation?.shippingFee ? (
                        <Text style={styles.appConfirmationText}>
                          Phí ship:{" "}
                          {formatPrice(
                            selectedOrder.deliveryConfirmation.shippingFee,
                          )}
                        </Text>
                      ) : null}
                      {selectedOrder.deliveryConfirmation?.styrofoamBox
                        ?.length ? (
                        <Text style={styles.appConfirmationText}>
                          Thùng xốp:{" "}
                          {selectedOrder.deliveryConfirmation.styrofoamBox
                            .map((box) => {
                              const boxName =
                                typeof box.id === "object"
                                  ? box.id.name || box.id.id || "Thùng xốp"
                                  : box.name || box.id || "Thùng xốp";
                              return `${boxName} × ${box.quantity}`;
                            })
                            .join(" · ")}
                        </Text>
                      ) : null}
                      {selectedOrder.deliveryConfirmation?.confirmationNote ||
                      selectedOrder.deliveryConfirmation?.note ? (
                        <Text style={styles.appConfirmationText}>
                          Ghi chú:{" "}
                          {selectedOrder.deliveryConfirmation
                            .confirmationNote ||
                            selectedOrder.deliveryConfirmation.note}
                        </Text>
                      ) : null}
                    </View>
                    {canUpdateOrders &&
                    selectedOrder.orderStatus === "pending" ? (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.appConfirmButton}
                        onPress={() => void openAppConfirmation()}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={r.ms(18)}
                          color={theme.colors.onPrimary}
                        />
                        <Text style={styles.appConfirmButtonText}>
                          Xác nhận đơn App
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                <Text style={styles.sectionTitle}>Sản phẩm</Text>
                {(selectedOrder.items || []).map((item, index) => (
                  <View
                    key={`${item.productId}-${index}`}
                    style={styles.orderLine}
                  >
                    <View style={styles.orderLineInfo}>
                      <Text style={styles.orderLineName}>
                        {item.productName || item.id?.name || "Sản phẩm"}
                      </Text>
                      <Text style={styles.orderLineMeta}>
                        {item.quantity} {item.unit || "đơn vị"} ×{" "}
                        {formatPrice(item.unitPrice)}
                      </Text>
                    </View>
                    <Text style={styles.orderLineTotal}>
                      {formatPrice(item.totalPrice)}
                    </Text>
                  </View>
                ))}

                {selectedOrder.notes ? (
                  <View style={styles.noteCard}>
                    <Text style={styles.infoLabel}>Ghi chú</Text>
                    <Text style={styles.noteText}>{selectedOrder.notes}</Text>
                  </View>
                ) : null}

                <View style={styles.totalCard}>
                  {selectedShippingFee > 0 ? (
                    <InfoRow
                      label="Phí ship"
                      value={formatPrice(selectedShippingFee)}
                      styles={styles}
                    />
                  ) : null}
                  {selectedStyrofoamBoxFee > 0 ? (
                    <InfoRow
                      label="Tiền thùng xốp"
                      value={formatPrice(selectedStyrofoamBoxFee)}
                      styles={styles}
                    />
                  ) : null}
                  <InfoRow
                    label="Tổng tiền"
                    value={formatPrice(selectedPayable)}
                    styles={styles}
                    emphasized
                  />
                  {selectedOrder.paymentStatus === "completed" ? (
                    <>
                      <InfoRow
                        label="Khách đã đưa"
                        value={formatPrice(selectedOrder.customerPay || 0)}
                        styles={styles}
                      />
                      <InfoRow
                        label="Tiền trả lại"
                        value={formatPrice(selectedOrder.refund || 0)}
                        styles={styles}
                      />
                    </>
                  ) : null}
                </View>

                {selectedOrder.source === "app" &&
                !isAppOrderConfirmed(selectedOrder) &&
                selectedOrder.paymentStatus !== "completed" ? (
                  <Text style={styles.appPaymentLock}>
                    Cần xác nhận đơn App trước khi ghi nhận thanh toán.
                  </Text>
                ) : null}

                {canUpdateOrders && selectedOrderCanBePaid && selectedOrder ? (
                  <View style={styles.paymentCard}>
                    <Text style={styles.sectionTitle}>Ghi nhận thanh toán</Text>
                    <Text style={styles.fieldLabel}>Tiền khách đưa</Text>
                    <TextInput
                      accessibilityLabel="Tiền khách đưa"
                      style={styles.paymentInput}
                      value={paymentAmount}
                      onChangeText={(value) =>
                        setPaymentAmount(value.replace(/\D/g, ""))
                      }
                      keyboardType="number-pad"
                      placeholder={String(selectedPayable)}
                      placeholderTextColor={theme.colors.textMuted}
                    />
                    <Text style={styles.fieldLabel}>Phương thức</Text>
                    <View style={styles.paymentMethods}>
                      {(["Tiền mặt", "Chuyển khoản"] as const).map((method) => (
                        <Pressable
                          key={method}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: paymentMethod === method,
                          }}
                          style={[
                            styles.paymentMethod,
                            paymentMethod === method &&
                              styles.paymentMethodActive,
                          ]}
                          onPress={() => setPaymentMethod(method)}
                        >
                          <Text
                            style={[
                              styles.paymentMethodText,
                              paymentMethod === method &&
                                styles.paymentMethodTextActive,
                            ]}
                          >
                            {method}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      style={[
                        styles.primaryAction,
                        isMutating && styles.actionDisabled,
                      ]}
                      disabled={isMutating}
                      onPress={() => void updatePayment()}
                    >
                      <Text style={styles.primaryActionText}>
                        {isMutating ? "Đang lưu..." : "Xác nhận thanh toán"}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {selectedOrderCanBeEdited && selectedOrder ? (
                  <Pressable
                    accessibilityRole="button"
                    style={[
                      styles.editAction,
                      isMutating && styles.actionDisabled,
                    ]}
                    disabled={isMutating}
                    onPress={handleEditOrder}
                  >
                    <Ionicons
                      name="create-outline"
                      size={r.ms(18)}
                      color={theme.colors.primary}
                    />
                    <Text style={styles.editActionText}>
                      Chỉnh sửa đơn hàng
                    </Text>
                  </Pressable>
                ) : null}

                {selectedOrderCanBeDeleted && selectedOrder ? (
                  <Pressable
                    accessibilityRole="button"
                    style={[
                      styles.deleteAction,
                      isMutating && styles.actionDisabled,
                    ]}
                    disabled={isMutating}
                    onPress={confirmDeleteOrder}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={r.ms(18)}
                      color={theme.colors.danger}
                    />
                    <Text style={styles.deleteActionText}>Xóa đơn hàng</Text>
                  </Pressable>
                ) : null}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>

      <Modal
        visible={isAppConfirmationVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIsAppConfirmationVisible(false)}
      >
        <View style={styles.appConfirmationOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng xác nhận đơn App"
            style={styles.detailBackdrop}
            onPress={() => setIsAppConfirmationVisible(false)}
          />
          <View style={styles.appConfirmationSheet}>
            <View style={styles.detailHeader}>
              <View style={styles.detailTitleGroup}>
                <Text style={styles.detailTitle}>Xác nhận đơn hàng App</Text>
                <Text style={styles.appConfirmationSubtitle}>
                  Chốt lịch giao và các chi phí phát sinh
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng xác nhận đơn App"
                style={styles.closeButton}
                onPress={() => setIsAppConfirmationVisible(false)}
              >
                <Ionicons
                  name="close"
                  size={r.ms(22)}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
            </View>

            {selectedOrder ? (
              <>
                <ScrollView
                  style={styles.appConfirmationScroll}
                  contentContainerStyle={styles.appConfirmationContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  <View style={styles.appRequestSummary}>
                    <Text style={styles.appRequestTitle}>
                      Yêu cầu của khách
                    </Text>
                    <Text style={styles.appRequestText}>
                      Ngày:{" "}
                      {selectedOrder.deliveryRequest?.desiredDate
                        ? formatDate(selectedOrder.deliveryRequest.desiredDate)
                        : "Không yêu cầu"}
                      {" · "}
                      Khung giờ:{" "}
                      {selectedOrder.deliveryRequest?.desiredTimeSlot ||
                        "Không yêu cầu"}
                    </Text>
                    {selectedOrder.deliveryRequest?.deliveryAddress ? (
                      <Text style={styles.appRequestText}>
                        Địa chỉ: {selectedOrder.deliveryRequest.deliveryAddress}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.appFormGroup}>
                    <Text style={styles.fieldLabel}>Ngày giao đã chốt *</Text>
                    {Platform.OS === "web" ? (
                      <View style={styles.appDateInput}>
                        <WebDateInput
                          value={confirmedDeliveryDate}
                          onChange={setConfirmedDeliveryDate}
                        />
                      </View>
                    ) : (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          style={styles.appDateButton}
                          onPress={() => setShowAppDatePicker(true)}
                        >
                          <Ionicons
                            name="calendar-outline"
                            size={r.ms(18)}
                            color={theme.colors.primary}
                          />
                          <Text style={styles.appDateButtonText}>
                            {formatDate(confirmedDeliveryDate)}
                          </Text>
                        </Pressable>
                        {showAppDatePicker ? (
                          <DateTimePicker
                            value={confirmedDeliveryDate}
                            mode="date"
                            display={
                              Platform.OS === "ios" ? "spinner" : "default"
                            }
                            onChange={(_, date) => {
                              setShowAppDatePicker(false);
                              if (date) setConfirmedDeliveryDate(date);
                            }}
                          />
                        ) : null}
                      </>
                    )}
                  </View>

                  <View style={styles.appFormGroup}>
                    <Text style={styles.fieldLabel}>Khung giờ giao *</Text>
                    <View style={styles.appTimeSlots}>
                      {(["Sáng", "Chiều", "Tối"] as const).map((slot) => (
                        <Pressable
                          key={slot}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: confirmedTimeSlot === slot,
                          }}
                          style={[
                            styles.appTimeSlot,
                            confirmedTimeSlot === slot &&
                              styles.appTimeSlotActive,
                          ]}
                          onPress={() => setConfirmedTimeSlot(slot)}
                        >
                          <Text
                            style={[
                              styles.appTimeSlotText,
                              confirmedTimeSlot === slot &&
                                styles.appTimeSlotTextActive,
                            ]}
                          >
                            {slot}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {!isCompanyDeliveryAddress(
                    selectedOrder.deliveryRequest?.deliveryAddress,
                  ) ? (
                    <View style={styles.appFormGroup}>
                      <Text style={styles.fieldLabel}>Phí ship</Text>
                      <TextInput
                        accessibilityLabel="Phí ship"
                        style={styles.appFormInput}
                        value={shippingFeeInput}
                        onChangeText={(value) =>
                          setShippingFeeInput(value.replace(/\D/g, ""))
                        }
                        keyboardType="number-pad"
                        placeholder="0"
                        placeholderTextColor={theme.colors.textMuted}
                      />
                    </View>
                  ) : null}

                  {selectedOrder.deliveryRequest?.hasStyrofoamBox ? (
                    <View style={styles.appFormGroup}>
                      <Text style={styles.fieldLabel}>Thùng xốp</Text>
                      {isLoadingStyrofoamProducts ? (
                        <Text style={styles.appConfirmationHint}>
                          Đang tải danh sách thùng xốp...
                        </Text>
                      ) : styrofoamProducts.length === 0 ? (
                        <Text style={styles.appConfirmationHint}>
                          Không tìm thấy sản phẩm thùng xốp.
                        </Text>
                      ) : (
                        <>
                          {styrofoamBoxes.map((box, index) => (
                            <View
                              key={`${box.id}-${index}`}
                              style={styles.styrofoamBoxRow}
                            >
                              <Text style={styles.styrofoamBoxName}>
                                {styrofoamProducts.find(
                                  (product) => product._id === box.id,
                                )?.name || "Chọn loại thùng"}
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Xóa thùng xốp"
                                style={styles.removeBoxButton}
                                onPress={() =>
                                  setStyrofoamBoxes((current) =>
                                    current.filter(
                                      (_, currentIndex) =>
                                        currentIndex !== index,
                                    ),
                                  )
                                }
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={r.ms(17)}
                                  color={theme.colors.danger}
                                />
                              </Pressable>
                              <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.boxProductOptions}
                              >
                                {styrofoamProducts.map((product) => (
                                  <Pressable
                                    key={product._id}
                                    accessibilityRole="button"
                                    accessibilityState={{
                                      selected: box.id === product._id,
                                    }}
                                    style={[
                                      styles.boxProductOption,
                                      box.id === product._id &&
                                        styles.boxProductOptionActive,
                                    ]}
                                    onPress={() =>
                                      setStyrofoamBoxes((current) =>
                                        current.map((item, currentIndex) =>
                                          currentIndex === index
                                            ? {
                                                ...item,
                                                id: product._id,
                                                unitPrice: String(
                                                  getLatestProductPrice(
                                                    product,
                                                  ),
                                                ),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                  >
                                    <Text
                                      style={[
                                        styles.boxProductOptionText,
                                        box.id === product._id &&
                                          styles.boxProductOptionTextActive,
                                      ]}
                                    >
                                      {product.id}
                                    </Text>
                                  </Pressable>
                                ))}
                              </ScrollView>
                              <View style={styles.styrofoamBoxInputs}>
                                <TextInput
                                  accessibilityLabel="Số lượng thùng xốp"
                                  style={styles.boxQuantityInput}
                                  value={box.quantity}
                                  onChangeText={(value) =>
                                    setStyrofoamBoxes((current) =>
                                      current.map((item, currentIndex) =>
                                        currentIndex === index
                                          ? {
                                              ...item,
                                              quantity: value.replace(
                                                /\D/g,
                                                "",
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  keyboardType="number-pad"
                                  placeholder="SL"
                                />
                                <TextInput
                                  accessibilityLabel="Đơn giá thùng xốp"
                                  style={styles.appFormInput}
                                  value={box.unitPrice}
                                  onChangeText={(value) =>
                                    setStyrofoamBoxes((current) =>
                                      current.map((item, currentIndex) =>
                                        currentIndex === index
                                          ? {
                                              ...item,
                                              unitPrice: value.replace(
                                                /\D/g,
                                                "",
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  keyboardType="number-pad"
                                  placeholder="Đơn giá"
                                />
                              </View>
                            </View>
                          ))}
                          <Pressable
                            accessibilityRole="button"
                            style={styles.addBoxButton}
                            onPress={() =>
                              setStyrofoamBoxes((current) => [
                                ...current,
                                { id: "", quantity: "1", unitPrice: "0" },
                              ])
                            }
                          >
                            <Ionicons
                              name="add-circle-outline"
                              size={r.ms(18)}
                              color={theme.colors.primary}
                            />
                            <Text style={styles.addBoxButtonText}>
                              Thêm thùng xốp
                            </Text>
                          </Pressable>
                        </>
                      )}
                    </View>
                  ) : null}

                  <View style={styles.appFormGroup}>
                    <Text style={styles.fieldLabel}>
                      Ghi chú xác nhận / lý do từ chối
                    </Text>
                    <TextInput
                      accessibilityLabel="Ghi chú xác nhận hoặc lý do từ chối"
                      style={[
                        styles.appFormInput,
                        styles.confirmationNoteInput,
                      ]}
                      value={confirmationNote}
                      onChangeText={setConfirmationNote}
                      placeholder="Ghi chú cho khách hàng"
                      placeholderTextColor={theme.colors.textMuted}
                      multiline
                      textAlignVertical="top"
                    />
                  </View>
                </ScrollView>
                <View style={styles.appConfirmationActions}>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.appCancelAction}
                    disabled={isMutating}
                    onPress={() => setIsAppConfirmationVisible(false)}
                  >
                    <Text style={styles.appCancelActionText}>Đóng</Text>
                  </Pressable>
                  {selectedOrder.orderStatus === "pending" ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        style={[
                          styles.appRejectAction,
                          isMutating && styles.actionDisabled,
                        ]}
                        disabled={isMutating}
                        onPress={() => void rejectAppOrder()}
                      >
                        <Text style={styles.appRejectActionText}>Từ chối</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        style={[
                          styles.appConfirmAction,
                          isMutating && styles.actionDisabled,
                        ]}
                        disabled={isMutating}
                        onPress={() => void confirmAppOrder()}
                      >
                        <Text style={styles.appConfirmActionText}>
                          {isMutating ? "Đang lưu..." : "Xác nhận đơn"}
                        </Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function InfoRow({
  label,
  value,
  styles,
  emphasized = false,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
  emphasized?: boolean;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text
        style={[styles.infoValue, emphasized && styles.infoValueEmphasized]}
      >
        {value}
      </Text>
    </View>
  );
}

const createStyles = (
  r: ReturnType<typeof useResponsive>,
  insets: { top: number; bottom: number; left: number; right: number },
) => {
  const horizontalPadding = r.ms(16) + insets.left + insets.right;
  const contentWidth = Math.min(r.width - horizontalPadding, 1000);

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    filtersContainer: {
      width: contentWidth,
      alignSelf: "center",
      paddingTop: r.ms(12),
    },
    ordersList: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      width: contentWidth,
      alignSelf: "center",
      paddingTop: r.ms(12),
      paddingBottom: insets.bottom + r.ms(24),
    },
    filters: {
      marginBottom: r.ms(8),
      gap: r.ms(8),
    },
    searchBox: {
      minHeight: r.ms(46),
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      paddingVertical: r.ms(10),
      color: theme.colors.text,
      fontSize: r.font(14),
    },
    chipRow: {
      alignItems: "center",
      gap: r.ms(8),
      paddingVertical: r.ms(2),
    },
    filterChip: {
      minHeight: r.ms(34),
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(6),
      justifyContent: "center",
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    filterChipWithBadge: {
      paddingHorizontal: r.ms(10),
    },
    filterChipBadge: {
      minWidth: r.ms(18),
      height: r.ms(18),
      paddingHorizontal: r.ms(5),
      borderRadius: theme.radius.pill,
      overflow: "hidden",
      backgroundColor: theme.colors.danger,
      color: theme.colors.onPrimary,
      fontSize: r.font(10),
      fontWeight: "800",
      lineHeight: r.ms(18),
      textAlign: "center",
    },
    filterChipActive: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.primary,
    },
    filterChipText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "600",
    },
    filterChipTextActive: {
      color: theme.colors.onPrimary,
    },
    dateFilterRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
    },
    dateFilterButton: {
      minHeight: r.ms(38),
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(6),
      paddingHorizontal: r.ms(10),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    dateFilterText: {
      color: theme.colors.text,
      fontSize: r.font(12),
      fontWeight: "600",
    },
    clearDateButton: {
      width: r.ms(34),
      alignItems: "center",
      justifyContent: "center",
    },
    webDateInput: {
      minHeight: r.ms(42),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: r.ms(8),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    sourceFilterRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
    },
    sourceChipScroll: {
      flex: 1,
    },
    sourceChipRow: {
      alignItems: "center",
      gap: r.ms(6),
      paddingVertical: r.ms(2),
    },
    filterButton: {
      minHeight: r.ms(36),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(5),
      paddingHorizontal: r.ms(10),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.surface,
    },
    filterButtonActive: {
      backgroundColor: theme.colors.primarySoft,
    },
    filterButtonText: {
      color: theme.colors.primary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    resultCount: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      marginTop: r.ms(3),
      marginBottom: r.ms(2),
    },
    filterOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: r.ms(12),
      backgroundColor: theme.colors.overlay,
    },
    filterBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    filterSheet: {
      width: Math.min(r.width - r.ms(24), 560),
      maxHeight: "88%",
      overflow: "hidden",
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    filterHeader: {
      minHeight: r.ms(58),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: r.ms(16),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    filterTitle: {
      color: theme.colors.text,
      fontSize: r.font(17),
      fontWeight: "800",
    },
    filterContent: {
      flexShrink: 1,
    },
    filterContentContainer: {
      padding: r.ms(16),
      gap: r.ms(18),
    },
    filterGroup: {
      gap: r.ms(8),
    },
    filterGroupTitle: {
      color: theme.colors.text,
      fontSize: r.font(13),
      fontWeight: "700",
    },
    filterOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: r.ms(8),
    },
    filterActions: {
      flexDirection: "row",
      gap: r.ms(10),
      padding: r.ms(14),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    filterResetButton: {
      minHeight: r.ms(42),
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    filterResetText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(13),
      fontWeight: "700",
    },
    filterDoneButton: {
      minHeight: r.ms(42),
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    filterDoneText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(13),
      fontWeight: "700",
    },
    loadingContainer: {
      height: Math.max(r.height * 0.45, r.ms(220)),
    },
    errorBanner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: r.ms(8),
      padding: r.ms(12),
      backgroundColor: theme.colors.dangerBg,
    },
    errorText: {
      flex: 1,
      color: theme.colors.danger,
      fontSize: r.font(13),
    },
    retryText: {
      color: theme.colors.primary,
      fontSize: r.font(13),
      fontWeight: "700",
    },
    orderItem: {
      marginBottom: r.ms(12),
    },
    customerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: r.ms(8),
      marginBottom: r.ms(6),
      paddingHorizontal: r.ms(2),
    },
    customerName: {
      flex: 1,
      color: theme.colors.text,
      fontSize: r.font(14),
      fontWeight: "700",
    },
    customerCode: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
    },
    orderBadges: {
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(7),
      marginTop: r.ms(6),
      paddingHorizontal: r.ms(2),
    },
    sourceLabel: {
      color: theme.colors.textSecondary,
      fontSize: r.font(11),
    },
    vipLabel: {
      color: theme.colors.primary,
      fontSize: r.font(11),
      fontWeight: "800",
    },
    paymentLabel: {
      marginLeft: "auto",
      fontSize: r.font(11),
      fontWeight: "700",
    },
    paymentCompleted: {
      color: theme.colors.success,
    },
    paymentPending: {
      color: theme.colors.danger,
    },
    detailOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: r.ms(12),
      backgroundColor: theme.colors.overlay,
    },
    detailBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    detailSheet: {
      width: Math.min(r.width - r.ms(24), 720),
      maxHeight: "92%",
      overflow: "hidden",
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    detailHeader: {
      minHeight: r.ms(60),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: r.ms(16),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    detailTitleGroup: {
      flex: 1,
      gap: r.ms(3),
    },
    detailTitle: {
      color: theme.colors.text,
      fontSize: r.font(17),
      fontWeight: "800",
    },
    detailStatus: {
      fontSize: r.font(12),
      fontWeight: "700",
    },
    closeButton: {
      width: r.ms(38),
      height: r.ms(38),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surfaceMuted,
    },
    detailScroll: {
      flexShrink: 1,
    },
    detailContent: {
      padding: r.ms(16),
      paddingBottom: insets.bottom + r.ms(24),
      gap: r.ms(12),
    },
    appDeliveryCard: {
      gap: r.ms(4),
      borderWidth: 1,
      borderColor: theme.colors.primarySoft,
    },
    appConfirmationSummary: {
      gap: r.ms(4),
      marginTop: r.ms(6),
      paddingTop: r.ms(8),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    appConfirmationStatus: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "800",
    },
    appConfirmationStatusSuccess: {
      color: theme.colors.success,
    },
    appConfirmationStatusChanged: {
      color: theme.colors.primary,
    },
    appConfirmationStatusRejected: {
      color: theme.colors.danger,
    },
    appConfirmationText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
    },
    appConfirmButton: {
      minHeight: r.ms(42),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(7),
      marginTop: r.ms(8),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    appConfirmButtonText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(13),
      fontWeight: "800",
    },
    appConfirmationOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: r.ms(12),
      backgroundColor: theme.colors.overlay,
    },
    appConfirmationSheet: {
      width: Math.min(r.width - r.ms(24), 560),
      maxHeight: "92%",
      overflow: "hidden",
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
      ...theme.shadow.card,
    },
    appConfirmationSubtitle: {
      color: theme.colors.textSecondary,
      fontSize: r.font(11),
    },
    appConfirmationScroll: {
      flexShrink: 1,
    },
    appConfirmationContent: {
      padding: r.ms(16),
      gap: r.ms(14),
    },
    appRequestSummary: {
      gap: r.ms(4),
      padding: r.ms(10),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primarySoft,
    },
    appRequestTitle: {
      color: theme.colors.primary,
      fontSize: r.font(12),
      fontWeight: "800",
    },
    appRequestText: {
      color: theme.colors.text,
      fontSize: r.font(12),
    },
    appFormGroup: {
      gap: r.ms(7),
    },
    appDateInput: {
      minHeight: r.ms(42),
      justifyContent: "center",
      paddingHorizontal: r.ms(8),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    appDateButton: {
      minHeight: r.ms(42),
      flexDirection: "row",
      alignItems: "center",
      gap: r.ms(8),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    appDateButtonText: {
      color: theme.colors.text,
      fontSize: r.font(13),
      fontWeight: "600",
    },
    appTimeSlots: {
      flexDirection: "row",
      gap: r.ms(8),
    },
    appTimeSlot: {
      minHeight: r.ms(40),
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    appTimeSlotActive: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.primarySoft,
    },
    appTimeSlotText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    appTimeSlotTextActive: {
      color: theme.colors.primary,
    },
    appFormInput: {
      minHeight: r.ms(42),
      flex: 1,
      paddingHorizontal: r.ms(10),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      color: theme.colors.text,
      fontSize: r.font(13),
    },
    confirmationNoteInput: {
      minHeight: r.ms(78),
      paddingTop: r.ms(10),
    },
    appConfirmationHint: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
    },
    styrofoamBoxRow: {
      gap: r.ms(8),
      padding: r.ms(10),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
    },
    styrofoamBoxName: {
      flex: 1,
      color: theme.colors.text,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    removeBoxButton: {
      position: "absolute",
      top: r.ms(6),
      right: r.ms(6),
      zIndex: 1,
      width: r.ms(30),
      height: r.ms(30),
      alignItems: "center",
      justifyContent: "center",
    },
    boxProductOptions: {
      alignItems: "center",
      gap: r.ms(6),
      paddingRight: r.ms(34),
    },
    boxProductOption: {
      minHeight: r.ms(32),
      justifyContent: "center",
      paddingHorizontal: r.ms(9),
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    boxProductOptionActive: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.primary,
    },
    boxProductOptionText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(11),
      fontWeight: "600",
    },
    boxProductOptionTextActive: {
      color: theme.colors.onPrimary,
    },
    styrofoamBoxInputs: {
      flexDirection: "row",
      gap: r.ms(8),
    },
    boxQuantityInput: {
      width: r.ms(68),
      minHeight: r.ms(42),
      paddingHorizontal: r.ms(8),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      color: theme.colors.text,
      fontSize: r.font(13),
      textAlign: "center",
    },
    addBoxButton: {
      minHeight: r.ms(38),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(6),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.primary,
      borderStyle: "dashed",
    },
    addBoxButtonText: {
      color: theme.colors.primary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    appConfirmationActions: {
      flexDirection: "row",
      gap: r.ms(7),
      padding: r.ms(12),
      paddingBottom: insets.bottom + r.ms(12),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    appCancelAction: {
      minHeight: r.ms(42),
      flex: 0.8,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    appCancelActionText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    appRejectAction: {
      minHeight: r.ms(42),
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.danger,
      backgroundColor: theme.colors.dangerBg,
    },
    appRejectActionText: {
      color: theme.colors.danger,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    appConfirmAction: {
      minHeight: r.ms(42),
      flex: 1.2,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    appConfirmActionText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(12),
      fontWeight: "800",
    },
    infoCard: {
      padding: r.ms(12),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
    },
    infoRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: r.ms(12),
      paddingVertical: r.ms(5),
    },
    infoLabel: {
      flex: 1,
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
    },
    infoValue: {
      flex: 1.4,
      color: theme.colors.text,
      fontSize: r.font(12),
      fontWeight: "600",
      textAlign: "right",
    },
    infoValueEmphasized: {
      color: theme.colors.primary,
      fontSize: r.font(15),
      fontWeight: "800",
    },
    sectionTitle: {
      color: theme.colors.text,
      fontSize: r.font(15),
      fontWeight: "800",
      marginTop: r.ms(2),
    },
    orderLine: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: r.ms(10),
      paddingVertical: r.ms(10),
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    orderLineInfo: {
      flex: 1,
    },
    orderLineName: {
      color: theme.colors.text,
      fontSize: r.font(13),
      fontWeight: "700",
    },
    orderLineMeta: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      marginTop: r.ms(3),
    },
    orderLineTotal: {
      color: theme.colors.text,
      fontSize: r.font(13),
      fontWeight: "700",
    },
    noteCard: {
      padding: r.ms(12),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
      gap: r.ms(5),
    },
    noteText: {
      color: theme.colors.text,
      fontSize: r.font(13),
    },
    totalCard: {
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primarySoft,
    },
    paymentCard: {
      padding: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: r.ms(8),
    },
    appPaymentLock: {
      padding: r.ms(10),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.dangerBg,
      color: theme.colors.danger,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    fieldLabel: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "600",
    },
    paymentInput: {
      minHeight: r.ms(44),
      paddingHorizontal: r.ms(12),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.background,
      color: theme.colors.text,
      fontSize: r.font(15),
      fontWeight: "700",
    },
    paymentMethods: {
      flexDirection: "row",
      gap: r.ms(8),
    },
    paymentMethod: {
      flex: 1,
      minHeight: r.ms(40),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    paymentMethodActive: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.primarySoft,
    },
    paymentMethodText: {
      color: theme.colors.textSecondary,
      fontSize: r.font(12),
      fontWeight: "700",
    },
    paymentMethodTextActive: {
      color: theme.colors.primary,
    },
    primaryAction: {
      minHeight: r.ms(46),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
    },
    primaryActionText: {
      color: theme.colors.onPrimary,
      fontSize: r.font(14),
      fontWeight: "800",
    },
    actionDisabled: {
      opacity: 0.6,
    },
    editAction: {
      minHeight: r.ms(44),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(8),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.primaryBorder,
      backgroundColor: theme.colors.primarySoft,
    },
    editActionText: {
      color: theme.colors.primary,
      fontSize: r.font(13),
      fontWeight: "800",
    },
    deleteAction: {
      minHeight: r.ms(44),
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: r.ms(8),
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.danger,
      backgroundColor: theme.colors.dangerBg,
    },
    deleteActionText: {
      color: theme.colors.danger,
      fontSize: r.font(13),
      fontWeight: "800",
    },
  });
};

export type OrderListStyles = ReturnType<typeof createStyles>;
