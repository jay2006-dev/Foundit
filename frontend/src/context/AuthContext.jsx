import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "info") => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((curr) => (curr && Date.now() - curr.id >= 3800 ? null : curr));
    }, 4000);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!localStorage.getItem("foundit_token")) {
      setNotifications([]);
      return;
    }
    try {
      const { data } = await api.get("/notifications");
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      setNotifications([]);
    }
  }, []);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem("foundit_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
      await refreshNotifications();
    } catch {
      localStorage.removeItem("foundit_token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    loadUser();
    const handleUnauth = () => {
      setUser(null);
      setNotifications([]);
    };
    window.addEventListener("recoverai:unauthorized", handleUnauth);
    return () => window.removeEventListener("recoverai:unauthorized", handleUnauth);
  }, [loadUser]);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("foundit_token", data.access_token);
    setUser(data.user);
    await refreshNotifications();
    showToast(`Welcome back, ${data.user.full_name}`, "success");
    return data.user;
  };

  const signup = async (full_name, email, password) => {
    const { data } = await api.post("/auth/signup", { full_name, email, password });
    localStorage.setItem("foundit_token", data.access_token);
    setUser(data.user);
    await refreshNotifications();
    showToast("Account created successfully", "success");
    return data.user;
  };

  const demoLogin = async (roleKey) => {
    try {
      const { data } = await api.post(`/auth/demo-login/${roleKey}`);
      localStorage.setItem("foundit_token", data.access_token);
      setUser(data.user);
      await refreshNotifications();
      showToast(`Switched to ${data.user.full_name}`, "success");
      return data.user;
    } catch (err) {
      showToast(err?.response?.data?.detail || "Demo login failed", "error");
      throw err;
    }
  };

  const seedDemo = async () => {
    const { data } = await api.post("/demo/seed");
    if (!user) {
      await demoLogin("owner");
    } else {
      await refreshNotifications();
    }
    showToast(data.seeded ? "Demo items & matches seeded" : data.message, "success");
    return data;
  };

  const logout = () => {
    localStorage.removeItem("foundit_token");
    setUser(null);
    setNotifications([]);
    showToast("Signed out", "info");
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        notifications,
        unreadCount,
        toast,
        showToast,
        login,
        signup,
        demoLogin,
        seedDemo,
        logout,
        refreshNotifications,
      }}
    >
      {children}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#E5E7EB] bg-[#111827] px-4 py-3 text-xs font-medium text-white shadow-lg">
          {toast.message}
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
