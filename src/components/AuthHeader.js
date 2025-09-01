import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AuthHeader() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  if (!user) return null;

  return (
    <div style={{
      padding: "8px 16px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      background: "#f5f5f5",
      borderBottom: "1px solid #ddd"
    }}>
      <div>Signed in as <b>{user.email}</b></div>
      <button
        onClick={async () => { await logout(); nav("/login"); }}
        title="Logout"
      >
        Logout
      </button>
    </div>
  );
}
