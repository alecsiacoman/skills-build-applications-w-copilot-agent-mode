# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep one React route and component per capability in `octofit-tracker/frontend/src/components`, use React Router paths from `App.tsx`, and use the shared `api/client.ts` `getJson` helper for relative `/api` requests. Each view will expose a loading status, an empty state, fetched data, and an accessible API-error alert.
- Logic tier decision: Keep Express route handlers thin in `src/routes/api.ts` and put validation, database operations, calculations, and response assembly in `src/services/octofitService.ts`. Convert expected client and data errors into deliberate 4xx responses and reserve the existing error middleware for unexpected server failures.
- Data tier decision: Define required Mongoose schemas for users, teams, activities, and workouts, with ObjectId references for ownership and membership. Preserve unrelated existing records during seeding and make seeded records stable and idempotent by updating only the known fixtures and their relationships.
- Activity tracking approach: Validate `POST /api/activities` input as an object with a valid ObjectId `userId` and `teamId`, reject malformed or missing references before Mongoose operations, and verify that both referenced records exist. Create the activity with `minutes`, a computed positive `points` value, and `occurredAt`; return 201 with the created record. Implement `GET /api/activities` as a lean, ordered record listing.
- Team management approach: Reject team creation without a non-empty `name` with 400. Persist submitted `name`, `mascot`, and member ObjectIds, defaulting `members` to an empty array. The list endpoint will return teams in stored Mongoose shape.
- Leaderboard approach: Aggregate activities by team and sum `points`, look up team names, sort descending by total points, and assign a 1-based rank in sorted order. For equal totals, use a stable team-name tie-breaker to keep output deterministic.
- Workout suggestions approach: Find the user by case-normalized email and return 404 when no user exists. Select workouts whose focus matches the user's fitness goal or most recent activity type, fall back to a relevant fitness goal match, and sort first suggestions ahead of less-specific matches. Include a concise reason referencing the goal or activity.

## Test plan

1. Install dependencies before the first test run:
   - `npm install --prefix octofit-tracker/backend`
   - `npm install --prefix octofit-tracker/frontend`
   - A missing Vitest executable means dependencies have not been installed; dependency or lockfile errors mean the package setup is incomplete.
2. Run the data-tier contract:
   - Command: `npm run test:data --prefix octofit-tracker/backend`
   - Passes when Mongoose validation, seed counts and fixtures, relationship updates, and idempotent reseeding satisfy the data contract.
   - A model assertion failure indicates incomplete schema requirements or field definitions; a seed failure indicates missing or non-idempotent fixture logic.
3. Run the API contract:
   - Command: `npm run test:api --prefix octofit-tracker/backend`
   - Passes when activity and team creation/listing, invalid-ID handling, leaderboard totals/ranks, and workout suggestions satisfy the API contract.
   - A 500 for malformed IDs indicates cast-error handling is missing; unexpected status or payload shape failures indicate route/service validation or response assembly work remains.
4. Run the frontend contract:
   - Command: `npm test --prefix octofit-tracker/frontend`
   - Passes when all routes render fetched data and provide loading, empty, and accessible error states.
   - Failures locating text or roles indicate missing UI behavior; a failed fetch expectation indicates incorrect API-path construction or environment base URL handling.
5. Run backend type/build validation:
   - Command: `npm run build --prefix octofit-tracker/backend`
   - Passes with no TypeScript errors. Route, service, model, or seed implementation should compile against the Express and Mongoose types.
6. Run frontend type/build validation:
   - Command: `npm run build --prefix octofit-tracker/frontend`
   - Passes with no TypeScript errors and a successful Vite bundle.
   - Component, React Router, fetch, or environment-typing errors indicate presentation-layer integration work remains.
