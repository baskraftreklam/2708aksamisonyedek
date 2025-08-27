// src/components/ProtectedRoute.jsx
import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children }) {
  const { currentUser, loading } = useAuth();

  // İlk açılışta context yüklenirken
  if (loading) return null; // istersen global loader koy

  // Sadece Context'teki currentUser'a bakıyoruz (Firebase auth'a DOĞRUDAN bakmıyoruz)
  if (!currentUser || !currentUser.uid) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}
