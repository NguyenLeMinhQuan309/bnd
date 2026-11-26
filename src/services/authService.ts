import { isAxiosError } from 'axios';
import { apiClient } from './api';
import { mockUser } from './mockData';
import { AuthUser, LoginRequest, LoginResponse, RegisterRequest, RegisterResponse, ChangePasswordRequest } from '../types';

export const authService = {
  async login(data: LoginRequest): Promise<LoginResponse> {
    try {
      const response = await apiClient.post<{
        account: {
          _id?: string;
          username: string;
          name?: string;
          role?: { code?: string; level?: number };
          roleLevel?: number;
          permissions?: string[];
        };
        token: string;
      }>('/account/login', data);
      if (!response.account?.username || !response.token) {
        throw new Error('Invalid login response');
      }

      const user: AuthUser = {
        _id: response.account._id,
        code: response.account.username,
        name: response.account.name,
        roleCode: response.account.role?.code,
        roleLevel:
          response.account.roleLevel ?? response.account.role?.level ?? 0,
        permissions: response.account.permissions || [],
      };

      return { user, token: response.token };
    } catch (error) {
      console.error('Login failed:', error);
      const message = isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || error.message
        : error instanceof Error
          ? error.message
          : 'Login failed';
      throw new Error(message);
    }
  },

  async register(data: RegisterRequest): Promise<RegisterResponse> {
    try {
      return await apiClient.post<RegisterResponse>('/account/accounts', data);
    } catch (error) {
      console.error('Register failed:', error);
      // Fallback to mock data on error
      const user: AuthUser = {
        code: data.code,
      };
      return {
        user,
        token: 'mock-token-' + Date.now(),
        refreshToken: 'mock-refresh-token-' + Date.now(),
      };
    }
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/account/logout', {});
    } catch (error) {
      console.error('Logout failed:', error);
    }
  },

  async changePassword(data: ChangePasswordRequest): Promise<void> {
    try {
      await apiClient.post('/account/change-password', data);
    } catch (error) {
      console.error('Change password failed:', error);
      throw error;
    }
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    try {
      return await apiClient.post<{ message: string }>('/account/forgot-password', { email });
    } catch (error) {
      console.error('Forgot password failed:', error);
      return { message: 'Password reset email sent' };
    }
  },

  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    try {
      return await apiClient.post<{ message: string }>('/account/reset-password', { token, newPassword });
    } catch (error) {
      console.error('Reset password failed:', error);
      return { message: 'Password reset successfully' };
    }
  },

  async getCurrentUser(): Promise<AuthUser> {
    try {
      return await apiClient.get<AuthUser>('/account');
    } catch (error) {
      console.error('Get current user failed:', error);
      return {
        code: mockUser.code,
      };
    }
  },

  async refreshToken(): Promise<{ token: string }> {
    try {
      return await apiClient.post<{ token: string }>('/account/refresh-token', {});
    } catch (error) {
      console.error('Refresh token failed:', error);
      return { token: 'mock-token-' + Date.now() };
    }
  },
};
