# CAMPUSFIND

A role-based campus lost and found registry and claim management system for Davao Oriental State University (DOrSU), Mati City.

Students report lost and found items, search the approved registry, and send proof-of-ownership claims. School personnel review every report and claim.

**Live site:** https://campusfind-nine-virid.vercel.app

## Features

- Email and password registration and login (Supabase Auth)
- Two roles, Standard User and Administrator, with protected pages
- Report lost or found items with a map location, contact number, item picture, and tags
- Search and filter approved items by keyword, type, category, and tag
- Claims with a proof description and a proof picture
- Administrator dashboard, report and claim review, and rejection reasons
- Profile pictures for every user
- Row Level Security on every table and private storage buckets for pictures
- Responsive design for desktop, tablet, and mobile

## Tech Stack

React 19, Vite, React Router, Tailwind CSS 4, Leaflet, Supabase (PostgreSQL, Auth, Storage, RLS), GitHub, Vercel.

## Getting Started

1. Clone the repository and install the packages:

   ```bash
   git clone https://github.com/chrisesteban2006-byte/campusfind.git
   cd campusfind
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your own Supabase project URL and publishable key.
3. Run the database script in the Supabase SQL Editor.
4. Start the app:

   ```bash
   npm run dev
   ```

## Security Notes

- The `.env` file is never uploaded to GitHub.
- Only the publishable key is used in the browser. The service-role key is never used.
- Row Level Security is enabled on all application tables.

## Project

Final project for Web Development and Database Management, Bachelor of Science in Information Technology.