import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppShell } from "./components/shell/AppShell";
import { Catalog } from "./pages/catalog/Catalog";
import { Conversations } from "./pages/conversations/Conversations";
import { Thread } from "./pages/conversations/Thread";
import { QuoteHistory } from "./pages/history/QuoteHistory";
import { Home } from "./pages/home/Home";
import { Landing } from "./pages/landing/Landing";
import { Login } from "./pages/login/Login";
import { Review } from "./pages/review/Review";
import { useAuth } from "./lib/AuthContext";
import { useTheme } from "./lib/useTheme";

function App() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, isLoading } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<Landing theme={theme} onToggleTheme={toggleTheme} />} />
      <Route
        path="/login"
        element={isAuthenticated && !isLoading ? <Navigate to="/home" replace /> : <Login />}
      />
      <Route
        element={
          <ProtectedRoute>
            <AppShell theme={theme} onToggleTheme={toggleTheme} />
          </ProtectedRoute>
        }
      >
        <Route path="/home" element={<Home />} />
        <Route path="/review" element={<Review />} />
        <Route path="/inbox" element={<Conversations />} />
        <Route path="/inbox/:id" element={<Thread />} />
        <Route path="/quotes" element={<QuoteHistory />} />
        <Route path="/catalog" element={<Catalog />} />
      </Route>
    </Routes>
  );
}

export default App;
