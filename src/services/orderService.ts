import { apiClient } from './api';
import { Order, CreateOrderRequest, UpdateOrderRequest } from '../types';

export const orderService = {
  // Toàn bộ đơn hàng (dành cho admin) — ứng với OrderController.getOrders
  async getOrders(): Promise<Order[]> {
    return apiClient.get('/order', { timeout: 30000 });
  },

  // Đơn hàng của 1 khách hàng — ứng với OrderController.getOrdersByCustomerCode
  // Customer-facing screens use this; admin/Seller order lists use getOrders().
  async getOrdersByCustomerCode(customerCode: string): Promise<Order[]> {
    return apiClient.get(`/order/by-customer/${customerCode}`);
  },

  // Chi tiết 1 đơn — ứng với OrderController.getOrderById
  async getOrderById(id: string): Promise<Order> {
    return apiClient.get(`/order/${id}`);
  },

  // Tạo đơn mới — ứng với OrderController.createOrder
  async createOrder(payload: CreateOrderRequest): Promise<Order> {
    return apiClient.post('/order', payload, {
      headers: { 'X-Client-Source': 'seller' },
    });
  },

  async createOrderFromApp(payload: CreateOrderRequest): Promise<Order> {
    return apiClient.post('/order/createOrderApp', payload);
  },

  async updateOrder(orderId: string, payload: UpdateOrderRequest): Promise<Order> {
    return apiClient.put(`/order/${orderId}`, payload);
  },

  async deleteOrder(orderId: string): Promise<{ message: string }> {
    return apiClient.delete(`/order/${encodeURIComponent(orderId)}`);
  },

  async cancelOrder(orderId: string, customerCode: string): Promise<Order> {
    return apiClient.patch(`/order/${orderId}/cancel`, { customerCode });
  },
};
