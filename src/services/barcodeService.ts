import { apiClient } from './api';
import { isAxiosError } from 'axios';

export interface CustomerData {
  code: string;
  name: string;
  address: string;
  nghiviec: boolean;
  isVip?: boolean;
  customerLevel2Name?: string;
}

export class CustomerCodeNotFoundError extends Error {
  constructor() {
    super('Employee code not found');
    this.name = 'CustomerCodeNotFoundError';
  }
}

export const barcodeService = {
  async getCustomerForOrder(code: string): Promise<CustomerData> {
    try {
      const vip = await apiClient.get<Omit<CustomerData, "nghiviec">>(
        `/vip/code/${encodeURIComponent(code)}`,
      );
      return { ...vip, nghiviec: false, isVip: true };
    } catch (error) {
      if (!isAxiosError(error) || error.response?.status !== 404) {
        throw new Error(
          error instanceof Error ? error.message : "Failed to get customer data",
        );
      }

      const customer = await this.getCustomerByBarcode(code);
      return { ...customer, isVip: false };
    }
  },

  async getCustomerByBarcode(code: string): Promise<CustomerData> {
    try {
      const response = await apiClient.get<CustomerData>(
        `/customer/${encodeURIComponent(code)}`,
      );
      return response;
    } catch (error: any) {
      if (isAxiosError(error) && error.response?.status === 404) {
        throw new CustomerCodeNotFoundError();
      }
      throw new Error(error.message || 'Failed to get customer data');
    }
  },
};
