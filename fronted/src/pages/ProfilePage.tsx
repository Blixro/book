import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  User as UserIcon,
  Mail,
  Phone,
  MapPin,
  Plus,
  Trash2,
  Pencil,
  Lock,
  ShieldCheck,
  Settings as SettingsIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { usersApi, type UserAddress } from "../services/api";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { setUser } from "../store/slices/authSlice";
import { apiErrorMessage } from "../utils/format";

const EMPTY_ADDRESS: Omit<UserAddress, "id" | "isDefault"> = {
  label: "Home",
  line1: "",
  line2: "",
  city: "",
  state: "",
  pincode: "",
  country: "India",
};

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [counts, setCounts] = useState<{ bookings?: number; reviews?: number }>({});

  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addr, setAddr] = useState(EMPTY_ADDRESS);

  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  useEffect(() => {
    usersApi
      .getProfile()
      .then((p) => {
        setName(p.name);
        setEmail(p.email);
        setPhone(p.phone);
        setCounts((p as { _count?: { bookings?: number; reviews?: number } })._count ?? {});
        dispatch(setUser(p));
      })
      .catch(() => undefined);
    usersApi.getAddresses().then(setAddresses).catch(() => undefined);
  }, [dispatch]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await usersApi.updateProfile({ name, email, phone });
      dispatch(setUser(updated));
      toast.success("Profile updated");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const resetAddrForm = () => {
    setAddr(EMPTY_ADDRESS);
    setEditingId(null);
    setShowAddrForm(false);
  };

  const submitAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        const updated = await usersApi.updateAddress(editingId, addr);
        setAddresses((prev) => prev.map((a) => (a.id === editingId ? updated : a)));
        toast.success("Address updated");
      } else {
        const created = await usersApi.addAddress(addr);
        setAddresses((prev) => [...prev, created]);
        toast.success("Address added");
      }
      resetAddrForm();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const editAddress = (a: UserAddress) => {
    setAddr({
      label: a.label,
      line1: a.line1,
      line2: a.line2,
      city: a.city,
      state: a.state,
      pincode: a.pincode,
      country: a.country,
    });
    setEditingId(a.id);
    setShowAddrForm(true);
  };

  const deleteAddress = async (id: string) => {
    try {
      await usersApi.deleteAddress(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      toast.success("Address removed");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwNew.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    setChangingPw(true);
    try {
      await usersApi.changePassword(pwCurrent, pwNew);
      toast.success("Password changed");
      setPwCurrent("");
      setPwNew("");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Header card */}
      <div className="card flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary-600 text-white flex items-center justify-center text-2xl font-bold shrink-0">
          {name?.charAt(0).toUpperCase() || <UserIcon size={26} />}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 truncate">{name || "Your Profile"}</h1>
          <p className="text-sm text-gray-500 truncate">{email || phone}</p>
          <div className="flex gap-4 mt-1 text-xs text-gray-500">
            <span>{counts.bookings ?? 0} bookings</span>
            <span>{counts.reviews ?? 0} reviews</span>
          </div>
        </div>
        <Link to="/settings" className="ml-auto btn-secondary py-2 inline-flex items-center gap-1.5 text-sm">
          <SettingsIcon size={16} /> Settings
        </Link>
      </div>

      {/* Quick links */}
      <div className="card grid grid-cols-3 gap-2">
        {[
          { to: "/my-bookings", label: "Bookings", icon: "📅" },
          { to: "/event-planner", label: "Planner", icon: "🎉" },
          { to: "/ai-planner", label: "AI Planner", icon: "✨" },
          { to: "/wishlist", label: "Saved", icon: "❤️" },
          { to: "/compare", label: "Compare", icon: "⚖️" },
          { to: "/escrow-wallet", label: "Escrow Wallet", icon: "🔒" },
          { to: "/coupons", label: "Coupons", icon: "🎟️" },
          { to: "/referral", label: "Refer & Earn", icon: "🎁" },
          { to: "/payment-methods", label: "Payments", icon: "💳" },
          { to: "/quotes", label: "Quotes", icon: "💬" },
          { to: "/site-visits", label: "Site Visits", icon: "🏠" },
          { to: "/support", label: "Help", icon: "❓" },
        ].map((m) => (
          <Link
            key={m.to}
            to={m.to}
            className="flex flex-col items-center gap-1 py-3 rounded-xl hover:bg-gray-50 text-center"
          >
            <span className="text-xl">{m.icon}</span>
            <span className="text-xs font-medium text-gray-700">{m.label}</span>
          </Link>
        ))}
      </div>

      {/* Edit profile */}
      <form onSubmit={saveProfile} className="card space-y-4">
        <h2 className="font-semibold text-gray-900">Edit Profile</h2>
        <div>
          <label className="label">Full Name</label>
          <div className="relative">
            <UserIcon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className="input-field pl-9" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Email</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input type="email" className="input-field pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label">Phone</label>
            <div className="relative">
              <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input className="input-field pl-9" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
        </div>
        <p className="text-xs text-gray-400">Changing email or phone will require re-verification.</p>
        <button type="submit" disabled={savingProfile} className="btn-primary disabled:opacity-60">
          {savingProfile ? "Saving…" : "Save Changes"}
        </button>
      </form>

      {/* Addresses */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <MapPin size={18} /> My Addresses
          </h2>
          {!showAddrForm && (
            <button
              onClick={() => {
                setAddr(EMPTY_ADDRESS);
                setEditingId(null);
                setShowAddrForm(true);
              }}
              className="text-sm text-primary-600 inline-flex items-center gap-1"
            >
              <Plus size={15} /> Add
            </button>
          )}
        </div>

        {addresses.length === 0 && !showAddrForm && (
          <p className="text-sm text-gray-400">No saved addresses.</p>
        )}

        <div className="space-y-2">
          {addresses.map((a) => (
            <div key={a.id} className="border border-gray-200 rounded-xl p-3 flex items-start gap-3">
              <MapPin size={16} className="text-gray-400 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900">
                  {a.label}
                  {a.isDefault && (
                    <span className="ml-2 badge badge-info">Default</span>
                  )}
                </p>
                <p className="text-xs text-gray-500">
                  {[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ")}
                </p>
              </div>
              <button onClick={() => editAddress(a)} className="text-gray-400 hover:text-primary-600 p-1">
                <Pencil size={15} />
              </button>
              <button onClick={() => deleteAddress(a.id)} className="text-gray-400 hover:text-red-600 p-1">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        {showAddrForm && (
          <form onSubmit={submitAddress} className="border-t border-gray-100 pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="input-field" placeholder="Label (Home/Work)" value={addr.label} onChange={(e) => setAddr({ ...addr, label: e.target.value })} />
              <input className="input-field" placeholder="Address line 1" value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} required />
              <input className="input-field" placeholder="Address line 2 (optional)" value={addr.line2} onChange={(e) => setAddr({ ...addr, line2: e.target.value })} />
              <input className="input-field" placeholder="City" value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} required />
              <input className="input-field" placeholder="State" value={addr.state} onChange={(e) => setAddr({ ...addr, state: e.target.value })} required />
              <input className="input-field" placeholder="Pincode" value={addr.pincode} onChange={(e) => setAddr({ ...addr, pincode: e.target.value })} required />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary">{editingId ? "Update" : "Add"} Address</button>
              <button type="button" onClick={resetAddrForm} className="btn-secondary">Cancel</button>
            </div>
          </form>
        )}
      </div>

      {/* Change password */}
      <form onSubmit={changePassword} className="card space-y-4">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <Lock size={18} /> Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="password"
            className="input-field"
            placeholder="Current password"
            value={pwCurrent}
            onChange={(e) => setPwCurrent(e.target.value)}
            required
          />
          <input
            type="password"
            className="input-field"
            placeholder="New password (min 8 chars)"
            value={pwNew}
            onChange={(e) => setPwNew(e.target.value)}
            required
          />
        </div>
        <button type="submit" disabled={changingPw} className="btn-primary disabled:opacity-60">
          {changingPw ? "Updating…" : "Update Password"}
        </button>
      </form>

      <p className="text-xs text-gray-400 flex items-center gap-1.5 justify-center">
        <ShieldCheck size={14} /> Your data is encrypted and never shared without consent.
      </p>
    </div>
  );
}
