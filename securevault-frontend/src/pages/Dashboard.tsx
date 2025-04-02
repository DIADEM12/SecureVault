// src/pages/Dashboard.tsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import "../styles/styles.css";

const Dashboard: React.FC = () => {
  const [user, setUser] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login");
      return;
    }

    fetch("http://localhost:5000/api/users/user", {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
    })
      .then((response) => {
        if (response.status === 401) {
          localStorage.removeItem("token");
          navigate("/login");
          return;
        }
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        if (data.success) {
          setUser(data.user);
        } else {
          toast.error(data.message || "Failed to fetch user profile");
        }
      })
      .catch((error) => {
        console.error("Fetch error:", error.message);
        toast.error("Error: " + error.message);
        localStorage.removeItem("token");
        navigate("/login");
      });
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    navigate("/login");
  };

  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <div className="dashboard-container">
      <h1>Welcome, {user.username || "User"}!</h1>
      <p>Email: {user.email}</p>
      <p>Last Login: {new Date(user.lastLogin).toLocaleString()}</p>
      <img src={user.profilePicture} alt="Profile Picture" />
      <button onClick={handleLogout}>Logout</button>
      <a href="/profile">Go to Profile</a> {/* Example link */}
    </div>
  );
};

export default Dashboard;