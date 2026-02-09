import { ApiResponse } from '../types/api';
import { AuthResponse, LoginForm, RegisterForm, User } from '../types';
import { get, post } from './api';
import { logger } from '../utils/logger';

const unwrap = <T>(r: ApiResponse<T>): T => r.data;

export const userService = {
  login: async (data: LoginForm): Promise<AuthResponse> => {
    try {
      const res = await post<ApiResponse<AuthResponse>>('/api/auth/login', data);
      return unwrap(res);
    } catch (error) {
      logger.error('Login error:', error);
      throw error;
    }
  },

  register: async (data: RegisterForm): Promise<AuthResponse> => {
    try {
      const res = await post<ApiResponse<AuthResponse>>('/api/auth/register', data);
      return unwrap(res);
    } catch (error) {
      logger.error('Register error:', error);
      throw error;
    }
  },

  me: async (): Promise<User> => {
    try {
      const res = await get<ApiResponse<User>>('/api/auth/me');
      return unwrap(res);
    } catch (error) {
      logger.error('Get current user error:', error);
      throw error;
    }
  },

  getAll: async (): Promise<User[]> => {
    try {
      const res = await get<ApiResponse<User[]>>('/users');
      return unwrap(res);
    } catch (error) {
      logger.error('Get all users error:', error);
      throw error;
    }
  },

  getById: async (id: number): Promise<User> => {
    try {
      const res = await get<ApiResponse<User>>(`/users/${id}`);
      return unwrap(res);
    } catch (error) {
      logger.error('Get user by id error:', error);
      throw error;
    }
  },

  create: async (data: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> => {
    try {
      const res = await post<ApiResponse<User>>('/users', data);
      return unwrap(res);
    } catch (error) {
      logger.error('Create user error:', error);
      throw error;
    }
  },

  update: async (id: number, data: Partial<User>): Promise<User> => {
    try {
      const res = await post<ApiResponse<User>>(`/users/${id}`, data);
      return unwrap(res);
    } catch (error) {
      logger.error('Update user error:', error);
      throw error;
    }
  },

  delete: async (id: number): Promise<void> => {
    try {
      await post<ApiResponse<void>>(`/users/${id}/delete`);
    } catch (error) {
      logger.error('Delete user error:', error);
      throw error;
    }
  },
}; 