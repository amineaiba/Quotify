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

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

const REFRESH_TOKEN_KEY = "quotify-refresh-token";
const JWT_PATH = "/api/v1/auth/jwt";

let accessToken: string | null = null;
let sessionEnded = () => {};
let renewal: Promise<boolean> | null = null;

const storedToken = () => localStorage.getItem(REFRESH_TOKEN_KEY);
export const hasSession = () => storedToken() !== null;

export function startSession(tokens: TokenPair) {
  accessToken = tokens.access_token;
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
}

/** Forgets the session and returns its refresh token, to revoke it. */
export function endSession() {
  const stored = storedToken();
  accessToken = null;
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  return stored;
}

/** Called when the server refuses to renew the session. */
export function onSessionEnded(callback: () => void) {
  sessionEnded = callback;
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

/** Trades the stored refresh token for a new session. False when the server refuses it. */
async function renew(): Promise<boolean> {
  // Read inside the lock: another tab may have just replaced it.
  const stored = storedToken();
  if (stored) {
    const res = await send(`${JWT_PATH}/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: stored }),
    });
    // Logged out while waiting: do not bring the session back.
    if (storedToken() !== stored) return false;
    if (res.ok) {
      startSession(await res.json());
      return true;
    }
    if (res.status !== 401) throw new ApiError(res.status, await parseErrorDetail(res));
  }
  endSession();
  sessionEnded();
  return false;
}

/** A refresh token works once: requests share one renewal, and tabs take turns. */
function renewSession() {
  // Locks need https or localhost; elsewhere only this tab is protected.
  renewal ??= Promise.resolve(
    navigator.locks ? navigator.locks.request("quotify-session", renew) : renew(),
  ).finally(() => {
    renewal = null;
  });
  return renewal;
}

/** Every request with the session: renews an expired login once, then repeats the call. */
async function sendAuthed(path: string, init?: RequestInit): Promise<Response> {
  if (path.startsWith(JWT_PATH)) return check(await sendWithToken(path, init));

  if (!accessToken && hasSession()) await renewSession();
  const used = accessToken;
  let res = await sendWithToken(path, init);
  if (res.status === 401 && used) {
    // Another request may have renewed it already.
    if (accessToken !== used || (await renewSession())) res = await sendWithToken(path, init);
  }
  return check(res);
}

function sendWithToken(path: string, init?: RequestInit) {
  return send(path, {
    ...init,
    headers: {
      // The browser writes the header of a file upload itself, with its boundary.
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init?.headers,
    },
  });
}

async function check(res: Response): Promise<Response> {
  if (!res.ok) throw new ApiError(res.status, await parseErrorDetail(res));
  return res;
}

async function read<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return read<T>(await sendAuthed(path, init));
}

/** For the one endpoint (jwt/login) that speaks OAuth2 form-encoding, not JSON. */
async function requestForm<T>(path: string, fields: Record<string, string>): Promise<T> {
  const res = await send(path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
  return read<T>(await check(res));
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
