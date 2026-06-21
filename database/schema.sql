-- PostgreSQL Database Schema for Wizard Chess

-- Drop tables if they exist (for easy re-initialization)
DROP TABLE IF EXISTS friends CASCADE;
DROP TABLE IF EXISTS moves CASCADE;
DROP TABLE IF EXISTS games CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1. Users Table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rating INT DEFAULT 1000 NOT NULL,
    online_status BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- 2. Games Table
CREATE TABLE games (
    id SERIAL PRIMARY KEY,
    player1_id INT REFERENCES users(id) ON DELETE SET NULL,
    player2_id INT REFERENCES users(id) ON DELETE SET NULL,
    mode VARCHAR(50) NOT NULL,
    state VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL,
    finished_at TIMESTAMP
);

-- 3. Moves Table
CREATE TABLE moves (
    id SERIAL PRIMARY KEY,
    game_id INT REFERENCES games(id) ON DELETE CASCADE NOT NULL,
    move_number INT NOT NULL,
    player_id INT REFERENCES users(id) ON DELETE SET NULL,
    piece VARCHAR(50) NOT NULL,
    from_square VARCHAR(10) NOT NULL,
    to_square VARCHAR(10) NOT NULL,
    san VARCHAR(20) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- 4. Friends Table
CREATE TABLE friends (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    friend_id INT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    status VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL,
    CONSTRAINT unique_friendship UNIQUE (user_id, friend_id)
);

-- High-frequency indexes for performance tuning
CREATE INDEX idx_users_username ON users (username);
CREATE INDEX idx_games_state ON games (state);
CREATE INDEX idx_moves_game_id ON moves (game_id);
CREATE INDEX idx_friends_user_id ON friends (user_id);

-- Mock Data Seed
INSERT INTO users (username, email, password_hash, rating, online_status) VALUES
('harry_potter', 'harry@hogwarts.edu', '$2b$12$K3/qYp9c4pDbg/zQjVb6e.78Nspk2L4NlX/sRzN8zS57O1eT4W1b6', 1250, true),
('ron_weasley', 'ron@hogwarts.edu', '$2b$12$Z3x5Y6u7I8o9P0a1S2d3f4g5h6j7k8l9zXyCvB/mN.oPqRsTuVwXy', 1400, true),
('hermione_granger', 'hermione@hogwarts.edu', '$2b$12$A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6QrStUvWxYz0123456789', 1600, false),
('draco_malfoy', 'draco@hogwarts.edu', '$2b$12$D1r2a3c4o5M6a7l8f9o0y1P2a3s4s5h6o7r8t9h0e1b2e3a4s5t6', 1100, false),
('albus_dumbledore', 'albus@hogwarts.edu', '$2b$12$A1l2b3u4s5D6u7m8b9l0e1d2o3r4e5S6e7c8r9e1t2P3a4s5s6w7', 2200, false);

-- Seed games
INSERT INTO games (player1_id, player2_id, mode, state, created_at, finished_at) VALUES
(1, 2, 'ranked', 'player2_won', NOW() - INTERVAL '1 day', NOW() - INTERVAL '23 hours'),
(2, 3, 'casual', 'playing', NOW() - INTERVAL '10 minutes', NULL),
(1, 4, 'ranked', 'playing', NOW() - INTERVAL '5 minutes', NULL),
(3, 5, 'ranked', 'player2_won', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day 22 hours');

-- Seed moves for the first game (Harry vs Ron, Ron wins)
INSERT INTO moves (game_id, move_number, player_id, piece, from_square, to_square, san) VALUES
(1, 1, 1, 'pawn', 'e2', 'e4', 'e4'),
(1, 1, 2, 'pawn', 'e7', 'e5', 'e5'),
(1, 2, 1, 'knight', 'g1', 'f3', 'Nf3'),
(1, 2, 2, 'knight', 'b8', 'c6', 'Nc6'),
(1, 3, 1, 'bishop', 'f1', 'c4', 'Bc4'),
(1, 3, 2, 'knight', 'g8', 'f6', 'Nf6'),
(1, 4, 1, 'knight', 'f3', 'g5', 'Ng5'),
(1, 4, 2, 'pawn', 'd7', 'd5', 'd5'),
(1, 5, 1, 'pawn', 'e4', 'd5', 'exd5'),
(1, 5, 2, 'knight', 'c6', 'a5', 'Na5'),
(1, 6, 1, 'bishop', 'c4', 'b5', 'Bb5+'),
(1, 6, 2, 'pawn', 'c7', 'c6', 'c6'),
(1, 7, 1, 'pawn', 'd5', 'c6', 'dxc6'),
(1, 7, 2, 'pawn', 'b7', 'c6', 'bxc6'),
(1, 8, 1, 'bishop', 'b5', 'e2', 'Be2');

-- Seed friendship data
INSERT INTO friends (user_id, friend_id, status) VALUES
(1, 2, 'accepted'),
(1, 3, 'accepted'),
(2, 3, 'accepted'),
(4, 1, 'pending');
