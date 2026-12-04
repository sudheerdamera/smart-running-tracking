
import axios from "axios";

// 1. API configuration
const baseURL = (
  process.env.REACT_APP_API_BASE_URL || "/api"
).replace(/\/+$/, "");

export const api = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    "Content-Type": "application/json",
  },
});

// 2. Build absolute API URL for token refresh
const apiURL = (path) =>
  `${baseURL}/${path.replace(/^\/+/, "")}`;

// 3. Token management
export const tokens = {
  get access() {
    return sessionStorage.getItem("smart_rt_access");
  },

  get refresh() {
    return sessionStorage.getItem("smart_rt_refresh");
  },

  save(value) {
    if (value?.access) {
      sessionStorage.setItem("smart_rt_access", value.access);
    }

    if (value?.refresh) {
      sessionStorage.setItem("smart_rt_refresh", value.refresh);
    }
  },

  clear() {
    sessionStorage.removeItem("smart_rt_access");
    sessionStorage.removeItem("smart_rt_refresh");
  },
};

// 4. Refresh token request management
let refreshing = null;

const isAuthRequest = (config) => {
  const url = config?.url || "";

  return (
    url.includes("/auth/token") ||
    url.includes("/auth/logout")
  );
};

// 5. Check token expiration
function isExpiring(access) {
  try {
    const payload = access.split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const claims = JSON.parse(
      atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "="))
    );

    return (
      !Number.isFinite(Number(claims.exp)) ||
      Number(claims.exp) * 1000 <= Date.now() + 30000
    );
  } catch {
    return true;
  }
}

// 6. Set authorization header
function setAuthorization(config, access) {
  config.headers ||= {};

  if (typeof config.headers.set === "function") {
    config.headers.set("Authorization", `Bearer ${access}`);
  } else {
    config.headers.Authorization = `Bearer ${access}`;
  }
}

// 7. Refresh access token
function refreshAccessToken() {
  if (!tokens.refresh) {
    return Promise.reject(
      new Error("No refresh token is available.")
    );
  }

  if (!refreshing) {
    refreshing = axios
      .post(
        apiURL("auth/token/refresh/"),
        { refresh: tokens.refresh },
        { timeout: 20000 }
      )
      .then(({ data }) => {
        if (!data?.access) {
          throw new Error("Token refresh response has no access token.");
        }

        tokens.save(data);
        return data;
      })
      .finally(() => {
        refreshing = null;
      });
  }

  return refreshing;
}

// 8. Handle expired session
function expireSession() {
  tokens.clear();

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("smart-rt:auth-expired"));
  }
}

// 9. Request interceptor
api.interceptors.request.use(
  async (config) => {
    if (isAuthRequest(config)) {
      return config;
    }

    let access = tokens.access;

    if (tokens.refresh && (!access || isExpiring(access))) {
      try {
        const refreshed = await refreshAccessToken();
        access = refreshed.access;
      } catch (error) {
        expireSession();
        return Promise.reject(error);
      }
    }

    if (access) {
      setAuthorization(config, access);
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// 10. Response interceptor
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const request = error.config;
    const authRequest = isAuthRequest(request);

    if (
      error.response?.status !== 401 ||
      !request ||
      request._retry ||
      authRequest ||
      !tokens.refresh
    ) {
      if (
        error.response?.status === 401 &&
        !authRequest &&
        !tokens.refresh
      ) {
        expireSession();
      }

      return Promise.reject(error);
    }

    request._retry = true;

    try {
      const data = await refreshAccessToken();

      setAuthorization(request, data.access);

      return api(request);
    } catch (refreshError) {
      expireSession();
      return Promise.reject(refreshError);
    }
  }
);

// 11. Better error messages
export function messageFromError(error) {
  if (error.code === "ECONNABORTED") {
    return "Smart RT request timed out. Please try again.";
  }

  if (!error.response) {
    if (error.request) {
      console.error("Smart RT network error:", error.message);

      return "Cannot connect to Smart RT backend. Check the backend URL and server status.";
    }

    return error.message || "An unexpected error occurred.";
  }

  const status = error.response.status;
  const data = error.response.data;

  if (status === 401) {
    const requestUrl = String(error.config?.url || "");
    if (requestUrl.includes("/auth/token/") && !requestUrl.includes("/refresh/")) {
      return "Username or password is incorrect. If you recently changed databases, make sure your account was imported or registered in the active database.";
    }
    return "Your session has expired. Please log in again.";
  }

  if (status === 403) {
    return "You do not have permission to perform this action.";
  }

  if (status === 404) {
    return "Requested Smart RT API endpoint was not found.";
  }

  if (status >= 500) {
    return "Smart RT backend encountered a server error. Check backend logs.";
  }

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  if (data && typeof data === "object") {
    const message = Object.values(data)
      .flat(Infinity)
      .find((value) => typeof value === "string");

    if (message) return message;
  }

  return "Please review your details and try again.";
}
