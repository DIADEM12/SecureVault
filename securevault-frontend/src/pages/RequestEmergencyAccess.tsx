import { useState } from "react";
import { Container, TextField, Button, Typography, Box } from "@mui/material";
import axios from "axios";
import { toast } from "react-toastify";
import { motion } from "framer-motion";

const RequestEmergencyAccess = () => {
  const [email, setEmail] = useState("");

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem("token");
      await axios.post(
        "http://localhost:3000/api/users/emergency/request",
        { email },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Emergency access request sent!");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to request emergency access.");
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
            Request Emergency Access
          </Typography>
          <Box
            sx={{
              p: 4,
              background: "rgba(75, 0, 130, 0.9)",
              borderRadius: 2,
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.5)",
            }}
          >
            <form onSubmit={handleRequest}>
              <TextField
                label="Trusted Contact Email"
                fullWidth
                margin="normal"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                sx={{ input: { color: "#FFD700" }, label: { color: "#00CED1" } }}
              />
              <motion.div whileHover={{ scale: 1.1, boxShadow: "0 0 20px #FFD700" }} whileTap={{ scale: 0.95 }}>
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  fullWidth
                  sx={{ mt: 2, background: "#00CED1", "&:hover": { background: "#FFD700", color: "#4B0082" } }}
                >
                  Send Request
                </Button>
              </motion.div>
            </form>
          </Box>
        </motion.div>
      </Container>
    </Box>
  );
};

export default RequestEmergencyAccess;