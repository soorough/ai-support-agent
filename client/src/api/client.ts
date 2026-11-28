import axios, { AxiosError } from "axios";

/**
 * All requests go to /api on the same origin (Vite proxy in dev, nginx in Docker,
 * Vercel rewrites in production). The JWT lives in an httpOnly cookie, so the
 * browser attaches it automatically and page scripts can never read it.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  withCredentials: true,
  timeout: 60_000,
  headers: { "Content-Type": "application/json" },
});

let onUnauthorized: (() => void) | null = null;

/** Lets the auth layer react when any request finds the session has expired. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    const url = error.config?.url ?? "";
    if (error.response?.status === 401 && !url.startsWith("/auth/")) {
      onUnauthorized?.();
    }
    return Promise.reject(error);
  },
);

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
    if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
    if (!error.response) return "Can't reach the server. Check your connection.";
  }
  return fallback;
}
