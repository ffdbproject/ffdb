<div align="center">

# Flora and Fauna Database of Bangladesh (FFDB)

**An open-source biodiversity database and REST API for Bangladesh.**

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

[Live Site](https://ffdb.bd) · [API Docs](https://ffdb.bd/api-docs) · [Public Data Dump](https://ffdb.bd/api/public/data-dump?format=json) · [Contribute Data](https://ffdb.bd/contribute) · [Report Issue](https://github.com/ffdbproject/ffdb/issues)

</div>

---

## Overview

The **Flora and Fauna Database of Bangladesh (FFDB)** is an open-source biodiversity catalog documenting the plants, animals, and fungi of Bangladesh. Built for researchers, educators, students, and conservationists, it combines a fast public catalog, taxonomic hierarchy, geospatial occurrence maps, rich media, automated data enrichment, and a public REST API with Darwin Core Archive exports.

---

## Key Features

- **Species Catalog & Search** — Browse and filter species with AND-combined filters (`category`, `group`, global & Bangladesh IUCN status, `origin`, `residency_status`, taxonomy) alongside omni-search across scientific, English, Bangla (বাংলা), and comma-separated **Other Names** (`other_names`).
- **IUCN Conservation Assessments** — Global and Bangladesh national IUCN Red List categories (`EX`, `EW`, `RE`, `CR`, `EN`, `VU`, `NT`, `LC`, `DD`, `NE`) with assessment years and color-coded badges.
- **Taxonomy & Authority** — Full taxonomic hierarchy (Kingdom → Phylum → Class → Order → Family → Genus) with taxonomic authority and year.
- **Automated Taxonomy Audit & Alerts** — Throttled nightly checks against the GBIF Backbone cross-checked with Wikipedia/Wikidata (`P225`) detect accepted scientific name revisions and queue them in an Admin **Taxonomy** review tab for one-click approval or dismissal.
- **Geospatial Distribution Maps** — Interactive Leaflet maps displaying recorded Bangladesh coordinates per species.
- **Rich Media & Galleries** — Multi-image galleries with attribution credits, optional specimen sex tags (`male`, `female`, `both`), progressive low-res → 960px loading via same-origin `/api/image-proxy`, branded SVG loading/fallback placeholders, zoomable lightbox, and specimen audio/video playback.
- **Automated Data Enrichment** — One-click enrichment fetching descriptions, taxonomy & authority/year (Wikipedia taxobox + GBIF Backbone `/match` fallback), English/Bangla names & global IUCN status/year (Wikidata/Wikipedia), species-matched additional images (`ImageDescription` scanning, auto-detected sex, Commons credits, iNaturalist fallback), references, audio/video, and Bangladesh coordinates (GBIF + iNaturalist).
- **Visual & HTML References Editor** — Classic-style editor with **Visual / HTML** toggle, lists, formatting, and link controls across Add, Edit, and inline Species Detail modals.
- **Public REST API & Open Data Dumps** — JSON endpoints with interactive docs (`/api-docs`), OpenAPI spec (`/api/openapi.json`), and cached bulk exports (`/api/public/data-dump?format=json|csv|dwca`) including GBIF-compatible **Darwin Core Archive (DwC-A)** ZIP packages.
- **Community Contributions & RBAC Portal** — Public submission form (`/contribute`) queued as drafts for review, plus role-based Admin and Contributor portals with JWT cookie authentication, quick editing, draft previews (`/species/preview/:id`), and bulk JSON/CSV/XLSX import & export.
- **SEO & Bot Prerendering** — Full-page HTML prerendering for search engines, social previews, `Google-InspectionTool`, and AI search crawlers, complete with `window.__FFDB_PRERENDER__` hydration fallback, Schema.org JSON-LD (`Taxon`, `Article`, `BreadcrumbList`), dynamic `/sitemap.xml`, and `/robots.txt`.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, React Router 7, Vite 5 |
| **Mapping** | Leaflet, React-Leaflet |
| **Backend** | Node.js 20+, Express 5 |
| **Database** | PostgreSQL 15+ (`pg`) |
| **Caching (Optional)** | Redis |
| **Image Processing** | Sharp |
| **Security & SEO** | Helmet, HPP, CORS, `express-rate-limit`, `sanitize-html`, `react-helmet-async` |

---

## Project Structure

```
ffdb/
├── backend/
│   ├── scripts/             # Maintenance scripts
│   ├── src/
│   │   ├── config/          # PostgreSQL connection pool
│   │   ├── controllers/     # Route handlers (species, search, admin, taxonomyAudit, publicData, database, team, reports, notice)
│   │   ├── db/              # Base schema (schema.sql) and SQL migrations
│   │   ├── middleware/      # Auth (RBAC), rate limiters, sanitizers, error handler, bot prerendering
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Email (SMTP), enrichment (Wikipedia/Wikidata/GBIF/iNaturalist), taxonomy audit scheduler
│   │   ├── utils/           # Auth helpers, DwC-A & ZIP builders, string normalization, Redis client
│   │   └── server.js        # Express entry point
│   ├── uploads/             # Uploaded species images (gitignored)
│   ├── .env.example
│   ├── .env.production.example
│   └── package.json
├── frontend/
│   ├── public/              # Static icons, manifests, and fallback assets
│   ├── src/
│   │   ├── components/      # Reusable UI (Navbar, Footer, SpeciesCard, SafeImage, RichTextEditor, etc.)
│   │   ├── pages/           # Route views (Home, Browse, Detail, Contribute, Admin, ApiDocs, etc.)
│   │   ├── services/        # API client & asset URL resolution
│   │   ├── styles/          # Design tokens and stylesheets (light/dark mode)
│   │   ├── utils/           # Route preloading, media URLs, image sex helpers
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
├── CONTRIBUTING.md
├── DEPLOYMENT.md
├── LICENSE
└── README.md
```

---

## Getting Started

### Prerequisites

- **Node.js** 20+
- **PostgreSQL** 15+
- **npm** 9+

### 1. Clone & Install

```bash
git clone https://github.com/ffdbproject/ffdb.git
cd ffdb

cd backend && npm install
cd ../frontend && npm install
```

### 2. Set Up PostgreSQL

Create a database and apply the base schema:

```bash
createdb ffdb
psql -d ffdb -f backend/src/db/schema.sql
```

> Incremental SQL migrations for existing databases are in `backend/src/db/`.

### 3. Configure Environment

```bash
cp backend/.env.example backend/.env
```

Key variables in `backend/.env`:

```env
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=ffdb

CORS_ORIGIN=http://localhost:5173
PUBLIC_SITE_URL=http://localhost:5173

JWT_SECRET=your_jwt_secret_min_32_characters_here
ADMIN_API_KEY=your_secret_admin_api_key_here
CONTRIBUTOR_API_KEYS=contributor1:secretkey123
```

### 4. Run Locally

```bash
# Terminal 1 — Backend
cd backend && npm run dev

# Terminal 2 — Frontend
cd frontend && npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

---

## Authentication & Roles

- **Admin (`ADMIN_API_KEY`):** Full species management (create, publish, edit, delete), Taxonomy Audit & Alerts review, database import/export, team management, problem reports, site notices, and draft previews.
- **Contributor (`CONTRIBUTOR_API_KEYS`):** Configured as `label:key,label2:key2`. Can submit drafts or pending-review entries, edit their own submissions, and view private previews (`/species/preview/:id`), without direct publish or system settings access.

---

## REST API Overview

Full interactive documentation is available at `/api-docs` and `/api/openapi.json`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/species` | Public | List published species (`category`, `group`, `conservation_status`, `bd_conservation_status`, `origin`, `residency_status`, pagination) |
| `GET` | `/api/species/:id` | Public | Get species details, taxonomy, coordinates, media, and credits |
| `POST` | `/api/species/contribute` | Public | Submit a community species draft (rate limited) |
| `GET` | `/api/search?q=tiger` | Public | Search across scientific, English, Bangla, and other names |
| `GET` | `/api/public/data-dump` | Public | Bulk export (`format=json\|csv\|dwca`) |
| `GET` | `/api/image-proxy` | Public | Same-origin proxy for allowlisted external species images |
| `POST` | `/api/admin/login` | Public | Authenticate admin or contributor session (HttpOnly cookie) |
| `POST` | `/api/admin/enrich/:id` | Protected | Auto-enrich species from Wikipedia, Wikidata, GBIF, and iNaturalist |
| `GET` | `/api/admin/taxonomy-alerts` | Admin | List pending or reviewed taxonomic name-change alerts |
| `POST` | `/api/admin/taxonomy-audit/run` | Admin | Run a throttled GBIF + Wikipedia/Wikidata taxonomy audit batch |
| `POST` | `/api/admin/taxonomy-alerts/:id/approve` | Admin | Apply suggested scientific name and update taxonomy |
| `POST` | `/api/admin/taxonomy-alerts/:id/dismiss` | Admin | Dismiss a taxonomy alert |
| `GET` | `/api/admin/database/export` | Admin | Export database (`format=json\|csv\|xlsx`) |
| `POST` | `/api/admin/database/import` | Admin | Import records from JSON, CSV, or XLSX |

### Official Packages & Browser Extension

- **Python (`pyffdb`):** [github.com/ffdbproject/pyffdb](https://github.com/ffdbproject/pyffdb) — cached offline dataset loader, polite rate limiting, optional `pandas` DataFrames, and Jupyter notebooks.
- **R (`rffdb`):** [github.com/ffdbproject/rffdb](https://github.com/ffdbproject/rffdb) — cached `data.frame` API client with `httr2` retry/backoff and R Markdown examples.
- **Browser Extension (`FFDB Companion`):** [https://github.com/ffdbproject/ffdb-companion](https://github.com/ffdbproject/ffdb-companion) — Manifest V3 extension for Chrome, Edge, Brave, and Firefox with right-click species lookup and live **In FFDB / Contribute +** badges on Wikipedia, GBIF, and iNaturalist.

---

## Deployment & Contributing

- **Deployment:** See [DEPLOYMENT.md](DEPLOYMENT.md) for VPS, Docker, and cPanel/Passenger instructions (`cd frontend && npm run build`).
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on bug reports, species data, and pull requests.

---

## License

Licensed under the **GNU Affero General Public License v3.0** — see [LICENSE](LICENSE).

## Acknowledgments

- Species data and media sourced from [Wikipedia](https://www.wikipedia.org/), [Wikidata](https://www.wikidata.org/), [GBIF](https://www.gbif.org/), [IUCN Red List](https://www.iucnredlist.org/), [POWO](https://powo.science.kew.org/), and [iNaturalist](https://www.inaturalist.org/).
- Conservation badges follow the [IUCN Red List](https://www.iucnredlist.org/) category framework; maps are powered by [OpenStreetMap](https://www.openstreetmap.org/).
