# CampusFind — Campus Lost & Found Registry

CampusFind is a full-stack, role-based campus lost-and-found web application built with **React + Vite**, **Tailwind CSS**, and **Supabase** (PostgreSQL, Auth, Row Level Security, SQL Views, and Triggers).

---

## Live Deployment
- **Production URL (Vercel):** `https://<your-app>.vercel.app` *(update after deploying)*

---

## Key Features & Role-Based Access Control

### Standard User (`user`)
- **Authentication:** Sign up with school ID/email, log in, and sign out via Supabase Auth.
- **Submit Reports:** Report lost or found items with category, tags, location, event date, and validation.
- **Full CRUD on Own Pending Items:** View, edit, and delete/withdraw pending reports and pending ownership claims with confirmation dialogs.
- **Browse & Search:** Keyword search plus filters by report type (`Lost`/`Found`), category, tag, and sort order.
- **Claim Found Items:** Submit proof of ownership on approved found listings and track claim decisions.

### Administrator (`admin`)
- **Admin Summary Dashboard:** Real-time KPIs (`Total Reports`, `Pending Reports`, `Approved Reports`, `Pending Claims`) backed by the `admin_dashboard_summary` SQL view (with query fallback).
- **Reports Management:** Filter/search all submitted reports, approve or reject pending submissions, and delete invalid records.
- **Claims Management:** Review claimant proof of ownership, approve or reject pending claims, and delete invalid claims.

---

## Tech Stack
- **Frontend:** React 19, Vite, React Router DOM, Tailwind CSS v4
- **Backend & Database:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Hosting:** Vercel (with `vercel.json` SPA rewrites)

---

## Database Schema Summary (3NF)
Full SQL definitions, constraints, RLS policies, view, and trigger are located in [`supabase/schema.sql`](supabase/schema.sql) (plus [`supabase/migration_additions.sql`](supabase/migration_additions.sql) for incremental setup).

1. `profiles` — User accounts linked to `auth.users(id)` with `role` (`admin` | `user`).
2. `categories` — Item categories (e.g., Electronics, Wallets & IDs, Accessories).
3. `reports` — Lost and found item submissions linked to `profiles` and `categories`.
4. `claims` — Ownership claim requests linked to `reports` and `profiles`.
5. `tags` — Descriptive item tags (e.g., Urgent, High Value, Contains ID).
6. `report_tags` — **M:N junction table** resolving the many-to-many relationship between `reports` and `tags`.

**Database Objects:**
- **Trigger & Function:** `on_auth_user_created` / `public.handle_new_user()` automatically creates a `profiles` row on sign-up.
- **SQL View:** `public.admin_dashboard_summary` aggregates report and claim KPIs for the Admin Dashboard.
- **Row Level Security (RLS):** Enabled on all tables with owner and admin policies.

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Create a `.env` file in the project root (never commit `.env` to Git):
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

3. **Set up Supabase:**
   Run [`supabase/schema.sql`](supabase/schema.sql) (or [`supabase/migration_additions.sql`](supabase/migration_additions.sql) if core tables already exist) in your Supabase SQL Editor.

4. **Start the development server:**
   ```bash
   npm run dev
   ```

5. **Build for production:**
   ```bash
   npm run build
   ```

---

## Screenshots
- *Desktop Overview, Browse Registry, Submit Report, My Reports/Claims, and Admin Dashboard screenshots can be placed here.*
