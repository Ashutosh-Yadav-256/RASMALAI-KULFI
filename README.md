# Rasmalai (RASMALAI-KULFI)

Rasmalai is a real-time, two-player web application for couples featuring 25 interactive games, persistent couple chat with voice notes, peer-to-peer WebRTC voice and video calling, a shared Moments journal, and full JSON room data export.

The codebase uses a zero-build architecture: the frontend runs directly on native browser ES Modules without a bundler, while the backend runs on Node.js (`>=22.5.0`) using built-in `node:sqlite`, `node:http`, `node:crypto`, and `ws`. Game rules are implemented as isomorphic ES modules shared between the Node.js server and browser clients so the server remains authoritative while the UI stays responsive.

---

## Table of Contents

1. [How to Run Locally](#how-to-run-locally)
2. [Environment Variables](#environment-variables)
3. [High-Level Design (HLD)](#high-level-design-hld)
4. [System Design and Key Flows](#system-design-and-key-flows)
5. [Low-Level Design (LLD)](#low-level-design-lld)
6. [Game Subsystems Matrix](#game-subsystems-matrix)
7. [HTTP REST API Reference](#http-rest-api-reference)
8. [WebSocket Protocol Reference](#websocket-protocol-reference)
9. [Security, Rate Limiting, and Privacy](#security-rate-limiting-and-privacy)
10. [Repository Structure](#repository-structure)

---

## How to Run Locally

### Prerequisites

- **Git**
- **Node.js `>= 22.5.0`** (required for the built-in `node:sqlite` `DatabaseSync` module)
- **npm** (bundled with Node.js)

Verify your Node.js version before starting:

```bash
node -v
```

### Clone and Start

```bash
# 1. Clone the repository
git clone https://github.com/Ashutosh-Yadav-256/RASMALAI-KULFI.git
cd RASMALAI-KULFI

# 2. Install runtime dependencies (ws, chess.js)
npm install

# 3. Start the HTTP + WebSocket server
npm start
```

You can also start the server directly from the root wrapper:

```bash
node server.js
```

Once started, the console logs:

```text
Rasmalai Web App running at http://localhost:3000/
```

Open `http://localhost:3000/` in your browser.

### Testing Two-Player Mode Locally

Because client session credentials are stored in `localStorage` (`rasmalai_app_state` / `kulfi_app_state`), test two players on the same machine using two separate browser profiles or an incognito window:

1. **Browser Window A (Host):** Open `http://localhost:3000/`, choose an avatar and display name, and click **Create space**. Copy the generated invite URL (`http://localhost:3000/?invite=<token>`).
2. **Browser Window B (Guest / Incognito):** Open the invite URL, preview the room invitation, choose an avatar and display name, and claim the invite.
3. Both windows automatically connect over WebSocket, transition the room from `waiting` to `active`, and unlock all 25 games, chat, moments, and WebRTC calls.

### Health Checks and Local Database

- **Liveness probe:** `GET http://localhost:3000/health/live`
- **Readiness probe (verifies SQLite `SELECT 1`):** `GET http://localhost:3000/health/ready`
- **Database file:** Automatically initialized on first boot at `backend/data/rasmalai.db` (ignored by Git via `.gitignore`).

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | TCP port for the single-origin HTTP, static asset, and WebSocket server. |
| `NODE_ENV` | unset | When set to `production` and `x-forwarded-proto` is `http`, redirects requests to HTTPS with HSTS. |
| `METERED_API_KEY` | unset | Optional Metered TURN API key (`rasmalai.metered.live`) for dynamic ICE/TURN relay credentials. |
| `STATIC_TURN_USERNAME` | unset | Optional static Metered TURN username (`global.relay.metered.ca:80` and `443?transport=tcp`). |
| `STATIC_TURN_CREDENTIAL` | unset | Optional static Metered TURN credential paired with `STATIC_TURN_USERNAME`. |

If neither Metered API key nor static TURN credentials are set, `/api/turn-credentials` returns public STUN servers (`stun:stun.relay.metered.ca:80`, `stun:stun.l.google.com:19302`, `stun:stun1.l.google.com:19302`).

---

## High-Level Design (HLD)

Rasmalai is structured as a single-origin monolith serving both static ES modules and stateful REST + WebSocket APIs from the same Node.js process, backed by an embedded SQLite database (`node:sqlite`) and optional external STUN/TURN infrastructure for WebRTC media traversal.

### System Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientA["Host Browser (Client A)"]
        A_UI["SPA Shell (index.html + app.js)"]
        A_GM["GameManager + 10 Dedicated UIs + LiveGame"]
        A_RTC["CallManager (RTCPeerConnection)"]
        A_LS["localStorage (rasmalai_app_state)"]
    end

    subgraph ClientB["Guest Browser (Client B)"]
        B_UI["SPA Shell (index.html + app.js)"]
        B_GM["GameManager + 10 Dedicated UIs + LiveGame"]
        B_RTC["CallManager (RTCPeerConnection)"]
        B_LS["localStorage (rasmalai_app_state)"]
    end

    subgraph Server["Node.js Server Process (backend/server.js)"]
        HTTP["HTTP Router + Static File Server"]
        SEC["Auth, CORS, CSP, Path Guard, Rate Limiter"]
        WSS["WebSocket Gateway (ws, 30s Heartbeat)"]
        RT["RealtimeGames Reducer (14 LIVE_GAMES)"]
        SIG["In-Memory Call + Game Invite Coordinators"]
        DBLayer["RasmalaiDatabase (backend/db.js)"]
        ISO["Isomorphic Engines (frontend/*Engine.js)"]
    end

    subgraph Storage["Embedded Persistence"]
        SQLITE[("SQLite: backend/data/rasmalai.db (50 Tables)")]
    end

    subgraph External["NAT Traversal (Optional)"]
        STUN["Public STUN / Metered TURN API"]
    end

    A_UI -- "HTTP REST + Static ESM" --> HTTP
    B_UI -- "HTTP REST + Static ESM" --> HTTP
    A_UI -- "WS (Auth, Chat, Presence, Signaling)" --> WSS
    B_UI -- "WS (Auth, Chat, Presence, Signaling)" --> WSS

    HTTP --> SEC
    WSS --> SEC
    SEC --> RT
    SEC --> SIG
    SEC --> DBLayer
    RT --> DBLayer
    DBLayer --> ISO
    DBLayer --> SQLITE

    A_RTC <-- "Direct P2P Media (DTLS-SRTP)" --> B_RTC
    A_RTC -. "GET /api/turn-credentials" .-> HTTP
    HTTP -. "Cached 10 min" .-> STUN
```

### Architectural Layers

1. **Presentation and Client State Layer (`frontend/`)**
   - `app.js` (`KulfiApp`): Manages onboarding, room state persistence in `localStorage`, tab routing (`view-hero`, `view-home`, `view-chat`, `view-moments`, `view-profile`, `view-notifications`), optimistic chat queue, WebSocket reconnection with exponential backoff + jitter, and active game recovery (`GET /api/games/current`).
   - `games.js` (`GameManager`): Orchestrates solo practice, local/pass-the-phone play, and synchronized 2-player sessions across `LiveGame` (`liveGame.js`) and 10 specialized game controllers.
   - `callManager.js` (`CallManager`): Manages WebRTC `RTCPeerConnection`, audio/video device acquisition, Picture-in-Picture floating controls, gaming squad HUD, and in-game whisper drawer.
2. **Transport and Security Boundary (`backend/server.js`)**
   - Single HTTP server handles `/health/*`, `/api/*`, static files under `frontend/`, and upgrades WebSocket connections via `WebSocketServer`.
   - Enforces path traversal protection, forbidden directory/extension blocking, CSP headers, sliding-window per-IP and per-participant rate limits, and Bearer / query-token authentication.
3. **Domain and Authoritative State Layer (`backend/realtimeGames.js`, `backend/db.js`, `frontend/*Engine.js`)**
   - Splits games into two server-authoritative patterns: a generic command-sourced reducer (`RealtimeGames`) for 14 lightweight/conversational/turn games, and dedicated normalized SQLite schemas + methods in `RasmalaiDatabase` for 10 deeper multiplayer games.
4. **Persistence Layer (`backend/data/rasmalai.db`)**
   - Uses Node.js `DatabaseSync` with `PRAGMA foreign_keys = ON`, `BEGIN IMMEDIATE` write transactions for concurrency safety, unique constraints for idempotency, and SQLite triggers for automatic revision bumping on selected room tables.

### Request and Security Boundary Flow

```mermaid
flowchart LR
    REQ["Incoming HTTP / WS Request"] --> PROTO{"NODE_ENV=production and HTTP?"}
    PROTO -- "Yes" --> REDIR["301 Redirect to HTTPS + HSTS"]
    PROTO -- "No" --> ROUTE{"Path Type"}

    ROUTE -- "/health/*" --> HEALTH["Liveness / SQLite Readiness"]
    ROUTE -- "Static Path" --> GUARD["Path Normalization + Blocklist Check"]
    GUARD -- "Blocked (.db, .env, /backend, /data, /node_modules)" --> F403["403 Forbidden"]
    GUARD -- "Allowed under frontend/" --> STATIC["Stream File with CSP + no-cache"]

    ROUTE -- "/api/*" --> PUBLIC{"Public Endpoint?"}
    PUBLIC -- "POST /api/rooms, /api/invites/*, /api/turn-credentials, /api/games/jigsaw/puzzles*" --> RL_IP["IP Rate Limiter"]
    PUBLIC -- "Protected /api/*" --> BEARER["Extract Bearer / x-session-token"]
    BEARER --> HASH["SHA-256 Hash Lookup in participants + rooms"]
    HASH -- "Missing / Revoked / Closed / Expired" --> E401["401 or 403 or 410"]
    HASH -- "Valid Session" --> RL_USER["Participant Rate Limiter"]
    RL_USER --> TX["BEGIN IMMEDIATE Transaction + Membership Check"]
```

---

## System Design and Key Flows

### 1. Room Pairing and WebSocket Authentication Lifecycle

A couple space is strictly scoped to 2 participants (`host` and `guest`, enforced by `CONSTRAINT unique_room_role UNIQUE(room_id, role)`). Rooms default to a 7-day TTL (`roomTtlMs = 7 days`) and invites default to a 48-hour TTL (`inviteTtlMs = 48 hours`).

```mermaid
sequenceDiagram
    actor Host
    participant API as HTTP API (server.js)
    participant DB as SQLite (db.js)
    participant WS as WebSocket Hub
    actor Guest

    Host->>API: POST /api/rooms {displayName, avatar, relationshipStage}
    API->>DB: createRoom() in BEGIN IMMEDIATE tx
    Note over DB: Generates roomId, hostToken (32B random), and inviteToken (32B random); stores SHA-256 hashes only.
    DB-->>API: {roomId, hostSessionToken, inviteToken}
    API-->>Host: 201 Created {hostToken, inviteLink}

    Host->>WS: Connect and send AUTH {token: hostToken}
    WS->>DB: authenticateSession(hostToken)
    WS-->>Host: READY {participantId, roomId, role: "host", onlineParticipantIds}

    Host-->>Guest: Shares /?invite=<inviteToken>
    Guest->>API: GET /api/invites/preview?token=...
    API->>DB: getInvitePreview(token)
    DB-->>API: {valid: true, hostName, hostAvatar, expiresAt}
    API-->>Guest: 200 OK

    Guest->>API: POST /api/invites/claim {inviteToken, displayName, avatar}
    API->>DB: claimInvite() inserts guest and marks room active
    API->>WS: broadcastToRoom(PARTICIPANT_JOINED)
    WS-->>Host: PARTICIPANT_JOINED {guest details}
    API-->>Guest: 200 OK {guestToken, guestParticipantId, hostDisplayName}

    Guest->>WS: Connect and send AUTH {token: guestToken}
    WS-->>Guest: READY {onlineParticipantIds: [host, guest]}
    WS-->>Host: PRESENCE_STATE {onlineParticipantIds: [host, guest]}
```

### 2. Reliable Chat and Optimistic Delivery

Chat supports both text messages (up to 5,000 characters) and JSON-encoded voice notes (`type: "voice_note"`, base64 `webm/mp4/ogg/mpeg/wav`, 1-180s duration, up to 2,000,000 bytes). Every send carries a `clientMessageId` for idempotency and receives a monotonic per-room `sequence_no`.

```mermaid
sequenceDiagram
    actor Sender
    participant App as KulfiApp (app.js)
    participant WS as WebSocket / REST Fallback
    participant DB as SQLite messages table
    actor Partner

    Sender->>App: Submit message or voice note
    App->>App: Push optimistic message (pending=true, clientMessageId)
    App->>App: Start 12s delivery timeout timer

    alt WebSocket is OPEN
        App->>WS: WS CHAT {text, clientMessageId}
    else WebSocket offline
        App->>WS: POST /api/rooms/:roomId/messages {text, clientMessageId}
    end

    WS->>DB: saveMessage() in BEGIN IMMEDIATE tx
    Note over DB: Checks UNIQUE(room_id, client_message_id) and assigns MAX(sequence_no) + 1.
    DB-->>WS: {id, sequenceNo, isDuplicate}

    WS-->>App: CHAT_ACK {clientMessageId, sequenceNo, messageId}
    App->>App: Clear timer, mark pending=false, sort by sequenceNo

    opt Not a duplicate retry
        WS-->>Partner: CHAT_MESSAGE {message}
        WS-->>App: CHAT_MESSAGE {message} (deduped by clientMessageId/id)
    end
```

### 3. Command-Sourced Live Games and Concurrency Control

The 14 `LIVE_GAMES` share a unified command-sourced engine (`backend/realtimeGames.js` + `frontend/liveGame.js`). Every mutation passes `{ action, data, commandId, version }` to `POST /api/games/live/:id/commands`.

```mermaid
sequenceDiagram
    actor PlayerA as Player A (LiveGame)
    participant Server as server.js + RealtimeGames
    participant DB as SQLite (realtime_games + realtime_commands)
    actor PlayerB as Player B (LiveGame)

    PlayerA->>Server: POST /api/games/live/:id/commands {action, data, commandId, version: V}
    Server->>DB: BEGIN IMMEDIATE
    Server->>DB: Lookup (session_id, actor, command_id) in realtime_commands

    alt Command ID already exists
        alt Payload differs from prior request_json
            Server-->>PlayerA: 409 COMMAND_CONFLICT
        else Identical retry
            Server-->>PlayerA: 200 {duplicate: true, snapshot}
        end
    else New commandId
        Server->>DB: Compare command.version == state.version
        alt Version mismatch
            Server-->>PlayerA: 409 STALE_VERSION
        else Version matches
            Server->>Server: reduce(state, actor, action, data, now)
            Server->>Server: state.version = V + 1
            Server->>DB: UPDATE realtime_games + INSERT realtime_commands + COMMIT
            Server->>Server: get(id, viewerId) masks secret fields if unrevealed
            Server-->>PlayerA: 200 {duplicate: false, snapshot (for A)}
            Server-->>PlayerB: WS GAME_STATE_UPDATED {snapshot (masked for B)}
        end
    end
```

To prevent slow or out-of-order HTTP poll responses (3-second fallback polling in `LiveGame` and dedicated games) from overwriting newer WebSocket state, `frontend/snapshotGuard.js` (`guardSnapshot`) wraps game state properties with a setter that ignores snapshots from retired sessions or with `newVersion < oldVersion`.

### 4. WebRTC Voice and Video Call Signaling

Media streams flow directly peer-to-peer over WebRTC (`RTCPeerConnection`), while `backend/server.js` acts as the signaling relay and enforces a single active call state machine per room (`activeCalls` map).

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> RINGING: CALL_INITIATE (45s unanswered timer)
    RINGING --> IDLE: CALL_DECLINE / CALL_END / 45s timeout / partner disconnect
    RINGING --> ACCEPTED: CALL_ACCEPT (4h max session TTL)
    ACCEPTED --> ACCEPTED: CALL_OFFER / CALL_ANSWER / CALL_ICE_CANDIDATE / CALL_MEDIA_STATE
    ACCEPTED --> IDLE: CALL_END / socket close
```

```mermaid
sequenceDiagram
    actor Caller
    participant Server as WS Signaling + /api/turn-credentials
    actor Callee

    Caller->>Server: GET /api/turn-credentials
    Server-->>Caller: ICE Servers (STUN + optional Metered TURN)
    Caller->>Server: WS CALL_INITIATE {callId, callType}
    Server-->>Callee: WS CALL_INCOMING {callId, callType, callerName}

    Callee->>Server: GET /api/turn-credentials
    Callee->>Server: WS CALL_ACCEPT {callId, callType}
    Server-->>Caller: WS CALL_ACCEPTED {callId, acceptedByName}

    Caller->>Caller: createOffer()
    Caller->>Server: WS CALL_OFFER {callId, sdp}
    Server-->>Callee: WS CALL_OFFER {callId, sdp}

    Callee->>Callee: setRemoteDescription() + createAnswer()
    Callee->>Server: WS CALL_ANSWER {callId, sdp}
    Server-->>Caller: WS CALL_ANSWER {callId, sdp}

    Caller<<-->>Server: WS CALL_ICE_CANDIDATE (bidirectional trickle ICE)
    Server<<-->>Callee: WS CALL_ICE_CANDIDATE
    Caller<<-->>Callee: Direct WebRTC Audio/Video Media Stream
```

---

## Low-Level Design (LLD)

### Database Schema (50 SQLite Tables)

`backend/db.js` initializes 48 tables and `backend/realtimeGames.js` initializes 2 tables, all enforced with `PRAGMA foreign_keys = ON`.

#### Core, Social, and Generic Live Game ER Diagram

```mermaid
erDiagram
    ROOMS ||--|{ PARTICIPANTS : "has 1..2"
    ROOMS ||--o{ INVITATIONS : "issues"
    ROOMS ||--o{ MESSAGES : "stores"
    ROOMS ||--o{ SAVED_MOMENTS : "collects"
    ROOMS ||--o{ GAME_SESSIONS : "hosts"
    GAME_SESSIONS ||--o{ GAME_ROUNDS : "contains"
    GAME_ROUNDS ||--o{ GAME_SUBMISSIONS : "receives"
    GAME_SESSIONS ||--o| REALTIME_GAMES : "backed by"
    REALTIME_GAMES ||--o{ REALTIME_COMMANDS : "idempotency log"

    ROOMS {
        text id PK
        text status "waiting | active | closed"
        text relationship_stage
        text better_half_name
        int created_at
        int expires_at
        int closed_at
    }

    PARTICIPANTS {
        text id PK
        text room_id FK
        text role "host | guest"
        text display_name
        text avatar
        text session_token_hash UK
        int joined_at
        int revoked_at
    }

    INVITATIONS {
        text id PK
        text room_id FK
        text token_hash UK
        int expires_at
        int revoked_at
        text claimed_by FK
        int claimed_at
        int created_at
    }

    MESSAGES {
        text id PK
        text room_id FK
        text sender_id FK
        text client_message_id
        int sequence_no
        text body
        int created_at
        int deleted_at
    }

    SAVED_MOMENTS {
        text id PK
        text room_id FK
        text creator_id FK
        text source_type
        text title
        text content_json
        text tags
        int created_at
        int deleted_at
    }

    GAME_SESSIONS {
        text id PK
        text room_id FK
        text game_id
        text game_mode
        text status
        int current_round
        int total_rounds
        int state_version
    }

    REALTIME_GAMES {
        text id PK
        text room_id FK
        text game_key
        int active
        text state_json
    }

    REALTIME_COMMANDS {
        text session_id PK
        text actor PK
        text command_id PK
        text request_json
    }
```

#### Full 50-Table Inventory by Subsystem

| Subsystem | Count | Tables | Purpose |
| --- | --- | --- | --- |
| Core & Social | 9 | `rooms`, `participants`, `invitations`, `messages`, `saved_moments`, `game_sessions`, `game_rounds`, `game_submissions`, `game_chat_commands` | Pairing, auth hashes, chat sequencing, moments journal, session records, and game-chat idempotency. |
| Live Command Engine | 2 | `realtime_games`, `realtime_commands` | JSON state snapshots and per-actor command deduplication for the 14 `LIVE_GAMES`. |
| Guess My Object | 5 | `object_guess_rooms`, `object_guess_rounds`, `object_guess_assignments`, `object_guess_messages`, `object_guess_guesses` | Secret object assignment from 500-item catalog, ready check, guesses, and in-game chat (with SQLite revision triggers). |
| Guess My Number | 4 | `guess_number_rooms`, `guess_number_rounds`, `guess_number_guesses`, `guess_number_messages` | Secret 1-100 locking, `HIGHER`/`LOWER`/`CORRECT` clues, warm proximity flag, and chat (with SQLite revision triggers). |
| Mini Sudoku | 3 | `mini_sudoku_rooms`, `mini_sudoku_moves`, `mini_sudoku_messages` | 4x4 grid state, `solve_together` / `take_turns` modes, undo history stack, hints, and chat. |
| Aloo Golf | 5 | `aloo_golf_matches`, `aloo_golf_player_scores`, `aloo_golf_shots`, `aloo_golf_balls`, `aloo_golf_messages` | Multi-hole physics ball positions, safe-spot recovery, shot trajectories, scores, and chat. |
| Speed Chess | 3 | `speed_chess_matches`, `speed_chess_moves`, `speed_chess_messages` | FEN position, millisecond clocks, draw offers, SAN move log (`client_move_id` unique), and chat. |
| Love Hangman | 3 | `love_hangman_rounds`, `love_hangman_guesses`, `love_hangman_messages` | Masked phrase secret, guessed letters, mistake/hint counters, idempotent guesses, and chat. |
| Couple Jigsaw | 4 | `jigsaw_sessions`, `jigsaw_pieces`, `jigsaw_moves`, `jigsaw_messages` | Deterministic seeded layouts (`layout_seed`), piece coordinates, snap locking, move log, and chat. |
| Ludo Duel | 4 | `ludo_matches`, `ludo_tokens`, `ludo_moves`, `ludo_messages` | 2 tokens per player (`T1`, `T2`), consecutive-six tracking, captures, and chat. |
| Penalty Shootout | 4 | `penalty_matches`, `penalty_kicks`, `penalty_actions`, `penalty_messages` | Simultaneous hidden striker shot + keeper dive zone commitments, sudden death, and chat. |
| Basketball Rivalry | 4 | `basketball_matches`, `basketball_shots`, `basketball_actions`, `basketball_messages` | Aim/release physics outcomes (`SWISH`, `MADE`, `RIM_OUT`, `SHORT`, `LONG`, `OFF_TARGET`, `TIMEOUT_MISS`), sudden death, and chat. |

### Game Dispatch and Execution Architecture

```mermaid
flowchart TD
    APP["KulfiApp (frontend/app.js)"] --> GM["GameManager (frontend/games.js)"]
    GM --> DISPATCH{"Session Mode and Game Type"}

    DISPATCH -- "2-Player Invite Accepted (LIVE_GAMES)" --> LIVE["LiveGame (frontend/liveGame.js)"]
    LIVE -- "POST /api/games/live/:id/commands" --> RTG["RealtimeGames (backend/realtimeGames.js)"]

    DISPATCH -- "10 Dedicated Multiplayer Games" --> DED["Dedicated UI (*Game.js + guardSnapshot)"]
    DED -- "Solo Practice" --> LOCAL["Local Engine Execution (*Engine.js)"]
    DED -- "Live 2-Player" --> DED_API["Dedicated REST + WS Routes (/api/games/:game/*)"]
    DED_API --> DB["RasmalaiDatabase (backend/db.js)"]
    DB --> ENG["Shared Isomorphic Engines (frontend/*Engine.js)"]

    DISPATCH -- "bhaag_simran_bhaag" --> ARCADE["Client-Side Canvas Runner (GameManager.renderBhaagSimran)"]
```

### Client-Side State Protection (`snapshotGuard.js`)

Dedicated game controllers register their state fields (`snapshot`, `state`, `matchState`) with `guardSnapshot(target, property)` in `GameManager`:

1. Extracts entity ID (`matchId`, `roundId`, `sessionId`, `roomId`, or `id`) and monotonic version (`version`, `revision`, or `stateVersion`).
2. Tracks retired entity IDs when switching matches/rounds so late async responses from an old match are dropped.
3. Rejects incoming snapshots for the active match if `newVersion < oldVersion`.

---

## Game Subsystems Matrix

All 25 titles defined in `GAMES_CATALOG` (`frontend/app.js`):

| Key | Title | Category | Execution Path | Engine / Data Module | Core Rules and Mechanics |
| --- | --- | --- | --- | --- | --- |
| `bite_and_dash` | Bite & Dash | Insta Viral | `LIVE_GAMES` / Dedicated Local | `realtimeGames.js`, `biteAndDashEngine.js`, `biteAndDashGame.js` | Rock-Paper-Scissors duel to 3 points (plus local pass-the-phone/AI mode). |
| `guess_my_number` | Guess My Number | Insta Viral | Dedicated Authoritative | `guessNumberEngine.js`, `guessNumberGame.js` | Secret 1-100 locked per player; alternating guesses with `HIGHER`/`LOWER`/`CORRECT` and `WARM_THRESHOLD = 5`. |
| `guess_my_object` | Guess My Object | Insta Viral | Dedicated Authoritative | `guessEngine.js`, `objectGuessGame.js`, `object_guess_catalog.js` | Distinct secret cards drawn from 500-object catalog; partner chat + guess validation. |
| `how_well_know_me` | How Well Do You Know Me? | Conversational | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Partner A locks secret answer; Partner B predicts it (6-question bank). |
| `same_page` | Same Page | Quick Play | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Simultaneous choice matching on couple scenarios (5-scenario bank). |
| `date_night_roulette` | Date Night Roulette | Quick Play | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Filterable date activity wheel (`time`, `budget`, `setting`, `energy`) with 3 picks and rerolls. |
| `daily_questions` | Daily Connection | Conversational | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Free-text heartfelt prompt with locked answer reveal (6-prompt bank). |
| `secret_side_quests` | Secret Side Quests | Creative | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Co-op real-world micro-quests with skip and completion confirmation (4-quest bank). |
| `decode_my_mood` | Decode My Mood | Conversational | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Mood + preferred support check-in; supports sharing or private local device log. |
| `our_story` | Our Story | Creative | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Turn-based collaborative sentence chain (300-char limit, max 1,000 lines) with plot-twist injection. |
| `sync_or_sink` | Sync or Sink | Conversational | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Couple telepathy matching (8-question bank, +50 points on match). |
| `this_or_that` | This or That | Quick Play | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Rapid binary preference rounds (8-card bank) computing couple harmony percentage. |
| `never_have_i_ever` | Never Have I Ever | Conversational | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Simultaneous "I have" / "Never" confessions (6-prompt bank). |
| `connect_four` | Connect Four | Strategy | `LIVE_GAMES` | `realtimeGames.js` | 6x7 grid with turn validation and 4-in-a-row horizontal/vertical/diagonal win detection. |
| `snatch_the_fries` | Snatch The Fries | Quick Play | `LIVE_GAMES` | `realtimeGames.js` | Server-randomized delay (`1800ms + randomInt(3000)ms`) reaction race to 3 wins. |
| `can_you_draw_this` | Can You Draw This? | Creative | `LIVE_GAMES` | `realtimeGames.js`, `questionsData.js` | Normalized `[0..1]` canvas strokes (up to 2,000 strokes) + masked secret prompt until solved. |
| `bhaag_simran_bhaag` | Bhaag Simran Bhaag | Quick Play | Client-Side Arcade | `games.js` (`renderBhaagSimran`) | Client-rendered Bollywood train chase arcade runner. |
| `mini_sudoku` | Mini Sudoku | Puzzles | Dedicated Authoritative | `miniSudokuEngine.js`, `miniSudokuGame.js` | 4x4 Sudoku with conflict detection, hints, undo stack, `solve_together` and `take_turns` modes. |
| `aloo_golf` | Aloo Golf | Sports | Dedicated Authoritative | `alooGolfEngine.js`, `alooGolfGame.js` | Deterministic 2D putting physics (`FRICTION_COEFF = 0.982`, 450 max steps), `couple_match` / `shared_potato` / `practice`. |
| `chess` | Speed Chess | Strategy | Dedicated Authoritative | `speedChessEngine.js`, `speedChessRules.js`, `speedChessGame.js` | Full chess rules + FEN state, 4 time presets (`cozy_blitz`, `rapid_date`, `heartbeat_blitz`, `quick_duel`), draw offers. |
| `hangman` | Love Hangman | Puzzles | Dedicated Authoritative | `loveHangmanEngine.js`, `loveHangmanGame.js` | Masked phrase guessing (`MAX_MISTAKES = 6`, `MAX_HINTS = 2`), `solve_together` / `take_turns`. |
| `jigsaw` | Couple Jigsaw | Puzzles | Dedicated Authoritative | `coupleJigsawEngine.js`, `jigsawCatalog.js`, `coupleJigsawGame.js` | 100 puzzles across 10 packs, seeded piece layout, snap tolerance (`42px`), live drag cursors. |
| `ludo_duel` | Ludo Duel | Strategy | Dedicated Authoritative | `ludoDuelEngine.js`, `ludoDuelGame.js` | 2 tokens per player (`T1`, `T2`), 52-tile loop + 5-tile home stretch, safe tiles, captures. |
| `penalty` | Penalty Shootout | Sports | Dedicated Authoritative | `penaltyShootoutEngine.js`, `penaltyShootoutGame.js` | Simultaneous hidden striker/keeper zone commits across 5 regulation kicks + sudden death. |
| `basketball_rivalry` | Basketball Rivalry | Sports | Dedicated Authoritative | `basketballRivalryEngine.js`, `basketballRivalryGame.js` | 10 shots/player (20 regulation), aim + release timing resolution, 20s turn timeout, sudden death. |

---

## HTTP REST API Reference

Protected routes require `Authorization: Bearer <sessionToken>` (or `x-session-token` header).

### Public & Infrastructure Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health/live` | Liveness status and `process.uptime()`. |
| `GET` | `/health/ready` | Database readiness (`SELECT 1`). |
| `POST` | `/api/rooms` | Create a new 2-player room and return `hostToken` + `inviteLink`. |
| `GET` | `/api/invites/preview?token=...` | Preview invite validity, host name/avatar, and expiration without claiming. |
| `POST` | `/api/invites/claim` | Claim invite token as guest and receive `guestToken`. |
| `GET` | `/api/turn-credentials` | Fetch STUN / optional Metered TURN ICE server array (cached 10 minutes). |
| `GET` | `/api/games/jigsaw/puzzles` | List jigsaw packs and filterable catalog (`packId`, `category`, `search`). |
| `GET` | `/api/games/jigsaw/puzzles/:id` | Fetch single jigsaw puzzle metadata. |

### Room, Chat, and Moments Endpoints (Authenticated)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/rooms/:roomId` | Room metadata, active/revoked participants, and latest invite state. |
| `GET` | `/api/rooms/:roomId/presence` | Currently connected participant IDs. |
| `GET` | `/api/rooms/:roomId/messages` | Paginated message history (`limit`, `beforeSeq`). |
| `POST` | `/api/rooms/:roomId/messages` | Send chat message or voice note (idempotent by `clientMessageId`). |
| `DELETE` | `/api/rooms/:roomId/messages/:messageId` | Soft-delete a message (`deleted_at`) and broadcast `MESSAGE_DELETED`. |
| `POST` | `/api/rooms/:roomId/invites` | Host-only: revoke unclaimed invites and issue a fresh invite token. |
| `POST` | `/api/rooms/:roomId/invites/revoke` | Host-only: revoke invite and disconnect guest sockets. |
| `POST` | `/api/rooms/:roomId/close` | Host-only: mark room `closed`, revoke invites, and close all sockets. |
| `POST` | `/api/rooms/:roomId/leave` | Revoke caller's own participant session and close their sockets. |
| `GET` | `/api/rooms/:roomId/export` | Download complete room JSON export (`rooms`, `participants`, `messages`, `moments`, `games`). |
| `POST` | `/api/rooms/:roomId/detach` | Detach room (`wipeData: true` deletes room data; `false` closes room). |
| `GET` | `/api/moments` | List saved moments for the room. |
| `POST` | `/api/moments` | Save a moment to the shared journal. |
| `DELETE` | `/api/moments/:momentId` | Soft-delete a saved moment. |

### Live & Dedicated Game Endpoints (Authenticated)

| Group | Endpoints |
| --- | --- |
| Generic Live & Sessions | `GET /api/games/current`, `GET /api/games/live/:id`, `POST /api/games/live/:id/commands`, `POST /api/games/sessions`, `GET /api/games/sessions/:id`, `POST /api/games/sessions/:id/submit`, `POST /api/games/sessions/:id/skip` |
| Guess My Object | `POST /api/games/object-guess/rooms`, `GET .../rooms/:id`, `POST .../ready`, `POST .../guess`, `POST .../declare-winner`, `POST .../chat`, `POST .../rematch` |
| Guess My Number | `POST /api/games/guess-number/rooms`, `GET .../rooms/:id`, `POST .../secret`, `POST .../guess`, `POST .../chat`, `POST .../rematch` |
| Mini Sudoku | `POST /api/games/mini-sudoku/rooms`, `GET .../rooms/:id`, `POST .../move`, `POST .../undo`, `POST .../hint`, `POST .../reset`, `POST .../mode`, `POST .../presence`, `POST .../chat` |
| Aloo Golf | `POST /api/games/aloo-golf/matches`, `GET .../matches/:id`, `POST .../shot`, `POST .../next-hole`, `POST .../rematch`, `POST .../chat` |
| Speed Chess | `POST /api/games/speed-chess/matches`, `GET .../matches/:id`, `POST .../move`, `POST .../draw-offer`, `POST .../draw-respond`, `POST .../resign`, `POST .../rematch`, `POST .../chat` |
| Love Hangman | `POST /api/games/love-hangman/rounds`, `GET .../rounds/:id`, `POST .../guess`, `POST .../hint`, `POST .../forfeit`, `POST .../next`, `POST .../chat` |
| Couple Jigsaw | `POST /api/games/jigsaw/sessions`, `GET .../sessions/:id`, `POST .../moves`, `POST .../hints`, `POST .../restart`, `POST .../next`, `POST .../chat` |
| Ludo Duel | `POST /api/games/ludo/matches`, `GET .../matches/:id`, `POST .../roll`, `POST .../move`, `POST .../resign`, `POST .../rematch`, `POST .../chat` |
| Penalty Shootout | `POST /api/games/penalty/matches`, `GET .../matches/:id`, `POST .../choice`, `POST .../resign`, `POST .../rematch`, `POST .../chat` |
| Basketball Rivalry | `POST /api/games/basketball/matches`, `GET .../matches/:id`, `POST .../shot`, `POST .../timeout`, `POST .../resign`, `POST .../rematch`, `POST .../chat` |

---

## WebSocket Protocol Reference

Connect via `ws://localhost:3000` (or `wss://` behind TLS). Authentication can happen either via query parameter (`?token=<sessionToken>`) on upgrade or by sending `{ "type": "AUTH", "token": "<sessionToken>" }` as the first message.

- **Keepalive:** Client sends `PING` every 20s (closes if no `PONG` within 45s); server sends WebSocket protocol ping frames every 30s (`wss.clients` heartbeat) and terminates unresponsive sockets.
- **Max Payload:** `2 * 1024 * 1024` bytes (2 MiB).

| Category | Client-to-Server Events | Server-to-Client Events |
| --- | --- | --- |
| Connection & Presence | `AUTH`, `PING`, `CHECK_PRESENCE` | `READY`, `PONG`, `PRESENCE_STATE`, `PARTICIPANT_JOINED`, `PARTICIPANT_DISCONNECTED`, `PARTICIPANT_LEFT`, `ROOM_CLOSED`, `ROOM_DETACHED`, `ERROR` |
| Chat & Mood | `CHAT`, `TYPING`, `DECODE_MOOD_SHARE`, `DECODE_MOOD_REACT` | `CHAT_ACK`, `CHAT_MESSAGE`, `MESSAGE_DELETED`, `TYPING`, `PARTNER_MOOD_SHARED`, `PARTNER_MOOD_REACTION` |
| Invites & Live Sync | `GAME_INVITE_SEND`, `GAME_INVITE_CANCEL`, `GAME_INVITE_DECLINE`, `GAME_INVITE_ACCEPT`, `GAME_REALTIME_ACTION` (`GAME_CLOSED`, `PING_BENCHMARK`) | `GAME_INVITE_RECEIVED`, `GAME_INVITE_CANCELLED`, `GAME_INVITE_DECLINED`, `GAME_INVITE_EXPIRED`, `GAME_START_SYNC`, `GAME_STATE_UPDATED`, `GAME_REALTIME_ACTION` |
| Legacy Sessions | `GAME_SESSION_START`, `GAME_ROUND_SUBMIT`, `GAME_ROUND_SKIP` | `GAME_SESSION_STARTED`, `GAME_ROUND_SUBMITTED`, `GAME_ROUND_REVEALED`, `GAME_SESSION_COMPLETED` |
| Ephemeral Cursors / Aim | `MINI_SUDOKU_PRESENCE`, `ALOO_GOLF_AIMING`, `SPEED_CHESS_HOVER_SQUARE`, `JIGSAW_PIECE_DRAG`, `JIGSAW_PLACE_PIECE`, `BASKETBALL_AIM_MOVE` | `MINI_SUDOKU_PRESENCE_UPDATED`, `ALOO_GOLF_AIMING_UPDATED`, `SPEED_CHESS_PARTNER_SQUARE`, `JIGSAW_PARTNER_DRAGGING`, `JIGSAW_PARTNER_PLACED`, `BASKETBALL_PARTNER_AIMING` |
| Authoritative WS Game Actions | `LUDO_ROLL_DICE`, `LUDO_MOVE_TOKEN`, `PENALTY_COMMIT_CHOICE`, `BASKETBALL_SUBMIT_SHOT`, `OBJECT_GUESS_*`, `GUESS_NUMBER_*` | `LUDO_DICE_ROLLED`, `LUDO_TOKEN_MOVED`, `LUDO_MATCH_FINISHED`, `PENALTY_CHOICE_LOCKED`, `PENALTY_KICK_RESOLVED`, `PENALTY_MATCH_FINISHED`, `BASKETBALL_SHOT_RESOLVED`, `BASKETBALL_MATCH_FINISHED`, `OBJECT_GUESS_*`, `GUESS_NUMBER_*` |
| WebRTC Call Signaling | `CALL_INITIATE`, `CALL_ACCEPT`, `CALL_DECLINE`, `CALL_OFFER`, `CALL_ANSWER`, `CALL_ICE_CANDIDATE`, `CALL_END`, `CALL_MEDIA_STATE` | `CALL_INCOMING`, `CALL_ACCEPTED`, `CALL_DECLINED`, `CALL_OFFER`, `CALL_ANSWER`, `CALL_ICE_CANDIDATE`, `CALL_ENDED`, `CALL_MEDIA_STATE` |

---

## Security, Rate Limiting, and Privacy

### Rate Limits (Sliding 60-Second Window)

Implemented in `backend/server.js` (`checkRateLimit` with bounded map pruning at `MAX_RATE_LIMIT_KEYS = 5000`):

| Scope | Limit / 60s | Applied To |
| --- | --- | --- |
| IP Address | 20 | `POST /api/rooms` |
| IP Address | 30 | `POST /api/invites/claim` |
| Participant (`chat` / `game-chat`) | 60 | REST & WS chat messages and per-game chat endpoints |
| Participant (`event` / `call`) | 300 | General WebSocket events and `CALL_*` signaling frames |
| Participant (`game`) | 600 | `POST /api/games/live/:id/commands` |

### Hardening Controls

- **Token Storage:** Session tokens (`32` random bytes) and invite tokens (`32` random bytes) are hashed with SHA-256 (`hashToken`) before querying or persisting in SQLite. Raw tokens are never stored server-side.
- **Static File Path Guard:** Resolves and normalizes paths against `frontend/`, enforces prefix containment, and blocks `/data`, `/node_modules`, `/.git`, `/security-audit`, `/test`, `/scripts`, `/backend`, plus `.db`, `.sqlite`, `.sqlite3`, `.env`, `.json`, `.bak`, `.map`, `.yaml`, `.yml`, `/server.js`, `/db.js`, `/package.json`, and `/package-lock.json`.
- **Security Headers:** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and a strict `Content-Security-Policy` on served frontend files.
- **Socket Revocation:** Leaving a room, revoking an invite, closing a room, or detaching immediately closes the corresponding WebSocket connections (`closeParticipantSockets` with code `4001`, `closeRoomSockets` with code `4000`).
- **Privacy-Safe Telemetry (`frontend/telemetry.js`):** Buffers up to 100 events in memory and strips keys matching `/^(text|answer|choice|prediction|note|message|content|name|display_name|prompt|email|phone)$/i` as well as string values longer than 50 characters.
- **Feature Flags (`frontend/featureFlags.js`):** `FeatureFlagManager` controls client feature toggles (`HOW_WELL_DO_YOU_KNOW_ME`, `SAME_PAGE`, `DATE_NIGHT_ROULETTE`, `DAILY_CONNECTION`, `SECRET_SIDE_QUESTS`, `DECODE_MY_MOOD`, `OUR_STORY`, `DATA_EXPORT`, `GENTLE_REMINDERS`, `PASS_THE_PHONE_FALLBACK`).

---

## Repository Structure

```text
RASMALAI-KULFI/
├── package.json                  # Project metadata, Node >=22.5.0 engine constraint, ws & chess.js deps
├── package-lock.json
├── server.js                     # Root entry point forwarding to ./backend/server.js
├── README.md
├── backend/
│   ├── server.js                 # HTTP server, static file guard, REST API, WS gateway, WebRTC signaling
│   ├── db.js                     # RasmalaiDatabase (node:sqlite), 48 tables, triggers, game & room logic
│   ├── realtimeGames.js          # RealtimeGames generic command-sourced reducer & 2 SQLite tables
│   └── data/
│       ├── object_guess_catalog.js  # 500-object catalog for Guess My Object
│       └── rasmalai.db              # Auto-created local SQLite database (gitignored)
└── frontend/
    ├── index.html                # Single-page app shell and modal views
    ├── styles.css                # Application styles
    ├── app.js                    # KulfiApp controller, GAMES_CATALOG (25 games), WS & chat client
    ├── games.js                  # GameManager orchestrator & client-side/solo game views
    ├── liveGame.js               # LiveGame client for the 14 command-sourced LIVE_GAMES
    ├── callManager.js            # WebRTC P2P CallManager, PiP UI, and in-game whisper drawer
    ├── snapshotGuard.js          # Anti-regression state setter guard against stale async snapshots
    ├── featureFlags.js           # Client feature flag manager
    ├── telemetry.js              # Privacy-redacting in-memory telemetry buffer
    ├── audio.js                  # Web Audio API procedural SFX manager
    ├── icons.js                  # Inline SVG icon registry
    ├── avatarList.js             # 10 selectable character avatars
    ├── questionsData.js          # Question banks and prompt packs
    ├── jigsawCatalog.js          # 10 packs / 100 SVG puzzles catalog
    ├── object_guess_catalog.js   # Frontend copy of the 500-object Guess My Object catalog
    ├── speedChessRules.js        # Bundled ES module chess rules engine
    ├── *Engine.js                # 11 isomorphic pure game rule/physics modules shared with backend
    ├── *Game.js                  # 11 dedicated multiplayer/local UI controllers
    ├── daily-game-coming-soon.html  # Preview page for planned AI-personalized daily games
    ├── daily-game-page.css
    ├── daily-game-page.js
    └── assets/                   # Avatars, branding, category icons, characters, game cards, 100 SVG puzzles
```
