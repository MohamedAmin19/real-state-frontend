import { useEffect, useRef } from "react";
import { auth } from "../lib/firebase";

// helper: now in ms
const now = () => new Date().getTime();

export default function useAutoLogout({
  idleMinutes = 30,         // A) logout after 30 min of inactivity
  maxAgeMinutes = null,     // B) set e.g. 240 for 4 hours max session; null = disabled
  onLogout = async () => { await auth.signOut(); }
} = {}) {
  const idleMs = idleMinutes * 60 * 1000;
  const maxAgeMs = maxAgeMinutes ? maxAgeMinutes * 60 * 1000 : null;

  const lastActivityRef = useRef(now());
  const loginTimeKey = "SESSION_LOGIN_TIME";

  useEffect(() => {
    // store (or keep) login time when a user signs in
    // if you use AuthContext, you could do this there when user becomes non-null.
    if (!localStorage.getItem(loginTimeKey)) {
      localStorage.setItem(loginTimeKey, String(now()));
    }

    const bump = () => { lastActivityRef.current = now(); };
    const activityEvents = ["mousemove", "keydown", "wheel", "scroll", "touchstart", "click"];
    activityEvents.forEach(evt => window.addEventListener(evt, bump, { passive: true }));

    const timer = setInterval(async () => {
      const t = now();
      const idleTooLong = (t - lastActivityRef.current) > idleMs;

      let maxAgeExceeded = false;
      if (maxAgeMs) {
        const loginTs = Number(localStorage.getItem(loginTimeKey) || t);
        maxAgeExceeded = (t - loginTs) > maxAgeMs;
      }

      if (idleTooLong || maxAgeExceeded) {
        // clear marker so next login starts fresh
        localStorage.removeItem(loginTimeKey);
        await onLogout();
        // page-level redirect can be handled by ProtectedRoute -> /login automatically
      }
    }, 15 * 1000); // check every 15s

    return () => {
      clearInterval(timer);
      activityEvents.forEach(evt => window.removeEventListener(evt, bump));
    };
  }, [idleMs, maxAgeMs, onLogout]);
}
