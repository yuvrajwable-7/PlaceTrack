# PlaceTrack

**Frigga Cloud Labs · Software Developer Intern assessment**

PlaceTrack is a MERN application that helps students manage job applications during placement season. Each student has a private dashboard for tracking roles, hiring stages and deadlines.

## Problem statement

When application links, assessment dates and interview notes are spread across emails and spreadsheets, it is easy to miss a deadline or lose track of a role. Students need a single place to answer two questions. Where does each application stand? Which deadlines are coming up?

## Project objectives

- Keep each student's application history private and easy to update.
- Make it easy to find a role by company, position or hiring stage.
- Show progress and upcoming deadlines at a glance.

## Implemented features

- **Accounts.** Register with a name, email and password. Log in to open the dashboard and log out to end the session. The server hashes passwords with bcrypt.
- **Application tracking.** Add, view, edit and delete applications. The same form handles creation and editing. Deletion requires confirmation.
- **Search and sorting.** Search company names and positions without matching case, combine search with a status filter and sort by newest entry or nearest upcoming deadline.
- **Dashboard.** View the total, counts for all five stages and the number of deadlines in the next seven days. The cards cover all of the signed-in user's applications, even when the list is filtered.
- **Responsive interface.** The list adapts to smaller screens and displays loading, success and error messages.

## Technology stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, JavaScript, plain CSS, Fetch API, Vite |
| Backend | Node.js, Express 5, dotenv |
| Data | MongoDB, Mongoose |
| Authentication | bcryptjs, JSON Web Tokens (JWT) via jsonwebtoken |
| Development and testing | nodemon, Node.js built-in test runner |

## System architecture

```text
Browser
  React UI served by Vite (default port 5173)
       |
       | Fetch requests to /api, forwarded by the Vite development proxy
       v
Express API (port 5000)
  Routes -> Authentication for protected routes -> Controllers
                                                       |
                                                       v
                                                Mongoose models
                                                       |
                                                       v
                                             MongoDB database
```

The browser sends a bearer token with protected requests. The server verifies it and loads the user. Application queries include that user's ID, so knowing another application's ID does not grant access to it.

## Project structure

```text
PlaceTrack/
├── client/
│   ├── src/
│   │   ├── main.jsx             Session and screen selection
│   │   ├── Auth.jsx             Registration and login
│   │   ├── Dashboard.jsx        Statistics, search and application list
│   │   ├── ApplicationForm.jsx  Shared add and edit form
│   │   ├── api.js               Fetch helper and status options
│   │   ├── Brand.jsx
│   │   ├── landscape.svg
│   │   └── styles.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/
│   ├── config/                  Database connection
│   ├── controllers/             Authentication, applications and health
│   ├── middleware/              JWT checks and error handling
│   ├── models/                  User and JobApplication
│   ├── routes/                  Express endpoints
│   ├── test/auth.test.js        HTTP integration tests
│   ├── .env.example             Blank configuration template
│   ├── app.js                   Express application
│   ├── index.js                 Server startup
│   ├── testConnection.js        Standalone database connection check
│   └── package.json
├── docs/
│   ├── screenshots/
│   └── codezero/
└── README.md
```

## Installation and local setup

Use Node.js with npm and a running MongoDB instance, either local or hosted. The reviewed setup used Node.js 24.13.0, npm 11.6.2 and MongoDB 8.2.3.

### 1. Install dependencies

Open a terminal in the project root. Each package has its own lockfile.

```sh
npm ci --prefix server
npm ci --prefix client
```

### 2. Configure the environment

For a fresh installation, copy [server/.env.example](server/.env.example) to `server/.env`. Keep an existing local configuration if you already have one.

**PowerShell**

```powershell
Copy-Item server/.env.example server/.env
```

**macOS or Linux**

```sh
cp server/.env.example server/.env
```

Fill in both values in the local copy.

| Setting | Value to supply |
| --- | --- |
| `MONGODB_URI` | A MongoDB connection string with a database name. For a local instance without authentication, use `mongodb://127.0.0.1:27017/placetrack`. |
| `JWT_SECRET` | A private, randomly generated signing key. Use at least 32 random bytes encoded as hex. |

Keep the real values in `server/.env` only. Leave the tracked template blank. The frontend needs no credentials or environment file.

### 3. Start both development servers

Run each command in a separate terminal from the project root.

**Terminal 1 — Express**

```sh
npm run dev --prefix server
```

Check [API health](http://localhost:5000/api/health). A connected database returns HTTP 200 with `{"status":"ok","database":"connected"}`.

**Terminal 2 — React**

```sh
npm run dev --prefix client
```

Open the address printed by Vite, usually [http://localhost:5173](http://localhost:5173). Choose **Create an account**, register, then log in and select **Add application**.

## API endpoints

The local API runs at `http://localhost:5000`. Send request bodies as JSON. Protected routes require an `Authorization` header using the Bearer scheme and the token returned by login.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Check database connectivity |
| POST | `/api/auth/register` | Public | Create an account with name, email and password |
| POST | `/api/auth/login` | Public | Exchange email and password for a user profile and token |
| GET | `/api/auth/profile` | Protected | Get the current user |
| POST | `/api/applications` | Protected | Create an application |
| GET | `/api/applications` | Protected | List the user's applications |
| GET | `/api/applications/stats` | Protected | Get totals, status counts and upcoming deadline count |
| GET | `/api/applications/:id` | Protected | Get one application |
| PUT | `/api/applications/:id` | Protected | Update supplied application fields |
| DELETE | `/api/applications/:id` | Protected | Remove one application |

### Application fields

Creation requires `company` and `position`. The default status is `Applied`. Other valid stages are `Assessment`, `Interview`, `Selected` and `Rejected`.

Optional fields include `appliedAt`, `deadline`, `assessmentDate`, `interviewDate`, `applicationLink` and `notes`. Use `YYYY-MM-DD` for calendar dates and HTTP or HTTPS for links. The server assigns ownership automatically.

### Search, filter and sort

```http
GET /api/applications?search=developer&status=Interview&sort=deadline
```

This returns interview-stage applications where the company or position contains “developer”. Upcoming deadlines appear first, followed by past or missing deadlines. Omit `sort` or use `sort=newest` to order by creation time.

Invalid input returns `400`. Missing or expired authentication returns `401`. A missing application or one owned by another user returns `404`.

## Testing and results

Run these checks from the project root. The backend tests require the local MongoDB server executable (`mongod`) on your PATH, even if the main app uses a hosted database. The suite starts a temporary database and removes it after testing. It does not use the application's database.

```sh
node --test server/test/auth.test.js
npm run build --prefix client
```

| Check | Recorded result |
| --- | --- |
| Backend integration suite | 18 passed, 0 failed, 0 skipped, 0 cancelled in 5.67 seconds |
| Frontend production build | Passed with Vite 8.3.3, 20 modules transformed in 221 ms |
| Chrome smoke check | Passed registration, login, statistics, add/edit/delete, search, combined filters, logout and invalid-session handling. The dashboard also fit a 375-pixel viewport. |

The Node.js total includes the parent test for search, sorting and statistics. The suite covers invalid inputs, password hashing, token expiry and access between two users. The browser check was a separate verification run.

## Application screenshots

### Registration

![Registration form with name, email and password fields](docs/screenshots/registration.png)

### Login

![PlaceTrack login form](docs/screenshots/login.png)

### Dashboard

![Dashboard with application counts, upcoming deadlines and the application list](docs/screenshots/dashboard.png)

### Add an application

![Form for entering a new job application](docs/screenshots/add-application.png)

### Edit an application

![Edit form with an existing application's details](docs/screenshots/edit-application.png)

### Filter applications

![Dashboard showing filtered job applications](docs/screenshots/filtering.png)

## Demo video

[Watch PlaceTrack Demo Video](https://drive.google.com/file/d/1-wsu3I5bMmS0gSoYTWv4y02axfHv81Wz/view?usp=drive_link)

For the walkthrough, register, log in, add an application, update its status, demonstrate search and sorting, check the statistics, delete the sample application and log out.

## Known limitations

- The browser keeps the JWT in memory. Refreshing the page ends the local session. Tokens expire after one hour.
- The dashboard loads all matching applications without pagination.
- The seven-day deadline count uses a rolling time window. Date-only entries represent midnight UTC, so a deadline can stop counting before the end of its calendar day.
- The Vite proxy is for development. A deployed frontend needs an equivalent route to the backend for `/api`.

## CodeZero AI assistance

CodeZero completed four activities covering project planning, database model review, CRUD security and React frontend review. A fifth activity, authentication API testing, was partially completed when the daily request limit interrupted the session. Codex subsequently verified all seven authentication test groups.

The [CodeZero activity record](docs/codezero/README.md) explains which suggestions we accepted or rejected and distinguishes CodeZero's assistance from Codex's implementation and verification.
