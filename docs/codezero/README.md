# CodeZero AI activity record

**Frigga Cloud Labs · Software Developer Intern assessment**

CodeZero completed four of the five activities below. Its authentication testing session ended early. Each entry separates CodeZero's work from the project decisions and follow-up checks.

## 1. Project planning and database design — Completed

**Task and assistance.** We asked CodeZero to help plan PlaceTrack and design its database. It proposed five collections.

**Decision.** We kept two collections, represented by the [User](../../server/models/User.js) and [JobApplication](../../server/models/JobApplication.js) models. Each application stores its owner's ID. We dropped the extra collections, admin functionality and migration work to keep the design simple.

**Verification and outcome.** The two-model design was implemented. A request to [`GET /api/health`](../../server/controllers/healthController.js) confirmed that the API was connected to MongoDB.

## 2. Database model review — Completed

**Task and assistance.** CodeZero reviewed both models and suggested stronger password hash validation, safer serialization, index improvements and additional validation checks.

**Decision.** We accepted bcrypt hash format validation and the [User model's serialization rules](../../server/models/User.js#L20-L33). We retained the [compound indexes](../../server/models/JobApplication.js#L39-L40) for each user's statuses and deadlines. We skipped automatic deletion of related records and additional collections.

**Verification and outcome.** Codex implemented the accepted changes. The [authentication integration tests](../../server/test/auth.test.js#L98-L110) verified that bcrypt could match the password to the stored hash and that responses, `toJSON()` and `toObject()` omitted the hash.

## 3. Authentication API testing — Partially completed

**Task and assistance.** CodeZero used temporary scripts to test the [authentication endpoints](../../server/routes/authRoutes.js). It found a problem in its initial check for password hash exposure and attempted to correct the check. OpenRouter's daily free request limit interrupted the session before CodeZero produced a final report.

**Decision.** We treated the interrupted check as inconclusive and used the existing integration suite for independent verification.

**Verification and outcome.** Codex ran the [authentication tests](../../server/test/auth.test.js#L72-L133) against an isolated database. **All seven authentication test groups passed.** Codex confirmed that the temporary scripts were absent. Four suspected test accounts were left untouched because their origin could not be independently confirmed.

## 4. CRUD security and validation review — Completed

**Task and assistance.** CodeZero performed a read-only review of [jobApplicationController.js](../../server/controllers/jobApplicationController.js), [jobApplicationRoutes.js](../../server/routes/jobApplicationRoutes.js) and [auth.js](../../server/middleware/auth.js). It suggested changing the response for missing JWT configuration, hashing the signing secret, adding ownership checks and deletion validators, and tightening status and date validation.

**Follow-up verification.** Codex inspected the source and [existing integration tests](../../server/test/auth.test.js#L138-L213) without rerunning them. The previously recorded full suite result was **18 passed, 0 failed**.

- HTTP 503 indicates that authentication is unavailable when the signing secret is missing or too short. The middleware requires at least 32 bytes and verifies HS256 signatures using the configured secret.
- [Login](../../server/controllers/authController.js#L46-L51) puts the user's ID in the JWT subject. The middleware loads that same user, and application queries use the authenticated ID to prevent unauthorized reads, updates and deletions.
- The schema validates status on creation. Updates enable `runValidators`, filters use the same allowed statuses, and the controller checks calendar dates. Deletion has no new field values to validate.

**Decision and outcome.** We retained the existing implementation. The review found no need to change the response, hash the signing secret, duplicate ownership and input checks or add `runValidators` to deletion.

## 5. React frontend review — Completed

**Task and assistance.** CodeZero reviewed [Auth.jsx](../../client/src/Auth.jsx), [Dashboard.jsx](../../client/src/Dashboard.jsx), [ApplicationForm.jsx](../../client/src/ApplicationForm.jsx) and [api.js](../../client/src/api.js). It raised questions about session expiry, HTTP 401 handling, error messages, overlapping searches, native dialogs, password limits and token refresh.

**Follow-up verification.** Codex reviewed the frontend and relevant backend source.

- The expiry timer returns users to login. The [dashboard request helper](../../client/src/Dashboard.jsx#L44-L51) handles HTTP 401 responses for all current protected requests. The [backend error handler](../../server/middleware/errorHandler.js) returns a generic message for unexpected failures. The review found no exposed internal error details.
- [Search cleanup](../../client/src/Dashboard.jsx#L53-L79) clears pending timers and prevents older responses from replacing current results.
- The native dialog needs `showModal()` to open as a modal. The frontend and [backend](../../server/controllers/authController.js#L9-L15) enforce bcrypt's 72-byte password limit.

**Decision and outcome.** No critical issues were identified in the reviewed areas. We kept the existing implementation and deliberately left out refresh tokens to keep sessions simple. Codex noted that a malformed JWT could cause [decoding in main.jsx](../../client/src/main.jsx#L17-L24) to fail. Handling that case is a minor improvement for later. Cancelling in-flight requests and adding refresh tokens remain optional.

Return to the [project README](../../README.md).
