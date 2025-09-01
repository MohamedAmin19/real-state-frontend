import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { useLoading } from "../context/LoadingContext";

export default function LoginPage() {
  const { user, loginEmail, registerEmail } = useAuth();
  const { runWithLoading } = useLoading();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const nav = useNavigate();

  useEffect(() => {
    if (user) {
      nav("/", { replace: true });
    }
  }, [user, nav]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErr("");

    await runWithLoading(async () => {
      try {
        if (mode === "login") {
          await loginEmail(email, password);
        } else {
          await registerEmail(email, password);
        }
        nav("/", { replace: true });
      } catch (e) {
        setErr(e.message || "Something went wrong");
      }
    });
  }

  return (
    <div style={{ maxWidth: 420, margin: "80px auto", fontFamily: "sans-serif" }}>
      <h2>{mode === "login" ? "Login" : "Create account"}</h2>
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e)=>setEmail(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e)=>setPassword(e.target.value)}
          required
        />
        <button type="submit">{mode === "login" ? "Login" : "Register"}</button>
      </form>

      <p style={{ marginTop: 16 }}>
        {mode === "login" ? "No account?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => setMode(mode === "login" ? "register" : "login")}
          style={{ background:"none", border:"none", color:"#1976d2", cursor:"pointer" }}
        >
          {mode === "login" ? "Register" : "Login"}
        </button>
      </p>

      {err && <div style={{ color: "crimson", marginTop: 12 }}>{err}</div>}
    </div>
  );
}
