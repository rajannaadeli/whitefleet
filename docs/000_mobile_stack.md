# ADR 0001 — Mobile stack: Expo + React Native (replacing the Capacitor web-wrapper)

**Status:** Accepted
**Date:** 2026
**Surface:** WhiteFleet Mobile (the worker companion app)

---

## Context

WhiteFleet Mobile is half of the business model: the company web app invites and oversees workers, but **the worker lives in the mobile app**. Its core actions are inherently native — GPS-verified clock-in/out, a document wallet, push notifications, offline-tolerant daily use on a job site.

The original mobile attempt built the UI as a web app and wrapped it with Capacitor. In practice this produced an experience that was *not good enough* to feel like a professional, world-class mobile product, and the native capabilities the app depends on (location, secure storage) were awkward to reach cleanly through the wrapper.

We are a strong web/React team that leans heavily on AI coding tools. The decision had to optimise for: genuine native feel, clean access to native APIs, maximum reuse of existing React/Tailwind skill, and high AI-assisted productivity.

## Decision

Build WhiteFleet Mobile as a **native app using Expo + React Native**, with:

- **Expo (SDK 54, New Architecture)** as the framework and build pipeline.
- **NativeWind** for styling (Tailwind syntax we already know).
- **React Native Reusables** (shadcn-for-RN) for components.
- A **standalone repository**, separate from the existing `client/` / `platform/` / `server/` codebase.

## Rationale

- **Native feel and APIs.** React Native renders real native views (a real `UIView` / `ViewGroup`), not a web page in a shell. Scroll physics, gestures, transitions, safe areas, GPS, and secure storage are first-class — directly fixing the two things Capacitor couldn't deliver: feel and native capability.
- **Skill reuse.** React knowledge transfers directly; NativeWind reuses Tailwind muscle memory; we can port the web app's design tokens so mobile looks like the same product.
- **AI leverage.** Tailwind + shadcn patterns are exactly what AI coding agents handle best. NativeWind + RN Reusables brings that same high-productivity, AI-friendly pattern set into native — which is where our previous mobile productivity was weakest.
- **Server already done.** The API is fixed and live, so this is a client build against a known contract — lower risk, faster.

## Alternatives considered

- **Keep Capacitor (web wrapper).** Rejected. It has a quality ceiling for feel and an awkwardness ceiling for native APIs; it is effectively avoiding mobile development rather than doing it. The app's core action (GPS clock-in) deserves native.
- **Flutter.** Rejected for now. Excellent quality, but a new language (Dart) discards our React/Tailwind/web-design-token reuse and our AI workflow advantage.
- **Tamagui / Gluestack over NativeWind + RN Reusables.** Rejected for this app. Their headline strength is *universal* (web + native from one codebase). This app is **mobile-only**, so that advantage doesn't apply, and NativeWind + RN Reusables is the lighter, more familiar, more AI-friendly fit. (All three sit on similar foundations; this is a fit-to-context choice, not a quality judgement.)
- **Monorepo with the existing web/server code.** Deferred. No types are shared yet, and Expo + Metro in a monorepo adds real config friction. Standalone now; revisit if/when type-sharing with the server becomes valuable.

## Consequences

- We maintain a separate repo and a native build/release pipeline (EAS Build, app store submission).
- We must keep NativeWind / Expo / Reanimated versions aligned (the stable lane: Expo SDK 54 + NativeWind v4.1) to avoid New-Architecture build issues.
- The old Vite/Capacitor mobile code is **not** reused; only its spec (screen list, endpoint mapping, types) carries forward.
- If type-sharing or a shared design-system package later becomes worthwhile, migrating this standalone repo into a monorepo is the known follow-up cost.