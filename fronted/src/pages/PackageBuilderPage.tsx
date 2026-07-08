import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus, Trash2, Search as SearchIcon, CheckCircle2, AlertCircle, CalendarDays, Users } from "lucide-react";
import { searchApi, packagesApi } from "../services/api";
import { apiErrorMessage, formatCurrency } from "../utils/format";
import type { PackageQuote, PackageServiceLine, Service } from "../types";

/** Custom package builder: service selection, pricing with savings, availability, booking (53.4). */
export default function PackageBuilderPage() {
  const navigate = useNavigate();

  const [selected, setSelected] = useState<PackageServiceLine[]>([]);
  const [eventDate, setEventDate] = useState("");
  const [guestCount, setGuestCount] = useState(100);

  // Service search
  const [term, setTerm] = useState("");
  const [options, setOptions] = useState<Service[]>([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<number | null>(null);

  // Quote
  const [quote, setQuote] = useState<(PackageQuote & { id?: string }) | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [booking, setBooking] = useState(false);

  const SAVE_KEY = "saved_package_draft";

  // Restore a previously saved draft on first load.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { selected: PackageServiceLine[]; eventDate: string; guestCount: number };
        if (d.selected?.length) setSelected(d.selected);
        if (d.eventDate) setEventDate(d.eventDate);
        if (d.guestCount) setGuestCount(d.guestCount);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const saveForLater = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ selected, eventDate, guestCount }));
      toast.success("Package saved. You can finish it later.");
    } catch {
      toast.error("Could not save package");
    }
  };

  const quickAdd = ["Makeup Artist", "Tent House", "Transport", "Security"];

  const onSearch = (value: string) => {
    setTerm(value);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (value.trim().length < 2) {
      setOptions([]);
      return;
    }
    setSearching(true);
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await searchApi.services({ query: value.trim(), limit: 8 });
        setOptions(res.results);
      } catch {
        setOptions([]);
      } finally {
        setSearching(false);
      }
    }, 350);
  };

  const addService = (svc: Service) => {
    if (selected.some((s) => s.serviceId === svc.id)) {
      toast("Already added");
      return;
    }
    setSelected((prev) => [
      ...prev,
      {
        serviceId: svc.id,
        serviceName: svc.name,
        amount: svc.discountedPrice ?? svc.basePrice ?? 0,
        vendorId: svc.vendorId,
      },
    ]);
    setTerm("");
    setOptions([]);
    setQuote(null);
  };

  const removeService = (serviceId: string) => {
    setSelected((prev) => prev.filter((s) => s.serviceId !== serviceId));
    setQuote(null);
  };

  // Recompute quote whenever the package contents change.
  useEffect(() => {
    if (selected.length < 2 || !eventDate) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setQuoting(true);
    packagesApi
      .buildCustom({
        services: selected,
        eventDate: new Date(eventDate).toISOString(),
        guestCount,
      })
      .then((q) => {
        if (!cancelled) setQuote(q);
      })
      .catch(() => {
        if (!cancelled) setQuote(null);
      })
      .finally(() => {
        if (!cancelled) setQuoting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, eventDate, guestCount]);

  const baseTotal = selected.reduce((s, x) => s + x.amount, 0);

  // Indicative platform fee shown in the summary (authoritative amount is
  // recalculated by the backend at booking time).
  const PLATFORM_FEE_PERCENT = 10;
  const afterDiscount = quote ? quote.finalTotal : baseTotal;
  const platformFee = Math.round((afterDiscount * PLATFORM_FEE_PERCENT) / 100);
  const grandTotal = afterDiscount + platformFee;

  const book = async () => {
    if (!eventDate) {
      toast.error("Select an event date");
      return;
    }
    if (selected.length < 2) {
      toast.error("Add at least two services to build a package");
      return;
    }
    setBooking(true);
    try {
      const persisted = await packagesApi.buildCustom({
        name: "Custom Package",
        services: selected,
        eventDate: new Date(eventDate).toISOString(),
        guestCount,
        persist: true,
      });
      if (!persisted.id) {
        toast.error("Could not create package. Please try again.");
        return;
      }
      const newBooking = await packagesApi.book(persisted.id, {
        eventDate: new Date(eventDate).toISOString(),
        guestCount,
        eventType: "Package",
      });
      toast.success("Package booked! Complete the advance payment.");
      navigate(`/bookings/${newBooking.id}/pay`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not book package"));
    } finally {
      setBooking(false);
    }
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Build Your Event Package</h1>
      <p className="text-gray-500 mb-6">
        Combine multiple services into a single package and unlock bundled savings.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Event basics */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Event Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative">
                <label className="label">Event Date</label>
                <CalendarDays size={16} className="absolute left-3 top-[38px] text-gray-400" />
                <input
                  type="date"
                  min={today}
                  className="input-field pl-9"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                />
              </div>
              <div className="relative">
                <label className="label">Guests</label>
                <Users size={16} className="absolute left-3 top-[38px] text-gray-400" />
                <input
                  type="number"
                  min={1}
                  className="input-field pl-9"
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value) || 0)}
                />
              </div>
            </div>
          </section>

          {/* Service search */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Add Services</h2>
            <div className="relative">
              <SearchIcon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="input-field pl-9"
                placeholder="Search services to add (e.g. caterer, photographer)..."
                value={term}
                onChange={(e) => onSearch(e.target.value)}
              />
              {(options.length > 0 || searching) && (
                <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-72 overflow-y-auto">
                  {searching && <li className="px-4 py-2 text-sm text-gray-400">Searching...</li>}
                  {options.map((svc) => (
                    <li key={svc.id}>
                      <button
                        type="button"
                        onClick={() => addService(svc)}
                        className="w-full text-left px-4 py-2 hover:bg-gray-50 flex items-center justify-between gap-2"
                      >
                        <span>
                          <span className="text-sm font-medium text-gray-900">{svc.name}</span>
                          <span className="block text-xs text-gray-500">{svc.vendor?.businessName}</span>
                        </span>
                        <span className="text-sm text-primary-600 inline-flex items-center gap-1">
                          <Plus size={14} /> {formatCurrency(svc.discountedPrice ?? svc.basePrice)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Quick add by category */}
            <div className="flex flex-wrap gap-2 mt-3">
              {quickAdd.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSearch(q)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 bg-primary-50 border border-primary-200 rounded-full px-3 py-1.5 hover:bg-primary-100"
                >
                  <Plus size={12} /> {q}
                </button>
              ))}
            </div>

            {/* Selected services */}
            <div className="mt-4 space-y-2">
              {selected.length === 0 ? (
                <p className="text-sm text-gray-500">No services added yet. Add at least two to build a package.</p>
              ) : (
                selected.map((s) => {
                  const avail = quote?.services?.find((q) => q.serviceId === s.serviceId);
                  const unavailable =
                    quote && (avail as unknown as { available?: boolean })?.available === false;
                  return (
                    <div
                      key={s.serviceId}
                      className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-900">{s.serviceName}</p>
                        {quote && (
                          <p
                            className={`text-xs inline-flex items-center gap-1 ${
                              unavailable ? "text-red-500" : "text-green-600"
                            }`}
                          >
                            {unavailable ? <AlertCircle size={12} /> : <CheckCircle2 size={12} />}
                            {unavailable ? "Unavailable on this date" : "Available"}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-gray-900">{formatCurrency(s.amount)}</span>
                        <button
                          onClick={() => removeService(s.serviceId)}
                          className="text-gray-400 hover:text-red-500"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Summary */}
        <div className="space-y-6">
          <section className="card sticky top-20">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Package Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Services</dt>
                <dd className="text-gray-800">{selected.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Base total</dt>
                <dd className="text-gray-800">{formatCurrency(quote?.baseTotal ?? baseTotal)}</dd>
              </div>
              {quote && quote.savings > 0 && (
                <>
                  <div className="flex justify-between text-green-600">
                    <dt>Bundle discount ({quote.discountPercentage}%)</dt>
                    <dd>- {formatCurrency(quote.discountAmount)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">Subtotal after discount</dt>
                    <dd className="text-gray-800">{formatCurrency(quote.finalTotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">Platform fee ({PLATFORM_FEE_PERCENT}%)</dt>
                    <dd className="text-gray-800">{formatCurrency(platformFee)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-gray-200 pt-2 font-bold">
                    <dt>Total Package</dt>
                    <dd className="text-primary-600">{formatCurrency(grandTotal)}</dd>
                  </div>
                </>
              )}
            </dl>

            {quote && quote.savings > 0 && (
              <div className="mt-3 bg-green-50 text-green-700 text-sm rounded-lg px-3 py-2 text-center font-medium">
                You save {formatCurrency(quote.savings)} with this package!
              </div>
            )}

            {quoting && <p className="text-xs text-gray-400 mt-3 text-center">Calculating savings...</p>}

            {quote && quote.allAvailable === false && (
              <p className="text-xs text-red-500 mt-3 inline-flex items-center gap-1">
                <AlertCircle size={12} /> Some services are unavailable on the selected date.
              </p>
            )}

            <button
              onClick={book}
              className="btn-primary w-full py-3 mt-5"
              disabled={booking || selected.length < 2 || !eventDate || quote?.allAvailable === false}
            >
              {booking ? "Processing..." : "Book Package"}
            </button>
            <button
              onClick={saveForLater}
              disabled={selected.length === 0}
              className="btn-secondary w-full mt-2 disabled:opacity-50"
            >
              Save Package for Later
            </button>
            {selected.length < 2 && (
              <p className="text-xs text-gray-400 text-center mt-2">Add at least two services to book.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
