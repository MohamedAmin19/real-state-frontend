// src/services/reservationApi.js
// Calls your Spring Boot backend and passes Firebase ID token

import { auth } from "../firebase";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:8080/api";

async function authFetch(url, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");
  const idToken = await user.getIdToken();
  const headers = {
    ...(options.headers || {}),
    "Content-Type": "application/json",
    Authorization: `Bearer ${idToken}`,
  };
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res;
}

export async function listFloors(buildingId) {
  const res = await authFetch(`${API_BASE}/reservations/${buildingId}/floors`);
  return res.json(); // { Floor_01: {...}, Floor_02: {...} }
}

export async function reserveFloor(buildingId, floorId, holdMinutes = 15) {
  await authFetch(`${API_BASE}/reservations/${buildingId}/floors/${floorId}/reserve?holdMinutes=${holdMinutes}`, {
    method: "PUT",
  });
}

export async function releaseFloor(buildingId, floorId) {
  await authFetch(`${API_BASE}/reservations/${buildingId}/floors/${floorId}/release`, {
    method: "PUT",
  });
}
