# 🧙‍♂️ 2D Wizard Chess Game

An immersive, real-time multiplayer 2D Chess game with a wizarding world theme. Built with a modern web stack including **React**, **Phaser 3**, and a **Node.js + WebSockets** backend backed by a **PostgreSQL** database.

---

## 📋 Table of Contents
- [✨ Core Concepts & Gameplay](#-core-concepts--gameplay)
- [🛠️ Technology Stack](#️-technology-stack)
- [🏗️ System Architecture](#️-system-architecture)
  - [High-Level Architecture](#high-level-architecture)
  - [Database Schemas](#database-schemas)
  - [Backend Services Pattern](#backend-services-pattern)
  - [Frontend Scene & Component Layout](#frontend-scene--component-layout)
- [🔌 WebSocket Messaging Protocol](#-websocket-messaging-protocol)
  - [Connection Flow & Matchmaking](#1-connection-flow--matchmaking)
  - [Game Sync & Actions](#2-game-sync--actions)
  - [Chat Gateways](#3-chat-gateways)
- [⚙️ Setup & Installation](#️-setup--installation)
  - [1. Prerequisites](#1-prerequisites)
  - [2. Clone and Environment Setup](#2-clone-and-environment-setup)
  - [3. Install Dependencies](#3-install-dependencies)
  - [4. Database Initialization](#4-database-initialization)
- [🚀 Running the Application](#-running-the-application)
  - [Start the Backend Server](#start-the-backend-server)
  - [Start the React Frontend](#start-the-react-frontend)
- [🗺️ Project Development Roadmap](#️-project-development-roadmap)

---

## ✨ Core Concepts & Gameplay

Unlike standard digital chess boards, **Wizard Chess** brings the battlefield to life. Inspired by wizarding world lore:
- **Physical Battles**: Real-time chess pieces capture and movement transitions. Pieces smoothly slide (interpolated using a Phaser Tween) on valid moves and return back on invalid ones.
- **Immersive Art Style**: Uses dark mode aesthetics featuring a deep purple palette (`#725190`) with teal accents, complete with custom pixel art sprites for both white and black wizarding chess armies.
- **Multiplayer Matching & Modes**: Instantly queue up to find opponents over a WebSocket connection. Multiple modes are supported:
  - **Classic**: 10 minutes per side (no increment)
  - **Blitz**: 3 minutes + 2 seconds increment
  - **Rapid**: 15 minutes + 10 seconds increment
  - **Bullet**: 1 minute per side (no increment)
  - **Chess960**: Standard timing with shuffled starting rank configurations.
  - **Custom**: Custom player time and increment controls.
- **Interactive HUD**: Displays real-time timers with high precision (showing tenths of a second when a player has less than 20 seconds remaining) and handles interactive draw offers, draw acceptance/declines, and resignations.

---

## 🛠️ Technology Stack

| Component | Technology | Version / Key Details |
| :--- | :--- | :--- |
| **Frontend Core** | React | 19.2.7 |
| **Graphics Engine** | Phaser | 4.1.0 (2D canvas context renderer) |
| **Styling & UI** | Material UI (MUI) | 9.1.1 (Emotion theme engine) |
| **Routing** | React Router DOM | 7.17.0 |
| **Backend Framework** | Express | 5.2.1 |
| **WebSocket Library** | ws | 8.21.0 |
| **Chess Engine** | chess.js | 1.4.0 (Provides strict move validation) |
| **Database** | PostgreSQL | pg Client Pool (Safe query param routing) |
| **Authentication** | JSON Web Tokens | JWT-based user routing & validation |
| **Language** | TypeScript | Strict type safety for both frontend and backend |

---

## 🏗️ System Architecture

The application is split into a decoupled **Express/WebSocket Backend** and a **React/Phaser Frontend**.

### High-Level Architecture

```mermaid
graph TD
    Client1[React Player 1 / Phaser Engine] <-->|WebSocket: 8080| WSS[WebSocket Gateway]
    Client2[React Player 2 / Phaser Engine] <-->|WebSocket: 8080| WSS
    WSS <--> GameManager[GameManager]
    GameManager <--> GameService[GameService]
    GameService -->|Instantiates| GameInstance[Game Model]
    GameInstance -->|Validates rules| ChessJS[chess.js]
    GameInstance -->|Query Helpers| DBHelper[DB Helpers]
    DBHelper -->|SQL Pool| DB[(PostgreSQL Database)]
    Client1 -.->|HTTP API: 3000| AuthRouter[Express Auth / Games Router]
    AuthRouter -->|SQL Pool| DB
```

### Database Schemas

The database configuration in [database/schema.sql](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/database/schema.sql) structures persistent records for authentication, matches, and logs:

1. **`users` Table**:
   - `id` (SERIAL PRIMARY KEY)
   - `username` (VARCHAR, UNIQUE, NOT NULL)
   - `email` (VARCHAR, UNIQUE, NOT NULL)
   - `password_hash` (VARCHAR, NOT NULL)
   - `rating` (INT, DEFAULT 1200) - Real-time ELO rating updating based on game outcomes.
   - `online_status` (BOOLEAN, DEFAULT FALSE)
   - `created_at` (TIMESTAMP)

2. **`games` Table**:
   - `id` (SERIAL PRIMARY KEY)
   - `player1_id` (INT REFERENCES users)
   - `player2_id` (INT REFERENCES users)
   - `mode` (VARCHAR, e.g., "Classic", "Blitz", "Rapid", "Bullet", "Chess960", "Custom")
   - `state` (VARCHAR, e.g., "pending", "active", "player1_won", "player2_won", "draw", "cancelled")
   - `created_at` (TIMESTAMP)
   - `finished_at` (TIMESTAMP)

3. **`moves` Table**:
   - `id` (SERIAL PRIMARY KEY)
   - `game_id` (INT REFERENCES games ON DELETE CASCADE)
   - `move_number` (INT, NOT NULL)
   - `player_id` (INT REFERENCES users)
   - `piece` (VARCHAR, NOT NULL)
   - `from_square` (VARCHAR, NOT NULL)
   - `to_square` (VARCHAR, NOT NULL)
   - `san` (VARCHAR, NOT NULL) - Standard Algebraic Notation (e.g., `e4`, `Nf3`, `O-O`)
   - `created_at` (TIMESTAMP)

---

### Backend Services Pattern

The backend implements a structured **Service-Manager Pattern** to cleanly separate client connections from game state validation:

- **Express Entrypoint**: [backend/src/index.ts](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/backend/src/index.ts) mounts HTTP routes and configures a multiplexed WebSocket server handling four key URL connection query pathways:
  - `?purpose=matchmaking&mode=X&username=Y` - Registers player in the matching queues.
  - `?purpose=game&gameId=Z&mode=X&username=Y` - Connects players directly to a game session.
  - `?purpose=lobby_chat&username=Y` - Connects client to lobby-wide chat sockets.
  - `?purpose=game_chat&gameId=Z&username=Y` - Connects client to game-specific chats.
- **Services**:
  - [GameService.ts](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/backend/src/Service/GameService.ts): Tracks ongoing lobbies, handles matchmaking matches, registers finished states, and cleans up sockets.
  - [GameManager.ts](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/backend/src/Service/GameManager.ts): Event-driven socket handler parsing incoming actions (such as moves, draw offers, and resignations) and forwarding them to game models.
- **Models**:
  - [Game.ts](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/backend/src/Models/Game.ts): Core game controller holding state, spectator sets, chess.js validation state, and handles SQL execution bindings for logging games, moves, and updating players' ELO rankings.

---

### Frontend Scene & Component Layout

The frontend renders user interfaces using React layout boundaries wrapped around the Phaser canvas lifecycle:

- **React Entry & Routes**: [App.tsx](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/App.tsx) routes the views:
  - `/` -> [Homepage](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/Pages/Homepage.tsx): Features lobby chats, leaderboards, and matchmaking parameters.
  - `/login` -> [UserManagement](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/Components/UserSessionManagement/UserManagement.tsx): Handles interactive tabs for logins, account registration, and validation.
  - `/game` -> [PhaserGame.tsx](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/PhaserGame.tsx): Renders the canvas view side-by-side with game chat widgets, draw/resign panels, and match history tables.
  - `/profile` -> [Profile](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/Pages/Profile.tsx): Allows password changes, email edits, and displays user stats.
- **Phaser Core Canvas**:
  - [BootScene.ts](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/scenes/BootScene.ts): Loads assets, splash interfaces, and triggers scene setups.
  - [GameScene.ts](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/wizard-chess/src/scenes/GameScene.ts): Manages canvas dimensions, renders chess tiles, handles coordinate drags, paints movement/snapping tweens, maintains clocks, and handles incoming WebSocket board synchronizations.

---

## 🔌 WebSocket Messaging Protocol

All real-time communications use stringified JSON frames over WebSockets.

### 1. Connection Flow & Matchmaking

- **Matchmaking Request**: Triggered by connecting to `ws://localhost:8080?purpose=matchmaking&mode=Classic&username=PlayerName`.
- **Match Found Event (Server -> Client)**: Sent to matching clients to notify them of a game match:
  ```json
  {
    "type": "match_found",
    "gameId": "abc123xy",
    "color": "white",
    "opponent": "OtherPlayer",
    "mode": "Classic"
  }
  ```

---

### 2. Game Sync & Actions

- **Make a Move (Client -> Server)**: Dispatched by active player on snapping piece to valid target:
  ```json
  {
    "type": "move",
    "from": "e2",
    "to": "e4",
    "piece": "p",
    "color": "w"
  }
  ```
- **Move Synchronized (Server -> Client)**: Dispatched to both players to update board visual state:
  ```json
  {
    "type": "move_played",
    "from": "e2",
    "to": "e4",
    "piece": "p",
    "color": "w",
    "san": "e4"
  }
  ```
- **Game Resignation (Client -> Server)**:
  ```json
  { "type": "resign" }
  ```
- **Draw Offers**:
  - Offer Draw: `{ "type": "offer_draw" }` (Client -> Server)
  - Notify Opponent: `{ "type": "draw_offer" }` (Server -> Client)
  - Accept Draw: `{ "type": "accept_draw" }` (Client -> Server)
  - Decline Draw: `{ "type": "decline_draw" }` (Client -> Server)
- **Game Over Event (Server -> Client)**: Dispatched when checkmate, stalemate, draw, resignation, or timeout occurs:
  ```json
  {
    "type": "game_over",
    "payload": {
      "winner": "white",
      "reason": "checkmate"
    }
  }
  ```

---

### 3. Chat Gateways

- **Send Chat Message (Client -> Server)**:
  ```json
  {
    "type": "chat",
    "message": "Good luck, have fun!"
  }
  ```
- **Broadcast Chat Message (Server -> Client)**:
  ```json
  {
    "type": "chat",
    "username": "PlayerName",
    "message": "Good luck, have fun!",
    "timestamp": 1687315140000
  }
  ```

---

## ⚙️ Setup & Installation

Follow these steps to configure your environment.

### 1. Prerequisites
- **Node.js**: Version `18.x` or higher recommended.
- **npm**: Version `9.x` or higher.
- **PostgreSQL**: Local or hosted instance.

### 2. Clone and Environment Setup
Create a `.env` file in the root of the **`backend`** folder:
```env
APP_PORT=3000
WS_PORT=8080
JWT_SECRET=your_secret_key_here

# PostgreSQL DB Config
DB_USER=your_postgres_user
DB_PASSWORD=your_postgres_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=wizard_chess
```

---

### 3. Install Dependencies

Install backend dependencies:
```bash
cd backend
npm install
```

Install frontend dependencies:
```bash
cd ../wizard-chess
npm install
```

---

### 4. Database Initialization

Log into your local PostgreSQL prompt and create the database:
```sql
CREATE DATABASE wizard_chess;
```
Then run the SQL file inside `database/schema.sql` to initialize the schemas:
```bash
psql -U your_postgres_user -d wizard_chess -f ../database/schema.sql
```

---

## 🚀 Running the Application

Ensure both backend and frontend servers are initiated.

### Start the Backend Server
The backend builds TypeScript files and watches for changes:
```bash
cd backend
npm start
```
This runs the application on:
- HTTP REST API Server: `http://localhost:3000`
- WebSockets Gateway Server: `ws://localhost:8080`

### Start the React Frontend
Run the React development server:
```bash
cd wizard-chess
npm start
```
This launches the interface at: [http://localhost:3000](http://localhost:3000)

> [!TIP]
> To test matchmaking locally, log in on two distinct browser contexts (e.g. Chrome Normal and Incognito Window) and queue up for the same game mode!

---

## 🗺️ Project Development Roadmap

Implementation details are organized into six distinct phases. For granular tasks, see the [# Wizard Chess Game - Implementation Plan.md](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/%23%20Wizard%20Chess%20Game%20-%20Implementation%20Plan.md):

* **Phase 1: MVP Game Sync** 🔄: Integrate WebSockets between React/Phaser scene and the GameManager server. Match two players and synchronize drags.
* **Phase 2: Authentication** 🔑: Implement JWT-based sessions, signup/login screens, protected routes, and reconnection states.
* **Phase 3: Extended Mechanics** 🕒: Add castling/en-passant validation, timer clocks, and UI modals for promotion selections.
* **Phase 4: Spectator & Chat** 💬: Introduce spectator paths (`/game/:gameId/spectate`) and a reactive chat window.
* **Phase 5: Move Review** 🎞️: Record match histories in PGN format, allowing players to rewind and play through past matches.
* **Phase 6: Testing & Deploy** 🧪: Formulate unit and integration tests (Vitest + Jest) and compile deployable builds.

