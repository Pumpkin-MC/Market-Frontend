import { createContext, useContext } from 'react';

export type UserRole = 'user' | 'admin' | 'moderator' | 'reviewer';

/** Session user, decoded from the JWT issued by `/user/me` and the login endpoints. */
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  stripe_ready?: boolean | null;
  totp_enabled?: boolean | null;
  passkey_count?: number;
  has_passkey?: boolean | null;
  plugin_count: number;
  country?: string | null;
  preferred_language?: string | null;
  is_developer?: boolean | null;
  avatar_url?: string | null;
  session_id?: string | null;
  scopes?: string[] | null;
  exp: number;
}

export interface AuthContextValue {
  user: AuthUser | null;
  login: (token: string) => void;
  logout: () => Promise<void>;
  loading: boolean;
  authError: boolean;
  refreshUser: () => Promise<AuthUser | null>;
  retryAuth: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue>(null!);
export const useAuth = () => useContext(AuthContext);
