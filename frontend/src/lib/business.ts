import { api } from "./api";

export const AGENT_MODES = ["ask_always", "careful", "balanced"] as const;
export type AgentMode = (typeof AGENT_MODES)[number];

export type Me = {
  id: string;
  email: string;
  name: string;
  agent_enabled: boolean;
  agent_mode: AgentMode;
};

export type MeUpdate = Partial<Pick<Me, "name" | "agent_enabled" | "agent_mode">>;

export const meApi = {
  get: () => api.get<Me>("/api/v1/auth/users/me"),
  update: (changes: MeUpdate) => api.patch<Me>("/api/v1/auth/users/me", changes),
};
