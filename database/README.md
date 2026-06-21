# Wizard Chess Database Schema

This directory contains the database design and initialization scripts for the Wizard Chess game backend. The schema is optimized for PostgreSQL and includes initial mock data for testing.

## Files

- [schema.sql](file:///Users/adwaithvenkatesh/Documents/Personal%20Git/30%20Day%20Projects%20challenge/2-d%20-%20wizard%20chess%20game/database/schema.sql): DDL schema definition and mock data seeds.

---

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS {
        int id PK
        varchar username UK
        varchar email UK
        varchar password_hash
        int rating
        boolean online_status
        timestamp created_at
    }
    GAMES {
        int id PK
        int player1_id FK "users.id"
        int player2_id FK "users.id"
        varchar mode
        varchar state
        timestamp created_at
        timestamp finished_at
    }
    MOVES {
        int id PK
        int game_id FK "games.id (ON DELETE CASCADE)"
        int move_number
        int player_id FK "users.id"
        varchar piece
        varchar from_square
        varchar to_square
        varchar san
        timestamp created_at
    }
    FRIENDS {
        int id PK
        int user_id FK "users.id (ON DELETE CASCADE)"
        int friend_id FK "users.id (ON DELETE CASCADE)"
        varchar status
        timestamp created_at
    }

    USERS ||--o{ GAMES : "plays as player1"
    USERS ||--o{ GAMES : "plays as player2"
    USERS ||--o{ MOVES : "makes"
    USERS ||--o{ FRIENDS : "initiates friendship"
    GAMES ||--|{ MOVES : "records"
```

---

## Database Schemas & Table Definitions

### 1. `users`
Stores player account credentials, rating info, and online status.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Unique identifier for each player |
| `username` | `VARCHAR(100)` | `UNIQUE`, `NOT NULL` | Unique public identifier/handle |
| `email` | `VARCHAR(255)` | `UNIQUE`, `NOT NULL` | Unique user email address |
| `password_hash`| `VARCHAR(255)` | `NOT NULL` | Securely hashed password |
| `rating` | `INT` | `DEFAULT 1000`, `NOT NULL` | Skill rating (e.g. ELO) |
| `online_status`| `BOOLEAN` | `DEFAULT false`, `NOT NULL` | True if the player is currently online |
| `created_at` | `TIMESTAMP` | `DEFAULT NOW()`, `NOT NULL` | Account registration timestamp |

**Indexes:**
- `idx_users_username` (B-Tree) on `username` (High frequency query filter)

---

### 2. `games`
Represents a chess match between two players.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Unique match identifier |
| `player1_id` | `INT` | `REFERENCES users(id) ON DELETE SET NULL` | ID of the first player (White or Host) |
| `player2_id` | `INT` | `REFERENCES users(id) ON DELETE SET NULL` | ID of the second player (Black or Guest) |
| `mode` | `VARCHAR(50)` | `NOT NULL` | Game type (e.g., `'ranked'`, `'casual'`, `'ai'`) |
| `state` | `VARCHAR(50)` | `NOT NULL` | Match status (e.g., `'playing'`, `'player1_won'`, `'draw'`) |
| `created_at` | `TIMESTAMP` | `DEFAULT NOW()`, `NOT NULL` | Game start timestamp |
| `finished_at` | `TIMESTAMP` | `NULLABLE` | Game conclusion timestamp |

**Indexes:**
- `idx_games_state` (B-Tree) on `state` (High frequency query filter for active/finished games)

---

### 3. `moves`
Tracks the sequential list of moves made during a game.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Unique move identifier |
| `game_id` | `INT` | `REFERENCES games(id) ON DELETE CASCADE`, `NOT NULL` | The match this move belongs to |
| `move_number` | `INT` | `NOT NULL` | Sequential turn counter |
| `player_id` | `INT` | `REFERENCES users(id) ON DELETE SET NULL` | Player who made the move |
| `piece` | `VARCHAR(50)` | `NOT NULL` | Chess piece moved (e.g., `'pawn'`, `'knight'`) |
| `from_square` | `VARCHAR(10)` | `NOT NULL` | Board coordinate start (e.g., `'e2'`) |
| `to_square` | `VARCHAR(10)` | `NOT NULL` | Board coordinate end (e.g., `'e4'`) |
| `san` | `VARCHAR(20)` | `NOT NULL` | Standard Algebraic Notation (e.g., `'Nf3'`, `'O-O'`) |
| `created_at` | `TIMESTAMP` | `DEFAULT NOW()`, `NOT NULL` | Timestamp when the move was registered |

**Indexes:**
- `idx_moves_game_id` (B-Tree) on `game_id` (High frequency lookup for rebuilding game state)

---

### 4. `friends`
Manages relationships/friendship requests between users.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Unique relation record identifier |
| `user_id` | `INT` | `REFERENCES users(id) ON DELETE CASCADE`, `NOT NULL` | User initiating/receiving the relation |
| `friend_id` | `INT` | `REFERENCES users(id) ON DELETE CASCADE`, `NOT NULL` | Connected user |
| `status` | `VARCHAR(50)` | `NOT NULL` | Relationship status (e.g., `'pending'`, `'accepted'`, `'blocked'`) |
| `created_at` | `TIMESTAMP` | `DEFAULT NOW()`, `NOT NULL` | Timestamp friendship was requested |

**Constraints:**
- `unique_friendship`: `UNIQUE (user_id, friend_id)` (Ensures duplicate rows do not exist)

**Indexes:**
- `idx_friends_user_id` (B-Tree) on `user_id` (High frequency lookup for user's friends list)

---

## Instructions to Initialize the Schema

### Prerequisites
1. Install **PostgreSQL** locally or run it via Docker.
2. Have `psql` (the command-line interface tool) installed.

### Option 1: Local Postgres Instance
1. Connect to your PostgreSQL server and create the database:
   ```bash
   createdb wizard_chess
   ```
2. Execute the schema script:
   ```bash
   psql -d wizard_chess -f database/schema.sql
   ```

### Option 2: Docker Environment
1. Spin up a new PostgreSQL container:
   ```bash
   docker run --name wizard-chess-db \
     -e POSTGRES_DB=wizard_chess \
     -e POSTGRES_PASSWORD=postgres \
     -p 5432:5432 -d postgres
   ```
2. Execute the schema script inside the container:
   ```bash
   docker exec -i wizard-chess-db psql -U postgres -d wizard_chess < database/schema.sql
   ```

### Verification
You can verify the database setup and mock data by querying the database:
```bash
psql -d wizard_chess -c "SELECT * FROM users;"
```
