# My Grocery List

A mobile-first, offline-first PWA for creating and sharing grocery lists. It uses React, TypeScript, Vite, Tailwind CSS, Dexie/IndexedDB, Supabase, Cache Storage, and Workbox.

## Install dependencies

```bash
npm install
```

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/setup.sql` in the Supabase SQL editor.
3. Create a public Storage bucket named `grocery-images`.
4. Copy `.env.sync.example` to `.env.sync` and fill in the project URL and **service-role key**. This file is ignored by Git and is used only by the local sync script. Never use the service-role key in the app or Vercel frontend variables.
5. Copy the project URL and anonymous key into `.env.local` for the customer-facing app:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anonymous-key
```

The `products.json` file in the project root is the catalogue source. Add entries to its `products` array; the app always displays them alphabetically by name. Product names must be unique, ignoring case and surrounding whitespace; the sync tool rejects duplicates before uploading, and the app validates the downloaded catalogue. Supported units are `kg`, `litre`, `number`, and `rupee`; rupee quantities are selected from Rs.1–5, Rs.10, Rs.15, Rs.20, Rs.25, Rs.30, Rs.40, or Rs.50. Each `image_file` must point to the exact file inside `public/images/`; the sync tool does not restrict its extension and uses the file's MIME type when known. The browser still needs to support the image format to display it. The sync tool uploads images into `products/` in the `grocery-images` bucket and writes the matching product rows to Supabase. The slash-prefixed `_example_not_synced` section documents supported values and is ignored by both the app and sync tool.

The database setup also creates a case-insensitive unique index for product names. For an existing Supabase project, run the `products_name_unique_idx` statement in `supabase/setup.sql` once in the SQL Editor after confirming there are no duplicate product names.

To sync once:

```bash
npm run products:sync
```

To keep watching `products.json` and `public/images` and automatically sync changes while the watcher is running:

```bash
npm run products:watch
```

Leave that terminal open and connected to the internet. Add or edit product entries and image files, then save them; sync errors are shown in the terminal. Removing a product from `products.json` marks it inactive in Supabase; it does not delete the row or image. Keep at least one product in the JSON file.

The app uses the JSON catalogue as its local development fallback when Supabase frontend credentials are not configured.

## Local development

```bash
npm run dev
```

Open the displayed local URL. The initial setup downloads the catalogue and every product image once. The Supabase catalogue is not requested during subsequent launches.

## Production build

```bash
npm run build
npm run preview
```

The build output is in `dist/`. `vercel.json` provides SPA route rewriting.

## Deploy to Vercel

1. Import the repository in Vercel.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Project Settings > Environment Variables. Do not set `SUPABASE_SERVICE_ROLE_KEY` in Vercel for the frontend.
3. Deploy with the standard Vite build settings:
   - Build command: `npm run build`
   - Output directory: `dist`

## Install on iPhone

1. Open the deployed HTTPS URL in Safari.
2. Tap the Share button.
3. Choose **Add to Home Screen**.
4. Open the app from the Home Screen.

Complete the first setup while connected to the internet. After setup, the app loads products and images from IndexedDB and Cache Storage without Supabase requests.

Existing devices keep their one-time downloaded catalogue. Products synced later appear on newly initialized devices; existing devices must clear their local site data and initialize again to get catalogue changes.

## iOS storage limitation

iOS and Safari may evict website storage when storage is limited or if a PWA is not used for a long period. If local product data or images are missing, the app's setup/recovery screen should be used to restore the catalogue while online. Browser storage persistence is requested with `navigator.storage.persist()` when supported.

## Cart behavior

Cart entries are stored in IndexedDB and remain after refresh, app closure, and connectivity loss. Sharing never clears the cart. Use **Clear entire list** only when the user explicitly wants to start over.
