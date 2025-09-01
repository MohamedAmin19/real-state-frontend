import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";

export default function TestPage() {
  const { user, profile, loading } = useAuth();
  const [backendData, setBackendData] = useState(null);

  if (loading) return <div style={{ padding: 24 }}>Loading auth…</div>;

  async function callBackend() {
    try {
      const res = await api.get("/api/me");
      console.log("Backend response:", res.data);
      setBackendData(res.data);
    } catch (e) {
      console.error("Error calling backend:", e);
      setBackendData({ error: e.message });
    }
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Test Page</h1>
      <pre>
        Frontend user: {JSON.stringify({ uid: user?.uid, email: user?.email, role: profile?.role }, null, 2)}
      </pre>

      <button onClick={callBackend}>Call /api/me</button>

      {backendData && (
        <div style={{ marginTop: 16 }}>
          <h3>Backend Response:</h3>
          <pre>{JSON.stringify(backendData, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
