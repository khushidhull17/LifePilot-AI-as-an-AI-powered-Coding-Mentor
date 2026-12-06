# LifePilot AI — Summary

## Problem
Beginner coders often jump between random tutorials without a clear path, feedback, or safe practice. They need structured guidance, help debugging, and a simple way to track progress without expensive tooling.

## What we built
LifePilot AI is a MERN web app that acts as a personal coding mentor. It provides AI-generated learning roadmaps, a mentor chat, a code debugger (analysis only, never executes code), project recommendations, practice challenges, progress tracking, and an admin workspace. It also includes secure billing with free/paid plans, per-action AI tokens, and Razorpay + Stripe payments.

## How it works
- **Frontend:** React + Vite + Tailwind. Learners sign in, complete onboarding, and use dashboard/roadmap/mentor/debugger/practice/projects/billing pages. Token balance updates from server responses.
- **Backend:** Node/Express + MongoDB (Mongoose). JWT auth protects APIs; Zod validates input; role/permission guards protect admin actions.
- **AI:** Server-side provider gateway (TokenRouter/Gemini/Grok/LinkAI/DeepSeek with fallbacks) generates roadmaps, mentor replies, debug analysis, project ideas, and agent plans. User code is treated as text only.
- **Billing/tokens:** Plans live in MongoDB (INR minor units). Checkout sends only plan ID + gateway; server creates/verifies payment. Webhooks are raw-body signature-verified and idempotent. Fixed token costs are charged before AI actions and auto-refunded on failure; admin/demo accounts bypass charges.
- **Admin:** Superadmins manage users, content, roadmaps (manual or AI-drafted), plans, subscriptions, token adjustments, and audit logs.
