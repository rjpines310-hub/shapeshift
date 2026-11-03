# Gym Website - Setup Instructions

## Project Structure
This is a full-stack gym website and management system with:
- Frontend: React + TypeScript + Vite + Tailwind CSS
- Backend: Node.js + Express + TypeScript
- Database: MySQL + Prisma ORM

## Prerequisites
- Node.js (v18+ or v20+)
- MySQL (or Docker)
- npm or yarn

## Setup

### 1. Install Dependencies
`ash
npm install
cd client && npm install
cd ../server && npm install
`

## 2. Database Setup

### Option A: Using Docker (Recommended)
`ash
docker-compose up -d
`

### Option B: Local MySQL
Create a database named \gym_db\ and update server/.env with your credentials.

### 3. Configure Environment Variables
Update \server/.env\ with your database credentials and secrets.

### 4. Run Prisma Migrations
`ash
cd server
npx prisma migrate dev --name init
npx prisma generate
npx prisma db seed
`

### 5. Start Development Servers

#### Terminal 1 - Backend
`ash
cd server
npm run dev
`

#### Terminal 2 - Frontend
`ash
cd client
npm run dev
`

Frontend: http://localhost:5173
Backend: http://localhost:5000

## Features
- Public website with all pages
- Member portal
- Admin dashboard
- Class booking
- Attendance with QR codes
- Payment management
- POS system
- Reports & analytics

## Deploying to Vercel

The client and API deploy together as one Vercel project: the React build is served as static files and
every `/api/*` request goes to the Express app as a serverless function (`api/index.js`, `vercel.json`).

1. **Database:** create a hosted MySQL database (e.g. TiDB Cloud Serverless or Aiven, both with free tiers).
   Migrations run automatically on every deploy; seed sample data once from your machine:
   `cd server && DATABASE_URL="<hosted url>" npx prisma db seed`
2. **Import the repo** in Vercel (Add New → Project). Keep the root directory as the repo root; build settings come from `vercel.json`.
3. **Storage:** in the project's Storage tab, create a **Blob** store and connect it. This adds `BLOB_READ_WRITE_TOKEN`,
   so uploaded images go to Blob instead of the read-only filesystem.
4. **Environment variables** (Settings → Environment Variables), see `server/.env.example`:
   `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `NODE_ENV=production`, `CLIENT_URL`, `CRON_SECRET`.
5. **Deploy**, then log in as the seeded admin and change every sample password.

A daily Vercel Cron job (`/api/cron/maintenance`, 16:00 UTC) expires memberships and sends reminders; it replaces the
hourly timer used by `npm run dev`.
