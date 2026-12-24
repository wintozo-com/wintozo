# Winchat_new — Frontend-Only Supabase Connection

## Objective
Winchat_new frontend only — direct Supabase connection, no Node.js backend, matching original WinChat architecture.

## Requirements Met
- ✅ Frontend-only winchat_new connecting directly to Supabase servers/tables/functions (profiles, chats, messages, call_signals, storage buckets) — no local Postgres, no DATABASE_URL, no Node.js backend
- ✅ Auth via Supabase Auth (loginAccount, registerAccount, loginByWinpass) using `@/lib/auth-client`
- ✅ Sessions and cookies stay client-side; identity = Supabase user UUID from profiles

## Completed Work
1. **Deleted `winchat_new/server/` directory** — all Node.js backend code removed
2. **Created `src/lib/auth-client.ts`** — single shared Supabase client with:
   - `loginAccount(username, password)` — sign in with password
   - `registerAccount({username, nickname, password})` — sign up + auto-login
   - `loginByWinpass(code)` — normalize `33b42-XXXXXXXXXXXX` and login via WinPass RPC
   - `fetchProfile(id, accessToken)` — load profile from `profiles` table
   - One Supabase client per tab, avoiding multiple GoTrueClient instances
3. **Updated `vite.config.ts`** — removed proxy to Node server, Vite serves SPA only
4. **Updated `src/components/App.tsx`** — session init, onAuth, logout, finishOobe all use `@/lib/auth-client` directly; removed all Node.js imports
5. **Updated `src/components/Auth.tsx`** — submit uses `@/lib/auth-client` login/register/winpass; passes supabaseToken to onAuth
6. **Updated `src/components/useMessenger.ts`** — Supabase Realtime channels:
   - `sidebar:${meId}` — chat list updates (postgres_changes)
   - `user:${meId}` — new chat notifications (broadcast)
   - `winchat:presence` — online presence
   - `chat:${chatId}` — realtime messages (postgres_changes INSERT)
7. **Updated `src/components/Messenger.tsx`** — accepts `sbToken` prop, subscribes to realtime channels on mount
8. **`npm run build` passes** — Vite builds successfully to `dist/`

## Architecture
- **Pure frontend → Supabase** — no backend processes running
- **Supabase Auth** — all auth flows through `@/lib/auth-client`
- **Supabase Realtime** — websockets for chat messages, chat list updates, typing indicators, presence
- **Identity** = Supabase user UUID from `profiles` table
- **No DATABASE_URL, no Postgres, no `pg` package, no Drizzle ORM**

## Files Modified/Created
- `winchat_new/src/lib/auth-client.ts` — new, shared Supabase client
- `winchat_new/src/components/App.tsx` — rewrote to use auth-client directly
- `winchat_new/src/components/Auth.tsx` — rewrote auth flows
- `winchat_new/src/components/Messenger.tsx` — realtime subscriptions
- `winchat_new/src/lib/useMessenger.ts` — Supabase Realtime hooks
- `winchat_new/vite.config.ts` — removed proxy config
- `winchat_new/server/` — deleted entirely