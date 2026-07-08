# Real-time (Socket.io) — Client Hook Contract

Task 69.1 / 69.2. This documents the contract the user app, vendor panel, and
admin panel use to connect to the backend Socket.io server and receive live
notifications and chat.

The server is attached to the same HTTP server as the REST API (same origin /
port). All of `backend/src/services/socket.service.ts` is the source of truth;
this file documents the wire contract for frontend integrators.

## 1. Connecting (authentication)

The handshake is authenticated with the same JWT access token used for REST.
Pass it any of three ways (checked in this order):

```ts
import { io } from "socket.io-client";

const socket = io(API_ORIGIN, {
  auth: { token: accessToken },        // preferred
  // OR: extraHeaders: { Authorization: `Bearer ${accessToken}` }
  // OR: query: { token: accessToken }
  withCredentials: true,
  transports: ["websocket"],
});
```

An invalid/expired/missing token rejects the connection with
`Error("Authentication required")` or `Error("Invalid or expired token")`.
Refresh the access token via REST and reconnect.

## 2. Rooms (automatic membership)

On connect the socket automatically joins:

| Room                  | Who joins                                  | Purpose                          |
| --------------------- | ------------------------------------------ | -------------------------------- |
| `user:{userId}`       | every connection                           | per-user notifications (all tabs)|
| `vendor:{vendorId}`   | connections whose token carries `vendorId` | vendor-targeted events           |
| `role:admins`         | `ADMIN` / `SUPER_ADMIN` / `SUB_ADMIN`      | admin broadcasts                 |

Booking conversation rooms (`booking:{bookingId}`) are **opt-in** and
**authorized server-side** — see Chat below.

## 3. Notification events (Task 69.2)

Emitted to the recipient's `user:{userId}` room by the notification dispatcher.

| Event                          | Payload                                                        |
| ------------------------------ | -------------------------------------------------------------- |
| `notification:new`             | `{ id, type, title, message, createdAt }`                      |
| `notification:unread-count`    | `{ count }`                                                    |

Recommended client hook:

```ts
socket.on("notification:new", (n) => {
  showToast(n.title, n.message);          // real-time toast
  pushIntoNotificationCenter(n);
});
socket.on("notification:unread-count", ({ count }) => {
  setBadge(count);                        // live badge update
});
```

Because notifications are addressed to `user:{userId}`, the same contract
covers **users, vendors, and admins** (a vendor/admin is also a user). Admin
fan-out broadcasts may additionally target `role:admins`.

## 4. Chat (Task 70)

Per-booking conversation between the customer and the vendor (admins may
moderate). REST is the source of truth; sockets deliver live updates.

### Join / leave a conversation

```ts
socket.emit("room:join", `booking:${bookingId}`);
socket.on("room:joined", ({ room }) => { /* subscribed */ });
socket.on("room:denied", ({ room }) => { /* not a participant */ });

socket.emit("room:leave", `booking:${bookingId}`);
```

`room:join` is **authorized on the server**: only the booking's customer, the
vendor's owner account, or platform staff may join. Everyone else receives
`room:denied`.

### Chat events (emitted to `booking:{bookingId}`)

| Event          | Payload                                                                  |
| -------------- | ------------------------------------------------------------------------ |
| `chat:message` | `{ bookingId, roomId, message: { id, senderId, senderRole, message, attachments, createdAt, readAt } }` |
| `chat:read`    | `{ bookingId, roomId, readerId, at }`                                    |
| `chat:typing`  | `{ bookingId, userId }`                                                  |

### Sending messages

Send via **REST** (`POST /api/v1/chat/bookings/:bookingId/messages`) — the
server persists and then broadcasts `chat:message` to the room. Typing
indicators are sent over the socket directly:

```ts
socket.emit("chat:typing", { bookingId });   // relayed to the other party
```

See `docs/` and `routes/chat.ts` for the full REST surface:

- `GET  /api/v1/chat/bookings/:bookingId` — get-or-create room + unread count
- `GET  /api/v1/chat/bookings/:bookingId/messages?limit=&before=` — history
- `POST /api/v1/chat/bookings/:bookingId/messages` — send `{ message, attachments }`
- `POST /api/v1/chat/bookings/:bookingId/read` — mark conversation read

Attachments are S3 URLs obtained from the existing `/api/v1/upload` endpoints;
the chat API stores references only.

## 5. Graceful degradation

If the Socket.io server fails to initialize, REST keeps serving and realtime
delivery falls back to a no-op — notifications are still persisted and readable
via `GET /api/v1/notifications`, and chat history via the REST endpoints above.
Clients should always treat realtime as an enhancement over REST polling.
