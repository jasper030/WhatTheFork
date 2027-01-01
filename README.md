# WhatTheFork

A minimalist restaurant picker web app for when you can't decide what to eat. It uses your current location, lets you pick a food mood (or leave it to chance), and recommends a nearby restaurant on Google Maps with weighted scoring.

## Features

- **Weighted restaurant recommendations** — Uses Bayesian-adjusted ratings (so low-review spots don't dominate well-reviewed ones), distance weighting, and opening status instead of pure random picks.
- **No immediate repeats** — Remembers your last 8 recommended places in `localStorage` and excludes them on subsequent picks.
- **Food type & keyword filters** — Choose from preset cuisine chips (Taiwanese, Japanese, Ramen, Sushi, Korean, Thai, Italian, Burgers, Café, Vegetarian), type a custom craving, or toggle **Open now**.
- **Rich map popup & Google Maps deep link** — Displays rating, review count, price level, open/closed status, category tags, address, distance from you, and an **Open in Google Maps** button that launches the Google Maps app on mobile.
- **Japanese minimalist UI** — Strict 3-color palette (`#f7f5f0` washi white, `#232320` sumi ink, `#b84a39` muted vermilion) with responsive layout and generous whitespace.

## Tech Stack

- **Frontend**: Vanilla JS, HTML, CSS, bundled with [Vite](https://vite.dev/)
- **Maps**: Google Maps JavaScript API (`@googlemaps/js-api-loader`)
- **Backend**: [Netlify Functions](https://docs.netlify.com/functions/overview/) calling the Google Places Nearby Search API
- **Code Style**: ESLint + Prettier + EditorConfig

## Project Structure

```text
WhatTheFork/
├── frontend/
│   ├── index.html          # Main page & cuisine filter controls
│   ├── style.css           # Minimalist 3-color styles & responsive layout
│   ├── app.js              # Map init, geolocation, filtering, InfoWindow
│   └── vite.config.js      # Vite & Netlify plugin configuration
├── netlify/
│   └── functions/
│       └── get_food.js     # Serverless endpoint for nearby recommendations
├── backend/
│   └── server.js           # Legacy Express server (not kept in sync)
├── netlify.toml            # Netlify build, functions, and dev config
├── eslint.config.js        # ESLint flat config
└── .prettierrc.json        # Prettier formatting rules
```

## Getting Started

### Prerequisites

- Node.js 18+
- A Google Maps JavaScript API key (for the frontend)
- A Google Places API key (for the serverless function)

### Environment Variables

Create a `.env` file in the project root (never commit real keys):

```env
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_js_api_key
GOOGLE_PLACE_API_KEY=your_google_places_api_key
```

Optionally, set `VITE_API_URL` if your API endpoint differs from the default `/.netlify/functions/`.

### Install & Run Locally

```bash
npm install
npx netlify dev
```

Or run only the Vite dev server (configured on port `5500`):

```bash
npm run dev
```

### Scripts

| Command                | Description                              |
| ---------------------- | ---------------------------------------- |
| `npm run dev`          | Start Vite development server            |
| `npm run build`        | Build production bundle into `dist/`     |
| `npm run preview`      | Preview the production build locally     |
| `npm run lint`         | Run ESLint across the repository         |
| `npm run lint:fix`     | Auto-fix ESLint issues where possible    |
| `npm run format`       | Format files with Prettier               |
| `npm run format:check` | Check formatting without modifying files |
| `npm run check`        | Run both ESLint and Prettier checks      |

## Deployment

Deployed on Netlify via [netlify.toml](netlify.toml):

- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **Functions directory**: `netlify/functions`

Configure `VITE_GOOGLE_MAPS_API_KEY` and `GOOGLE_PLACE_API_KEY` in the Netlify site environment variables.
