// src/routes/PrivateRoute.tsx
import { Navigate, useLocation } from "react-router-dom";
import { ReactNode } from "react";

interface PrivateRouteProps {
  children: ReactNode;
}

interface LocationState {
  from?: { pathname: string };
}

const PrivateRoute = ({ children }: PrivateRouteProps) => {
  const token = localStorage.getItem("token");
  const location = useLocation();
  const state = location.state as LocationState | undefined;

  if (!token) {
    console.log(
      `No token found. Redirecting to /login from ${location.pathname}. Previous location: ${
        state?.from?.pathname || "unknown"
      }`
    );
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  console.log(`Authenticated user with token. Rendering ${location.pathname}`);
  return <>{children}</>;
};

export default PrivateRoute;