# open-macros

Track what you eat each day, with calories and macros. Built to use on a phone, from the home screen.

- Rings show the calories, protein, carbs and fat you have left today
- Type foods in once from the label, in grams or pieces, then reuse them
- Scan a barcode to add a packaged food: it's looked up in [Open Food Facts](https://world.openfoodfacts.org) and fills in the form for you to check
- Search also finds common Dunnes Stores foods and a few other brands. Tap one and it's added to your library with its numbers
- Tick a few entries to save them as a meal you can log in one go
- Keep track of your stock: scan what you buy and pick its expiry date. Logging food takes it off by itself, and Today shows what's expiring soon and what's running low
- Different brands of the same thing (rice, pasta) count as one item: the first scan of a new barcode asks which item it is
- Optional kitchen scale: a 7" touchscreen food tracker that weighs and scans. It works on its own from a microSD card, and with a token from Settings it syncs with the app. See [docs/kitchen-scale.md](docs/kitchen-scale.md)
- Each entry keeps its own numbers, so editing a food never changes your history
- Days reset at midnight
- Sign in with Google; only your account can use it

## Try it without setting anything up

```bash
pnpm install
pnpm demo
```

Demo mode keeps sample data in your browser. Nothing is sent anywhere.

## Set it up for real

You need a free [Supabase](https://supabase.com) project and a Google Cloud project for the sign-in.

1. **Database.** In Supabase, open SQL Editor, paste all of [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) and run it, then do the same, in order, with [`0002_barcodes.sql`](supabase/migrations/0002_barcodes.sql), [`0003_stock.sql`](supabase/migrations/0003_stock.sql), [`0004_scale.sql`](supabase/migrations/0004_scale.sql) and [`0005_brands.sql`](supabase/migrations/0005_brands.sql), [`0006_scale_screen.sql`](supabase/migrations/0006_scale_screen.sql). It creates the tables and the rules that keep each person's data private, and gives a new account starter foods and targets.
2. **Google sign-in key.** In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), set up the OAuth consent screen (External, Testing, with your Gmail as a test user), then create an OAuth client ID of type **Web application**:
   - Authorized JavaScript origins: `https://open-macros.vercel.app` and `http://localhost:5173`
   - Authorized redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. **Turn on Google in Supabase.** Authentication › Sign In / Providers › Google: switch it on and paste the client ID and secret.
4. **Tell Supabase where the app lives.** Authentication › URL Configuration: set Site URL to `https://open-macros.vercel.app` and add `http://localhost:5173` to Redirect URLs.
5. **Environment variables.** Copy `.env.example` to `.env.local` for your machine, and add the same two values in Vercel › Settings › Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
6. **Deploy** to Vercel, open the site and sign in with Google once.
7. **Lock it to you.** Back in Authentication › Sign In / Providers, turn off **Allow new users to sign up**. Your account keeps working; nobody else can make one.
8. **On your iPhone**, open the site in Safari, tap Share, then **Add to Home Screen**.

## Commands

| Command          | What it does                                        |
| ---------------- | --------------------------------------------------- |
| `pnpm dev`       | Runs the app at http://localhost:5173               |
| `pnpm demo`      | Runs it with sample data and no Supabase            |
| `pnpm test`      | Runs the tests for the maths, dates and search      |
| `pnpm typecheck` | Checks the types                                    |
| `pnpm lint`      | Lints the code                                      |
| `pnpm build`     | Builds the site into `dist/`                        |

CI runs lint, typecheck, tests and build on every push to `main` and every pull request.

## How the code is laid out

```
api/            Vercel functions: barcode lookup in Open Food Facts, and the kitchen scale
firmware/       the kitchen scale's ESP32 code
src/
  app/          routes and the sign-in gate
  screens/      one folder per screen (today, search, library, ...)
  components/   shared pieces (ring, sheet, stepper, ...)
  lib/          the maths, dates and search, with their tests
  lib/data/     Supabase, demo storage, React Query hooks
supabase/       the database setup
```

Conventions: a component file declares no types (they go in `<name>.types.ts` next to it), and imports use `@/` instead of `../`.

## Stack

Vite, React, TypeScript, Tailwind CSS, TanStack Query, React Router and Supabase, hosted on Vercel.
