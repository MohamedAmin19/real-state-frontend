import useAutoLogout from "../hooks/useAutoLogout";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function IdleLogoutWatcher() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  useAutoLogout({
    idleMinutes: 30,       // ⬅️ change to your preferred idle timeout
    maxAgeMinutes: null,    // ⬅️ or null to disable max-age enforcement
    onLogout: async () => {
      if (user) {
        await logout();
        nav("/login");
      }
    },
  });

  return null; // nothing to render
}
