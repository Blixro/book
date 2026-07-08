import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

const menuItems = [
  { path: "/", label: "Dashboard", icon: "📊" },
  { path: "/services", label: "Services", icon: "🛎️" },
  { path: "/bookings", label: "Bookings", icon: "📅" },
  { path: "/quotes", label: "Quotes", icon: "💬" },
  { path: "/earnings", label: "Earnings", icon: "💰" },
  { path: "/settlements", label: "Settlements", icon: "🏦" },
  { path: "/transactions", label: "Transactions", icon: "🧾" },
  { path: "/profile", label: "Profile & Settings", icon: "⚙️" },
];

export default function VendorLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col fixed h-full z-30">
        <div className="p-5 border-b border-gray-200">
          <h1 className="text-xl font-bold text-primary-600">ApnaDemand</h1>
          <p className="text-xs text-gray-500 mt-1">Vendor Panel</p>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-primary-500 text-white"
                    : "text-gray-600 hover:bg-gray-100"
                }`
              }
            >
              <span className="text-lg">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-sm">
              {user?.name?.charAt(0) || "V"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {user?.name || "Vendor"}
              </p>
              <p className="text-xs text-gray-400 truncate">
                {user?.phone || user?.email || "Vendor account"}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="btn-secondary w-full text-sm"
          >
            Sign Out
          </button>
        </div>
      </aside>
      <main className="ml-64 flex-1 overflow-y-auto p-6 bg-gray-50">
        <Outlet />
      </main>
    </div>
  );
}
