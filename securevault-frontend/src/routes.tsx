// src/routes.tsx
import { Routes, Route } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import VerifyOTP from "./pages/VerifyOTP";
import ResetPassword from "./pages/ResetPassword";
import RequestEmergencyAccess from "./pages/RequestEmergencyAccess";
import RespondEmergencyAccess from "./pages/RespondEmergencyAccess";
import LoginEmergency from "./pages/LoginEmergency";
import PrivateRoute from "./routes/PrivateRoute";

const AppRoutes = () => (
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

    {/* Redirect to HTML Pages for Protected Routes */}
    <Route
      path="/"
      element={
        <PrivateRoute>
          <div><a href="/html/home.html">Go to Home</a></div>
        </PrivateRoute>
      }
    />
    <Route
      path="/dashboard/*"
      element={
        <PrivateRoute>
          <div><a href="/html/dashboard.html">Go to Dashboard</a></div>
        </PrivateRoute>
      }
    />

    {/* Catch-All */}
    <Route path="*" element={<Login />} />
  </Routes>
);

export default AppRoutes;