import { useState } from "react";
import { Container, TextField, Button, Typography, Box } from "@mui/material";
import axios from "axios";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

const LoginEmergencyAccess = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [requestId, setRequestId] = useState("");

  const handleRequestOtp = async () => {
    try {
      const response = await axios.post("http://localhost:3000/api/users/emergency/login", { email });
      setRequestId(response.data.requestId);
      setOtpSent(true);
      toast.info("OTP sent. Please verify.");
    } catch (error: any) {
      console.error("❌ Error requesting OTP:", error);
      toast.error(error.response?.data?.error || "Failed to request OTP.");
    }
  };

  const handleVerifyOtp = async () => {
    try {
      const response = await axios.post("http://localhost:3000/api/users/emergency/verify-otp", { requestId, otp });
      localStorage.setItem("token", response.data.token);
      toast.success("Login successful!");
      navigate("/dashboard");
    } catch (error: any) {
      console.error("❌ Error verifying OTP:", error);
      toast.error("Invalid OTP.");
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
            Emergency Access Login
          </Typography>
          <Box
            sx={{
              p: 4,
              background: "rgba(75, 0, 130, 0.9)",
              borderRadius: 2,
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.5)",
            }}
          >
            {!otpSent ? (
              <>
                <TextField
                  label="Your Email"
                  variant="outlined"
                  fullWidth
                  margin="normal"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  sx={{ input: { color: "#FFD700" }, label: { color: "#00CED1" } }}
                />
                <motion.div whileHover={{ scale: 1.1, boxShadow: "0 0 20px #FFD700" }} whileTap={{ scale: 0.95 }}>
                  <Button
                    variant="contained"
                    color="primary"
                    fullWidth
                    onClick={handleRequestOtp}
                    sx={{ background: "#00CED1", "&:hover": { background: "#FFD700", color: "#4B0082" } }}
                  >
                    Request OTP
                  </Button>
                </motion.div>
              </>
            ) : (
              <>
                <TextField
                  label="Enter OTP"
                  variant="outlined"
                  fullWidth
                  margin="normal"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  sx={{ input: { color: "#FFD700" }, label: { color: "#00CED1" } }}
                />
                <motion.div whileHover={{ scale: 1.1, boxShadow: "0 0 20px #FFD700" }} whileTap={{ scale: 0.95 }}>
                  <Button
                    variant="contained"
                    color="primary"
                    fullWidth
                    onClick={handleVerifyOtp}
                    sx={{ background: "#00CED1", "&:hover": { background: "#FFD700", color: "#4B0082" } }}
                  >
                    Verify OTP
                  </Button>
                </motion.div>
              </>
            )}
          </Box>
        </motion.div>
      </Container>
    </Box>
  );
};

export default LoginEmergencyAccess;