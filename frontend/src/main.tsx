import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App.tsx";
import { ConfirmProvider } from "./components/Confirm.tsx";
import { ToastProvider } from "./components/Toast.tsx";
import "./index.css";
import { AuthProvider } from "./lib/AuthContext.tsx";
import { I18nProvider } from "./lib/i18n/I18nContext.tsx";

// One quick retry: the default three hide an error behind "loading" for 7 seconds.
// "always": offline, an action fails with a message instead of waiting without a word.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, retryDelay: 500, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

// A data router, because only that one can hold a navigation (see useUnsavedGuard).
const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <ConfirmProvider>
        <App />
      </ConfirmProvider>
    ),
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
);
