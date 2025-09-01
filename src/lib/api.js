import axios from "axios";
import { auth } from "./firebase";

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:8080",
});

api.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 🔒 logout on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error?.response?.status === 401) {
      try { await auth.signOut(); } catch {}
      // Optional: hard redirect; or use a shared history/navigation helper
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export default api;
