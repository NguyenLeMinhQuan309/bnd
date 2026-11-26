/**
 * Authentication Types
 */

export interface AuthUser {
  _id?: string;
  code: string;
  name?: string;
  address?: string;
  nghiviec?: boolean;
  roleCode?: string;
  roleLevel?: number;
  permissions?: string[];
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: AuthUser;
  token: string;
  refreshToken?: string;
}

export interface RegisterRequest {
  code: string;
  password: string;
}

export interface RegisterResponse {
  user: AuthUser;
  token: string;
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
