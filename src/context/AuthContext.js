import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup
} from "firebase/auth";
import { auth, db, googleProvider } from "../lib/firebase";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function ensureUserDoc(u) {
    const ref = doc(db, "users", u.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const data = {
        uid: u.uid,
        email: u.email ?? null,
        displayName: u.displayName ?? null,
        role: "viewer",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, data);
      return data;
    }
    return snap.data();
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      try {
        if (u) {
          const prof = await ensureUserDoc(u);
          setUser(u);
          setProfile(prof);
        } else {
          setUser(null);
          setProfile(null);
        }
      } finally {
        setLoading(false);
      }
    });
    return unsub;
  }, []);

  const value = useMemo(() => ({
    user,
    profile,
    loading,
    loginEmail: (email, password) => signInWithEmailAndPassword(auth, email, password),
    registerEmail: async (email, password) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await ensureUserDoc(cred.user);
    },
    loginGoogle: () => signInWithPopup(auth, googleProvider),
    logout: () => signOut(auth),
    getIdToken: async () => (auth.currentUser ? await auth.currentUser.getIdToken() : null),
  }), [user, profile, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
