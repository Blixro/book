import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import { chatApi, bookingsApi, type ChatMessage } from "../services/api";
import { useAppSelector } from "../store/hooks";
import { apiErrorMessage } from "../utils/format";
import type { Booking } from "../types";
import toast from "react-hot-toast";

export default function ChatPage() {
  const { bookingId = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAppSelector((s) => s.auth);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const sortAsc = (m: ChatMessage[]) =>
    [...m].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const load = async (initial = false) => {
    try {
      const msgs = await chatApi.messages(bookingId, { limit: 100 });
      setMessages(sortAsc(msgs));
      if (initial) chatApi.markRead(bookingId).catch(() => undefined);
    } catch (e) {
      if (initial) toast.error(apiErrorMessage(e, "Could not load chat"));
    } finally {
      if (initial) setLoading(false);
    }
  };

  useEffect(() => {
    if (!bookingId) return;
    setLoading(true);
    bookingsApi.getById(bookingId).then(setBooking).catch(() => undefined);
    load(true);
    const t = setInterval(() => load(false), 4000); // light polling
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = text.trim();
    if (!msg) return;
    setSending(true);
    setText("");
    try {
      const created = await chatApi.send(bookingId, msg);
      setMessages((prev) => sortAsc([...prev, created]));
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not send"));
      setText(msg);
    } finally {
      setSending(false);
    }
  };

  const vendorName = booking?.vendor?.businessName ?? "Vendor";

  return (
    <div className="max-w-2xl mx-auto flex flex-col h-[calc(100vh-4rem)] md:h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 bg-white">
        <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <div className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center font-semibold">
          {vendorName.charAt(0)}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 truncate">{vendorName}</p>
          <p className="text-xs text-gray-400 truncate">
            {booking?.bookingNumber ? `#${booking.bookingNumber}` : "Booking chat"}
          </p>
        </div>
        {booking && (
          <Link to={`/bookings/${bookingId}`} className="ml-auto text-xs text-primary-600">
            View booking
          </Link>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2 bg-gray-50">
        {loading ? (
          <p className="text-center text-gray-400 text-sm py-8">Loading…</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-gray-400 text-sm py-8">
            No messages yet. Say hello 👋
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === user?.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                    mine ? "bg-primary-600 text-white rounded-br-sm" : "bg-white border border-gray-200 text-gray-800 rounded-bl-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.message}</p>
                  <p className={`text-[10px] mt-1 ${mine ? "text-primary-100" : "text-gray-400"}`}>
                    {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form onSubmit={send} className="flex items-center gap-2 px-4 py-3 border-t border-gray-200 bg-white">
        <input
          className="input-field"
          placeholder="Type a message..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={sending || !text.trim()} className="btn-primary px-4 disabled:opacity-50">
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
