// src/App.tsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import VerifyOTP from "./pages/VerifyOTP";
import ResetPassword from "./pages/ResetPassword";
import RequestEmergencyAccess from "./pages/RequestEmergencyAccess";
import RespondEmergencyAccess from "./pages/RespondEmergencyAccess";
import LoginEmergency from "./pages/LoginEmergency";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./styles/styles.css";

const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const token = localStorage.getItem("token");
  return token ? (
    children // Allow rendering of the route, but redirect to /html/home.html as fallback
  ) : (
    <Navigate to="/login" replace />
  );
};

function App() {
  return (
    <>
      <ToastContainer />
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-otp" element={<VerifyOTP />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Emergency Routes */}
        <Route path="/request-emergency" element={<RequestEmergencyAccess />} />
        <Route path="/respond-emergency" element={<RespondEmergencyAccess />} />
        <Route path="/emergency-login" element={<LoginEmergency />} />

        {/* Protected Routes */}
        <Route
          path="/"
          element={
            <PrivateRoute>
              <Navigate to="/html/home.html" replace />
            </PrivateRoute>
          }
        />
        <Route
          path="/dashboard/*"
          element={
            <PrivateRoute>
              <Navigate to="/html/home.html" replace />
            </PrivateRoute>
          }
        />

        {/* Catch-All */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </>
  );
}

export default App;