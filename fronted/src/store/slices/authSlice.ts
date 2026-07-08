import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { authApi, tokenStore } from "../../services/api";
import { apiErrorMessage } from "../../utils/format";
import type { AuthResponse, User } from "../../types";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  status: "idle" | "loading" | "succeeded" | "failed";
  error: string | null;
  initialized: boolean;
}

const initialState: AuthState = {
  user: tokenStore.getUser(),
  isAuthenticated: Boolean(tokenStore.getAccess()),
  status: "idle",
  error: null,
  initialized: false,
};

export const login = createAsyncThunk<
  AuthResponse,
  { email?: string; phone?: string; password: string },
  { rejectValue: string }
>("auth/login", async (payload, { rejectWithValue }) => {
  try {
    const data = await authApi.login(payload);
    tokenStore.set(data, data.user);
    return data;
  } catch (err) {
    return rejectWithValue(apiErrorMessage(err, "Login failed"));
  }
});

export const register = createAsyncThunk<
  AuthResponse,
  { name: string; email: string; phone: string; password: string },
  { rejectValue: string }
>("auth/register", async (payload, { rejectWithValue }) => {
  try {
    const data = await authApi.register(payload);
    tokenStore.set(data, data.user);
    return data;
  } catch (err) {
    return rejectWithValue(apiErrorMessage(err, "Registration failed"));
  }
});

export const verifyOtp = createAsyncThunk<
  AuthResponse,
  { phone: string; otp: string },
  { rejectValue: string }
>("auth/verifyOtp", async ({ phone, otp }, { rejectWithValue }) => {
  try {
    const data = await authApi.verifyOtp(phone, otp);
    tokenStore.set(data, data.user);
    return data;
  } catch (err) {
    return rejectWithValue(apiErrorMessage(err, "OTP verification failed"));
  }
});

export const fetchCurrentUser = createAsyncThunk<User | null>(
  "auth/fetchCurrentUser",
  async () => {
    if (!tokenStore.getAccess()) return null;
    const user = await authApi.me();
    tokenStore.set({}, user);
    return user;
  }
);

export const logout = createAsyncThunk("auth/logout", async () => {
  try {
    await authApi.logout();
  } catch {
    // Best-effort; clear local state regardless of server outcome.
  }
  tokenStore.clear();
});

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearAuthError: (state) => {
      state.error = null;
    },
    sessionExpired: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      tokenStore.clear();
    },
    setUser: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
      state.isAuthenticated = true;
    },
  },
  extraReducers: (builder) => {
    const handleAuthSuccess = (state: AuthState, action: PayloadAction<AuthResponse>) => {
      state.user = action.payload.user;
      state.isAuthenticated = true;
      state.status = "succeeded";
      state.error = null;
    };

    builder
      .addCase(login.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(login.fulfilled, handleAuthSuccess)
      .addCase(login.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Login failed";
      })
      .addCase(register.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(register.fulfilled, handleAuthSuccess)
      .addCase(register.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Registration failed";
      })
      .addCase(verifyOtp.fulfilled, handleAuthSuccess)
      .addCase(verifyOtp.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "OTP verification failed";
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.initialized = true;
        if (action.payload) {
          state.user = action.payload;
          state.isAuthenticated = true;
        } else {
          state.user = null;
          state.isAuthenticated = false;
        }
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.initialized = true;
        state.user = null;
        state.isAuthenticated = false;
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.status = "idle";
      });
  },
});

export const { clearAuthError, sessionExpired, setUser } = authSlice.actions;
export default authSlice.reducer;
