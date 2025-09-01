import React from "react";
import { useLoading } from "../context/LoadingContext";

export default function LoadingOverlay() {
  const { loading } = useLoading();
  if (!loading) return null;

  return (
    <div style={styles.backdrop} role="status" aria-live="polite" aria-busy="true">
      <div style={styles.card}>
        <div style={styles.spinner} />
        <div style={{ marginTop: 12, fontSize: 14 }}>Loading…</div>
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.35)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 9999,
  },
  card: {
    background: "#fff",
    borderRadius: 12,
    padding: "20px 24px",
    boxShadow: "0 10px 30px rgba(0,0,0,0.15)",
    display: "flex",
    alignItems: "center",
    flexDirection: "column",
    minWidth: 180,
  },
  spinner: {
    width: 28,
    height: 28,
    border: "3px solid #e0e0e0",
    borderTopColor: "#1976d2",
    borderRadius: "50%",
    animation: "spin 0.9s linear infinite",
  },
};

// inject keyframes for spin animation
const key = "loading-overlay-spin-style";
if (!document.getElementById(key)) {
  const el = document.createElement("style");
  el.id = key;
  el.innerHTML = `@keyframes spin { to { transform: rotate(360deg); } }`;
  document.head.appendChild(el);
}
