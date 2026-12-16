import axios from "axios";

const apiClient = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000/api",
  timeout: 15000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

export function getErrorMessage(error) {
  const message = error.response?.data?.error;
  if (typeof message === "string") {
    const details = error.response?.data?.details;
    if (Array.isArray(details) && details.length > 0) {
      return `${message} ${details
        .map((detail) => detail.message)
        .filter(Boolean)
        .join(" ")}`;
    }

    return message;
  }

  if (error.code === "ECONNABORTED") {
    return "The API request timed out. Please try again.";
  }

  if (!error.response) {
    return "Could not reach the PulseOps API. Check that the backend is running.";
  }

  return "The request failed. Please try again.";
}

export default apiClient;
