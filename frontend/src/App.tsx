import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppShell } from "./components/shell/AppShell";
import { Catalog } from "./pages/catalog/Catalog";
import { Conversations } from "./pages/conversations/Conversations";
import { QuoteHistory } from "./pages/history/QuoteHistory";
import { Home } from "./pages/home/Home";
import { Landing } from "./pages/landing/Landing";
import { Login } from "./pages/login/Login";
import { Orders } from "./pages/orders/Orders";
import { Settings } from "./pages/settings/Settings";
import { Review } from "./pages/review/Review";
import { useAuth } from "./lib/AuthContext";
import { useTheme } from "./lib/useTheme";

function App() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const { state } = useLocation();

  return (
    <Routes>
      <Route path="/" element={<Landing theme={theme} onToggleTheme={toggleTheme} />} />
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={state?.from ?? "/home"} replace /> : <Login />}
      />
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/home" element={<Home />} />
        <Route path="/review" element={<Review />} />
        <Route path="/inbox/:id?" element={<Conversations />} />
        <Route path="/quotes" element={<QuoteHistory />} />
        <Route path="/orders/:id?" element={<Orders />} />
        <Route path="/catalog" element={<Catalog />} />
        <Route path="/settings" element={<Settings theme={theme} onToggleTheme={toggleTheme} />} />
      </Route>
    </Routes>
  );
}

export default App;
