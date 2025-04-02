import { createTheme } from "@mui/material/styles";

const theme = createTheme({
  palette: {
    mode: "dark", // Switch to "light" if needed
    primary: { main: "#1976d2" },
    background: { default: "#121212", paper: "#1e1e1e" },
    text: { primary: "#ffffff" },
  },
  components: {
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: "#1e1e1e", color: "#ffffff" },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: { backgroundColor: "#1976d2" },
      },
    },
  },
});

export default theme;
