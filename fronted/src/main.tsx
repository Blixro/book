import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { Toaster } from "react-hot-toast";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { store } from "./store";
import { fetchCurrentUser, sessionExpired } from "./store/slices/authSlice";
import { onUnauthorized } from "./services/api";
import { initTheme } from "./utils/theme";
import "./index.css";

// Apply the saved light/dark theme before first paint.
initTheme();

// When the API client exhausts token refresh, surface a session-expired state.
onUnauthorized.handler = () => {
  store.dispatch(sessionExpired());
};

// Hydrate the current user from the stored token on app start.
store.dispatch(fetchCurrentUser());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
        <Toaster position="top-right" />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);
