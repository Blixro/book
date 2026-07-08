import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../App";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { toggleSidebar } from "../store/uiSlice";

interface MenuItem {
  path: string;
  label: string;
  icon: string;
  end?: boolean;
}

interface MenuGroup {
  heading: string;
  items: MenuItem[];
}

const menuGroups: MenuGroup[] = [
  {
    heading: "Overview",
    items: [
      { path: "/", label: "Dashboard", icon: "📊", end: true },
      { path: "/analytics", label: "Analytics", icon: "📈" },
      { path: "/reports", label: "Revenue Reports", icon: "🧾" },
    ],
  },
  {
    heading: "Vendors",
    items: [
      { path: "/vendors/approvals", label: "Approvals", icon: "✅" },
      { path: "/vendors", label: "All Vendors", icon: "🏪", end: true },
    ],
  },
  {
    heading: "Operations",
    items: [
      { path: "/bookings", label: "Bookings", icon: "📅" },
      { path: "/disputes", label: "Disputes", icon: "⚖️" },
      { path: "/users", label: "Users", icon: "👥" },
      { path: "/reviews", label: "Reviews", icon: "⭐" },
      { path: "/support", label: "Support", icon: "🎫" },
    ],
  },
  {
    heading: "Finance",
    items: [
      { path: "/payments", label: "Payments", icon: "💳" },
      { path: "/settlements", label: "Settlements", icon: "🏦" },
      { path: "/payouts", label: "Payouts", icon: "💸" },
      { path: "/commissions", label: "Commissions", icon: "💰" },
    ],
  },
  {
    heading: "Configuration",
    items: [
      { path: "/categories", label: "Categories", icon: "📂" },
      { path: "/audit-logs", label: "Audit Logs", icon: "📜" },
      { path: "/settings", label: "Settings", icon: "⚙️" },
    ],
  },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <aside
        className={`${
          collapsed ? "-translate-x-full" : "translate-x-0"
        } w-64 bg-white border-r border-gray-200 flex flex-col fixed h-full z-30 transition-transform lg:translate-x-0`}
      >
        <div className="p-5 border-b border-gray-200">
          <h1 className="text-xl font-bold text-primary-600">ApnaDemand</h1>
          <p className="text-xs text-gray-500 mt-1">Admin Panel</p>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {menuGroups.map((group) => (
            <div key={group.heading}>
              <p className="px-4 text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1">
                {group.heading}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.end}
                    className={({ isActive }) =>
                      `sidebar-link ${isActive ? "active" : "text-gray-600"}`
                    }
                  >
                    <span className="text-lg">{item.icon}</span>
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-sm">
              {user?.name?.charAt(0) || "A"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.name || "Admin"}</p>
              <p className="text-xs text-gray-500 truncate">{user?.role || "Admin"}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="btn-secondary w-full text-sm">
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col lg:ml-64 overflow-hidden">
        <header className="lg:hidden flex items-center gap-3 bg-white border-b border-gray-200 px-4 py-3">
          <button onClick={() => dispatch(toggleSidebar())} className="text-gray-600 text-xl" aria-label="Toggle menu">
            ☰
          </button>
          <span className="font-semibold text-primary-600">ApnaDemand Admin</span>
        </header>
        <main className="flex-1 overflow-y-auto p-6 bg-gray-50">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
