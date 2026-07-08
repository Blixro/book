import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./authSlice";

// Central Redux Toolkit store for the Vendor Panel. Additional feature slices
// can be registered here as the panel grows.
export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
