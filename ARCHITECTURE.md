# PulseChat Architecture & Engineering Guide

## 1. Folder Structure

```text
server/
  config/         # Environment & DB config (env.js, db.js, multiDb.js, permissions.js)
  controllers/    # Business logic & request handlers (auth, users, chat, groups, business, admin, onboarding)
  jobs/           # Background schedulers (retention, maintenance, recurring business billing)
  middlewares/    # Auth, RBAC, maintenance, feature flags, business guard, onboarding guard, errorHandler
  models/         # Mongoose schemas (User, Conversation, Message, Business*, Onboarding*, SystemConfig, etc.)
  routes/         # Express route modules + centralized barrel (routes/index.js)
  services/       # Storage adapters (Cloudinary, Pinata, Local) & email service
  sockets/        # Socket.IO handlers (presence, messaging, WebRTC calls, live notifications)
  utils/          # Pure helpers (AppError, gstCalculator, invoiceNumberHelper, durationHelper, verificationAutomation)
  server.js       # App bootstrap & lifecycle

client/src/
  config/         # Frontend environment configuration (env.js)
  constants/      # Shared constants & localStorage keys (constants/index.js)
  services/       # Centralized API client (apiClient.js)
  hooks/          # Reusable hooks (useApiRequest, useAudioActivity, usePushNotifications, usePWAInstall)
  context/        # React Context state (Auth, Chat, Call, Socket, FeatureFlags, Maintenance, Status, Theme)
  components/
    admin/        # Super Admin dashboard tabs & controls
    business/     # Business Room workspace, billing, invoices, CRM, automation
    call/         # Voice/video call modals
    chat/         # Sidebar, ChatArea, MessageBubble, ExploreApps, FriendMatch
    common/       # Reusable UI primitives + barrel export (common/index.js)
    modals/       # Drawers & dialogs (GroupInfoDrawer, UserInfoDrawer, etc.)
    onboarding/   # Dynamic onboarding gate
    settings/     # User settings & profile
    status/       # Stories rail, creator, and viewer
  pages/          # Route-level pages (/login, /register, /verify-email, /chat, /admin, /media)
```

## 2. Environment Configuration
- **Backend**: Centralized in `server/config/env.js` (reads `server/.env`). Validates `CLIENT_URL` in production and exposes `PORT`, `MONGODB_URI`, `ALLOWED_ORIGINS`, `CLOUDINARY`, and `PINATA` config.
- **Frontend**: Centralized in `client/src/config/env.js` (`APP_NAME`, `SERVER_URI`, `API_URL`, `isDev`, `isProd`). Never store API secrets in `client/`.

## 3. Scalable API Structure
All REST modules are mounted in `server/routes/index.js` via `registerApiRoutes(app, { authLimiter })`:
- `/api/auth` — Auth, registration, login, email verification, password reset
- `/api/users` — Profile, search (excludes `isOfficial`), sessions, uploads, `/my-media`
- `/api/chats`, `/api/groups`, `/api/messages` — Messaging, custom roles, tags, clean/trash, old data requests
- `/api/business` — Business rooms, CRM, products, billing, unique invoices, payments/revoke, automation, reminders, clean/trash, old data requests
- `/api/onboarding` — Dynamic data collection fields & per-user mandatory enforcement
- `/api/explore-apps` — Public & developer app listings
- `/api/status`, `/api/announcements`, `/api/reports`, `/api/export`, `/api/friend-match`, `/api/friends`
- `/api/admin` — Super Admin controls, RBAC, storage provider config, platform media, verification automation rules, trash DB, entity old data requests

## 4. Error Handling
- **Backend**:
  - `server/utils/AppError.js` provides `AppError(message, statusCode, code, details)` and `asyncHandler(fn)`.
  - `server/middlewares/errorHandler.js` normalizes CORS, Mongoose `CastError`/`ValidationError`/duplicate key `11000`, JWT, Multer, and operational errors into `{ success: false, code, message }`.
- **Frontend**:
  - `client/src/services/apiClient.js` throws normalized `ApiError` objects with `status`, `code`, and `data` (handles JSON, `FormData`, credentials, and timeouts).
  - `client/src/components/common/UiStates.jsx` exports consistent `LoadingState`, `EmptyState`, and `ErrorBanner` components.

## 5. State Management
- **Global App State**: React Context providers in `client/src/context/` (`AuthContext`, `SocketContext`, `ChatContext`, `CallContext`, `StatusContext`, `FeatureFlagsContext`, `MaintenanceContext`, `ThemeContext`, `StoryRingContext`).
- **Async Request State**: `client/src/hooks/useApiRequest.js` encapsulates `{ data, loading, error, execute, reset }` so UI components stay declarative.
- **Persistent Keys**: Defined in `client/src/constants/index.js` (`STORAGE_KEYS`).

## 6. Naming Conventions
- React components & pages: `PascalCase.jsx`
- Hooks: `useCamelCase.js`
- Controllers, routes, services, utils: `camelCase.js`
- Mongoose models: `PascalCase.js`
- Shared constants: `UPPER_SNAKE_CASE`
