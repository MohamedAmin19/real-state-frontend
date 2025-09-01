import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import MapView from "./components/MapView";
import CompoundView from "./components/CompoundView";
import FloorView from "./components/FloorView";
import BuildingView from "./components/BuildingView";
import AuthProvider from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import TestPage from "./pages/TestPage";
import AuthHeader from "./components/AuthHeader";
import IdleLogoutWatcher from "./components/IdleLogoutWatcher";

// Optional: a simple 403 page
const NotAuthorized = () => <div style={{ padding: 24 }}>Not authorized</div>;

const App = () => {
  return (
    <AuthProvider>
      <Router>
        <IdleLogoutWatcher />
        <AuthHeader />
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/test" element={<TestPage />} />
          <Route path="/403" element={<NotAuthorized />} />

          {/* Protected routes (require login) */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MapView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/compound"
            element={
              <ProtectedRoute>
                <CompoundView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/building"
            element={
              <ProtectedRoute>
                <BuildingView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/floor"
            element={
              <ProtectedRoute>
                <FloorView />
              </ProtectedRoute>
            }
          />
        </Routes>
      </Router>
    </AuthProvider>
  );
};

export default App;
