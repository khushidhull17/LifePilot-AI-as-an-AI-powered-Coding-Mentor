# LifePilot AI — Pitch Deck

Use this as a 6-slide pitch deck (copy into Google Slides/Canva, or export as PDF and share via Drive).

## Slide 1 — Title
**LifePilot AI**  
*An AI-powered coding mentor for beginners*  
Team/Builder: Khushi Dhull  
Repo: https://github.com/khushidhull17/LifePilot-AI-as-an-AI-powered-Coding-Mentor

## Slide 2 — Problem
- Beginner coders get lost in scattered tutorials and don’t know what to learn next.
- They struggle to debug code, stay consistent, and turn learning into real projects.
- Existing tools are fragmented: roadmap, mentor, practice, and feedback live in different places.

## Slide 3 — Solution
**LifePilot AI** is one platform that guides beginners from “what should I learn?” to “I built it.”
- Personalized AI learning roadmap
- AI mentor chat for beginner-friendly explanations
- Code debugger (explains bugs, does not execute code)
- Project recommendations + practice zone
- Progress tracking and admin-managed learning workspace

## Slide 4 — How It Works
- **Frontend:** React + Vite + Tailwind web app (dashboard, roadmap, mentor, debugger, practice, billing).
- **Backend:** Node.js/Express + MongoDB with JWT auth, Zod validation, role/permission controls.
- **AI:** Server-side AI gateway (TokenRouter/Gemini/Grok/LinkAI/DeepSeek) generates structured roadmaps and responses.
- **Billing:** Plans in MongoDB, server-side checkout (Razorpay/Stripe), signed/idempotent webhooks, per-action token charging with auto-refund on failed AI calls.

## Slide 5 — Key Features / Trust
- Secure by design: secrets server-only, server-side price validation, webhook signature verification.
- Learner-friendly: clear roadmap phases, topic progress, mentor help, and actionable debugging.
- Admin control: manage users/content/roadmaps (manual or AI-drafted), plans, tokens, subscriptions, and audit logs.

## Slide 6 — Demo & Impact
**Demo:** [Paste your demo video/link here]  
**Impact:** Helps beginners learn faster with a clear path, instant guidance, and safe practice.  
**Next steps:** richer analytics, more languages/tracks, team/classroom plans, and production payment rollout.
