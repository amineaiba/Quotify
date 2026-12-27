import { api, type TokenPair } from "./api";

export const authApi = {
  register: (fields: { email: string; password: string; name: string }) =>
    api.post<void>("/api/v1/auth/register", fields),
  login: (email: string, password: string) =>
    api.postForm<TokenPair>("/api/v1/auth/jwt/login", { username: email, password }),
  logout: (refreshToken: string) =>
    api.post<void>("/api/v1/auth/jwt/logout", { refresh_token: refreshToken }),
};
