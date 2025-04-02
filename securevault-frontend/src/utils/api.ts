// src/utils/api.ts
import axios, { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from "axios";
import { toast } from "react-toastify";

// Use a hardcoded URL for now to avoid process.env issue; we'll fix env later
const baseURL = "http://localhost:5000/api/users";

const api = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request Interceptor: Attach token to every request
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem("token");
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    console.log(`[API Request] ${config.method?.toUpperCase()} ${config.url}`, config.data || "");
    return config;
  },
  (error: AxiosError) => {
    console.error("[API Request Error]", error);
    return Promise.reject(error);
  }
);

// Response Interceptor: Handle responses and errors
api.interceptors.response.use(
  (response: AxiosResponse) => {
    console.log(`[API Response] ${response.config.method?.toUpperCase()} ${response.config.url}`, response.data);
    return response;
  },
  (error: AxiosError<{ message?: string }>) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || error.message;

    switch (status) {
      case 401:
      case 403:
        toast.error("Session expired or unauthorized. Please log in again.");
        localStorage.removeItem("token");
        localStorage.removeItem("userId");
        window.location.href = "/login";
        break;
      case 400:
        toast.error(`Bad request: ${message || "Invalid input."}`);
        break;
      case 404:
        toast.error(`Not found: ${message || "Resource not available."}`);
        break;
      case 500:
        toast.error("Server error. Please try again later.");
        break;
      default:
        if (!navigator.onLine) {
          toast.error("Network error: Please check your internet connection.");
        } else {
          toast.error(`An error occurred: ${message || "Unknown error."}`);
        }
    }

    console.error(`[API Error] ${status || "Network"}:`, error.response?.data || error.message);
    return Promise.reject(error);
  }
);

export default api;