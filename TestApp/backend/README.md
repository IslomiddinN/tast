# TestApp Backend

Minimal local API for the Expo app. It uses only Node.js built-in modules and stores data in `backend/data/store.json`.

## Run

```powershell
npm.cmd run backend
```

Healthcheck:

```powershell
Invoke-RestMethod http://localhost:3001/health
```

## App Env

Create `.env` in the project root:

```env
EXPO_PUBLIC_API_URL=http://localhost:3001
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
EXPO_PUBLIC_FIXER_API_KEY=your-fixer-api-key
```

Restart Expo after changing `.env`.

For a physical phone, replace `localhost` with the computer LAN IP, for example:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.20:3001
```

On iOS, restart Expo after changing `.env`. If you use a development build,
rebuild it after changing `ios.infoPlist` settings in `app.json`.

## Endpoints

- `GET /health`
- `GET /balances`
- `POST /balances` with `{ "currency": "USDT", "amount": 10 }`
- `GET /notifications`
- `POST /notifications` with `{ "title": "...", "message": "...", "date": "..." }`

All endpoints except `/health` expect `Authorization: Bearer <token>`.
