import { apiClient } from './api';

export interface CustomerNotification {
  _id: string;
  type: string;
  title: string;
  orderId: string;
  order: string;
  customerCode: string;
  createdAt: string;
}

interface UnreadNotificationCountResponse {
  count: number;
}

export const notificationService = {
  async getByCustomerCode(customerCode: string): Promise<CustomerNotification[]> {
    return apiClient.get<CustomerNotification[]>(
      `/notifications/customer/${encodeURIComponent(customerCode)}`,
    );
  },

  async getUnreadCount(): Promise<number> {
    const response = await apiClient.get<UnreadNotificationCountResponse>(
      "/notifications/unread-count",
    );
    return response.count;
  },

  async markOrderAsRead(orderId: string): Promise<void> {
    await apiClient.patch(
      `/notifications/order/${encodeURIComponent(orderId)}/read`,
    );
  },
};