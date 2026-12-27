const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

/** Set by AuthContext on login/refresh/logout; read here so every request carries it. */
let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** The error code, when the backend sends one. The dashboard words the message itself. */
async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const { detail } = await res.json();
    return typeof detail === "string" ? detail : "";
  } catch {
    return "";
  }
}

/** fetch that turns a network failure (server down, offline) into an ApiError. */
async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(0, "");
  }
}

async function sendAuthed(path: string, init?: RequestInit): Promise<Response> {
  const res = await send(path, {
    ...init,
    headers: {
      // The browser writes the header of a file upload itself, with its boundary.
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) throw new ApiError(res.status, await parseErrorDetail(res));
  return res;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await sendAuthed(path, init);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** For the one endpoint (jwt/login) that speaks OAuth2 form-encoding, not JSON. */
async function requestForm<T>(path: string, fields: Record<string, string>): Promise<T> {
  const res = await send(path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });

  if (!res.ok) throw new ApiError(res.status, await parseErrorDetail(res));
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  getFile: async (path: string) => (await sendAuthed(path)).blob(),
  postFile: <T>(path: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<T>(path, { method: "POST", body });
  },
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  postForm: <T>(path: string, fields: Record<string, string>) => requestForm<T>(path, fields),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
