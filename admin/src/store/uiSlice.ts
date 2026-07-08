import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface UiState {
  /** Whether the sidebar is collapsed (mobile / compact view). */
  sidebarCollapsed: boolean;
  /** Number of items pending admin attention (badge in the header). */
  pendingCounts: {
    vendors: number;
    payouts: number;
    tickets: number;
  };
}

const initialState: UiState = {
  sidebarCollapsed: false,
  pendingCounts: { vendors: 0, payouts: 0, tickets: 0 },
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    toggleSidebar(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
    },
    setPendingCounts(state, action: PayloadAction<Partial<UiState["pendingCounts"]>>) {
      state.pendingCounts = { ...state.pendingCounts, ...action.payload };
    },
  },
});

export const { toggleSidebar, setSidebarCollapsed, setPendingCounts } =
  uiSlice.actions;
export default uiSlice.reducer;
