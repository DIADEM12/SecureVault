import { useState, useEffect } from "react";
import { Container, Button, Typography, Box, CircularProgress } from "@mui/material";
import axios from "axios";
import { toast } from "react-toastify";
import { motion } from "framer-motion";

const RespondEmergencyAccess = () => {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Session expired. Please log in again.");
        return;
      }
      const response = await axios.get("http://localhost:3000/api/users/emergency-requests", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRequests(response.data.requests);
    } catch (error: any) {
      console.error("❌ Error fetching requests:", error);
      toast.error("Failed to load emergency requests.");
    } finally {
      setLoading(false);
    }
  };

  const handleResponse = async (requestId: string, approved: boolean) => {
    try {
      await axios.post(
        "http://localhost:3000/api/users/emergency/respond",
        { requestId, approved },
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );
      toast.success(approved ? "Access granted!" : "Access denied.");
      setRequests(requests.filter((request) => request.id !== requestId));
    } catch (error: any) {
      console.error("❌ Error responding to request:", error);
      toast.error("Failed to process request.");
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", background: "linear-gradient(135deg, #1a1a2e, #16213e)" }}>
      <Container maxWidth="sm" sx={{ mt: 8 }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7 }}
        >
          <Typography
            variant="h4"
            sx={{ color: "#FFD700", mb: 4, textShadow: "0 0 15px #FFD700" }}
          >
            Respond to Emergency Requests
          </Typography>
          <Box
            sx={{
              p: 4,
              background: "rgba(75, 0, 130, 0.9)",
              borderRadius: 2,
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.5)",
            }}
          >
            {loading ? (
              <CircularProgress sx={{ color: "#00CED1" }} />
            ) : requests.length === 0 ? (
              <Typography sx={{ color: "#00CED1" }}>No emergency access requests.</Typography>
            ) : (
              requests.map((req) => (
                <motion.div
                  key={req.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                  whileHover={{ backgroundColor: "rgba(255, 215, 0, 0.2)" }}
                >
                  <Box sx={{ mt: 2, p: 2, background: "rgba(255, 255, 255, 0.1)", borderRadius: 1 }}>
                    <Typography variant="body1" sx={{ color: "#E3F2FD" }}>
                      Request from: {req.contact_email}
                    </Typography>
                    <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                      <Button
                        variant="contained"
                        color="success"
                        onClick={() => handleResponse(req.id, true)}
                        sx={{ mr: 2, background: "#27ae60", "&:hover": { background: "#219653" } }}
                      >
                        Approve
                      </Button>
                    </motion.div>
                    <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                      <Button
                        variant="contained"
                        color="error"
                        onClick={() => handleResponse(req.id, false)}
                        sx={{ background: "#e74c3c", "&:hover": { background: "#c0392b" } }}
                      >
                        Deny
                      </Button>
                    </motion.div>
                  </Box>
                </motion.div>
              ))
            )}
          </Box>
        </motion.div>
      </Container>
    </Box>
  );
};

export default RespondEmergencyAccess;