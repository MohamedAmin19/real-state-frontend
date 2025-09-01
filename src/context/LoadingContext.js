import React, { createContext, useContext, useState, useMemo } from "react";

const LoadingCtx = createContext({
  loading: false,
  setLoading: () => {},
  runWithLoading: async (fn) => Promise.resolve(),
});

export function LoadingProvider({ children }) {
  const [loading, setLoading] = useState(false);

  const runWithLoading = async (fn) => {
    setLoading(true);
    try {
      return await fn();
    } finally {
      setLoading(false);
    }
  };

  const value = useMemo(() => ({ loading, setLoading, runWithLoading }), [loading]);
  return <LoadingCtx.Provider value={value}>{children}</LoadingCtx.Provider>;
}

export function useLoading() {
  return useContext(LoadingCtx);
}
