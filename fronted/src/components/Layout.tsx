import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import {
  Search,
  User as UserIcon,
  ChevronDown,
  Home as HomeIcon,
  Ticket,
  LayoutGrid,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCurrentUser, logout } from "../store/slices/authSlice";
import NotificationBell from "./NotificationBell";
import CompareBar from "./CompareBar";

export default function Layout() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAppSelector((s) => s.auth);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isAuthenticated && !user) dispatch(fetchCurrentUser());
  }, [isAuthenticated, user, dispatch]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) navigate(`/results?query=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleLogout = async () => {
    await dispatch(logout());
    toast.success("Signed out");
    setMenuOpen(false);
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="text-xl font-bold text-primary-600 shrink-0">
            ApnaDemand
          </Link>

          <form onSubmit={handleSearch} className="flex-1 max-w-xl relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="input-field py-2 pl-9"
              placeholder="Search vendors, services, locations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>

          <nav className="flex items-center gap-3 shrink-0">
            <Link to="/search" className="text-sm text-gray-600 hover:text-gray-900 hidden sm:block">
              Explore
            </Link>
            {isAuthenticated ? (
              <>
                <NotificationBell />
                <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setMenuOpen((o) => !o)}
                    className="flex items-center gap-1.5 text-sm text-gray-700 hover:text-gray-900"
                  >
                    <span className="w-8 h-8 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center font-semibold">
                      {user?.name?.charAt(0).toUpperCase() || <UserIcon size={16} />}
                    </span>
                    <span className="hidden md:inline">{user?.name?.split(" ")[0] || "Account"}</span>
                    <ChevronDown size={14} />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-1 z-50">
                      {[
                        { to: "/dashboard", label: "Dashboard" },
                        { to: "/profile", label: "Profile" },
                        { to: "/my-bookings", label: "My Bookings" },
                        { to: "/wishlist", label: "Saved" },
                        { to: "/quotes", label: "My Quotes" },
                        { to: "/site-visits", label: "Site Visits" },
                        { to: "/settings", label: "Settings" },
                      ].map((m) => (
                        <Link
                          key={m.to}
                          to={m.to}
                          onClick={() => setMenuOpen(false)}
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                        >
                          {m.label}
                        </Link>
                      ))}
                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-50 border-t border-gray-100 mt-1"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <Link to="/login" className="btn-primary text-sm py-1.5">
                Sign In
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 pb-[68px] md:pb-0">
        <Outlet />
      </main>

      <CompareBar />

      {/* Mobile bottom navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-50 grid grid-cols-5 pb-safe bg-white/95 backdrop-blur-xl border-t border-gray-200/80"
        style={{ boxShadow: "0 -4px 20px rgba(0,0,0,0.05)" }}
      >
        {[
          { to: "/", label: "Home", icon: HomeIcon },
          { to: "/search", label: "Search", icon: Search },
          { to: "/event-planner", label: "Planner", icon: LayoutGrid },
          { to: isAuthenticated ? "/my-bookings" : "/login", label: "Bookings", icon: Ticket },
          { to: isAuthenticated ? "/profile" : "/login", label: "Profile", icon: UserIcon },
        ].map((item) => {
          const active =
            item.to === "/"
              ? location.pathname === "/"
              : location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.label}
              to={item.to}
              className={`relative flex flex-col items-center justify-center gap-0.5 pt-2.5 pb-1.5 text-[10px] font-medium transition-colors ${
                active ? "text-primary-600" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {active && (
                <span className="absolute top-0 h-1 w-1 rounded-full bg-primary-600" />
              )}
              <item.icon size={21} className={active ? "fill-primary-600/10" : ""} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <footer className="bg-gray-900 text-gray-400 pt-8 pb-24 md:pb-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4 text-sm">
          <p>&copy; 2026 ApnaDemand Event Book. All rights reserved.</p>
          <div className="flex gap-6">
            <Link to="/search" className="hover:text-white">Explore</Link>
            <Link to="/packages/build" className="hover:text-white">Build a Package</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
