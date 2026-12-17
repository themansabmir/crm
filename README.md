# ElqoraLabs Internal Sales CRM

A lightweight internal CRM built with Next.js App Router, TypeScript, Tailwind CSS, MongoDB, Mongoose, Zod, bcrypt, and Lucide icons.

## Requirements

- Node.js 20.9 or newer
- pnpm (or npm)
- A MongoDB Atlas cluster or compatible MongoDB deployment

## Local setup

1. Install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `MONGODB_URI` to your database connection string. Add the app host to the Atlas network access list and create a database user with read/write permissions.
4. Set `AUTH_SECRET` to a unique random value of at least 32 characters. For example, generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.
5. Set `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` in `.env.local`. These are only read by the seed script; they are never compiled into client code. Use the organization’s initial credentials and change the password at first sign-in.
6. Create the initial admin: `pnpm seed`.
7. Start the application: `pnpm dev`, then visit `http://localhost:3000`.

The seed operation creates one Super Admin only when the configured email is absent. The password is bcrypt hashed, and the account must change it on first login. Keep `.env.local` private and never commit it.

If the local seed command cannot reach Atlas, the app also provides a one-time Postman bootstrap endpoint. Start the app after setting `BOOTSTRAP_TOKEN`, then send a `POST` request to `http://localhost:3000/api/bootstrap/<BOOTSTRAP_TOKEN>` with no headers or body. Copy the token from `.env.local`. The URL is a bearer secret; use it once and keep it private. The route refuses to create a duplicate initial admin.

## Features

- Credentials login with an HTTP-only signed session, active-account enforcement, and first-login password change.
- Server-side role checks on protected API operations. Members cannot create or delete leads or manage users.
- Contact CRUD with duplicate checks and protection against deleting contacts that still have leads.
- Lead records linked to contacts, next-action management, pipeline changes, and append-only activity timelines.
- Dashboard metrics and recent/upcoming/overdue records based on MongoDB data.
- User creation and activation management for Super Admins.
- Search, pipeline and priority filtering, responsive lead table and Kanban view.

## Production deployment

Deploy to a Node.js host such as Vercel. Configure the same environment variables in the deployment environment, use a production MongoDB Atlas database with TLS and restricted network access, run `pnpm build`, then deploy the generated Next.js app. Run `pnpm seed` once against the production database before the first login. Set `NODE_ENV=production` in the host so session cookies are secure. Back up the database regularly and rotate `AUTH_SECRET` only with a planned sign-out of existing sessions.

## Notes

- All CRM records are stored in MongoDB; the application does not use mock records.
- The initial admin email and password are environment configuration, not source defaults. Provide the email and password requested for the organization in `.env.local` before running the seed.
- Lead and contact list APIs cap responses at 500 records; use search to narrow larger workspaces. Cursor pagination can be added as the dataset grows.
- Configure Atlas networking and environment secrets before starting. Without `MONGODB_URI` and `AUTH_SECRET`, protected routes intentionally cannot operate.
