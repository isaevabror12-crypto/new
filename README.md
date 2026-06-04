# Korzinka Business

NestJS backend foundation for inventory and shop distribution flows.

## Environment

Copy `.env.example` into `.env` and set:

- `PORT`
- `AUTH_JWT_SECRET`
- `AUTH_JWT_EXPIRES_IN`
- `DB_HOST`
- `DB_PORT`
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_NAME`
- `REDIS_HOST`
- `REDIS_PORT`
- `INITIAL_ADMIN_NAME`
- `INITIAL_ADMIN_EMAIL`
- `INITIAL_ADMIN_PASSWORD`

## Scripts

- `npm run start:dev`
- `npm run build`
- `npm run test`
- `npm run test:e2e`
- `npm run migration:generate`
- `npm run migration:run`
- `npm run migration:revert`

## Swagger

Start the app and open `http://localhost:3000/docs` for the Swagger UI.

## Auth

- `POST /auth/login` returns a bearer token
- `GET` endpoints require any authenticated user
- `POST`, `PATCH`, `DELETE`, shipment send, shipment receive, and `/users` require an admin
- if the database has no users, the app creates the initial admin from the `INITIAL_ADMIN_*` env values
