import { api } from "./api";

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

export const authApi = {
  register: (fields: { email: string; password: string; name: string }) =>
    api.post<void>("/api/v1/auth/register", fields),
  login: (email: string, password: string) =>
    api.postForm<TokenPair>("/api/v1/auth/jwt/login", { username: email, password }),
  refresh: (refreshToken: string) =>
    api.post<TokenPair>("/api/v1/auth/jwt/refresh", { refresh_token: refreshToken }),
  logout: (refreshToken: string) =>
    api.post<void>("/api/v1/auth/jwt/logout", { refresh_token: refreshToken }),
};
