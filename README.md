# JARVIS — Google AI Studio source project

Editable React + TypeScript + Vite source. The original archive includes an AI Studio app link; use AI Studio’s app import/open workflow if offered. If ZIP import is unavailable in your account, extract this archive and import the source from a GitHub repository.

## Run locally
1. Install Node.js 18 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` to a newly created Gemini API key.
4. Run `npm run dev`.

Commands: `npm run dev`, `npm run build`, `npm run preview`.

## Security
The uploaded archive contained a Gemini API credential in `.env`; that file was excluded. Revoke the exposed key and use a new one. Do not commit `.env.local`. This app currently embeds the Gemini key in client-side code; for public deployment, move Gemini calls behind a protected server endpoint.
