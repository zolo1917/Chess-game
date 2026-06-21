# Wizard Chess Game - Implementation Plan

## Project Goals

- **MVP**: Playable 2-player real-time game with move sync
- **Auth**: JWT-based login/signup
- **Database**: In-memory for now (games reset on server restart)
- **Features**: Spectator mode, chat, move history/replay, advanced chess rules, game settings
- **Timeline**: 2-3 weeks

---

## Steps

### **PHASE 1: MVP - Playable 2-Player Game (Days 1-4)**

Goal: Two players can connect, move pieces in real-time, and complete a game.

**1.1** Create frontend WebSocket service layer

- Location: `wizard-chess/src/Services/GameService.ts`
- Implement WebSocket client for connecting to `ws://localhost:8080`
- Methods: `connect(playerId)`, `sendMove(move)`, `onMoveReceived(callback)`, `onGameStateChange(callback)`
- Handle connection errors and reconnection logic
- _Dependency_: None (can run in parallel with 1.2)

**1.2** Enhance backend messaging protocol to send structured game state

- Files: `backend/src/messages.ts`, `backend/src/Models/Game.ts`
- Add message types: `GAME_STATE_UPDATE`, `PLAYER_JOINED`, `OPPONENT_READY`, `MOVE_VALIDATED`, `INVALID_MOVE`
- Backend sends full board state + game metadata (whose turn, game ID, player colors) after each move
- Use typed interfaces for all messages (not just ASCII board text)
- _Parallel with 1.1_

**1.3** Integrate GameScene with WebSocket (connect Phaser to real-time sync)

- File: `wizard-chess/src/scenes/GameScene.ts`
- Listen for opponent moves via WebSocket callback
- When opponent move received: validate with chess.js, render piece, send board state
- Add `update()` loop to check for incoming moves
- Show visual indicator whose turn it is (dim/highlight pieces)
- _Depends on 1.1 & 1.2_

**1.4** Wire GameComponent as the game controller

- File: `wizard-chess/src/Components/GameComponent.tsx`
- Remove comment stubs, implement real component
- Hold WebSocket connection, game state (gameId, playerId, playerColor)
- Pass callbacks to GameScene for move validation and sync
- Handle game-over logic (display winner/loser modal)
- _Depends on 1.1 & 1.3_

**1.5** Fix backend move broadcast (send to both players + spectators)

- File: `backend/src/Service/GameManager.ts`
- Currently: sends ASCII board text. Change to: JSON game state + move metadata
- Broadcast to both players AND spectators list (prep for later feature)
- _Parallel with 1.2_

**1.6** Add temporary player ID system for MVP

- File: `backend/src/index.ts` or new file `utils/playerManager.ts`
- Assign UUID to each connecting WebSocket (for now, no auth)
- Send playerId + playerColor (white/black) to client on game start
- Store in game instance
- _Depends on 1.1 & 1.5_

**Verification for Phase 1**:

- [ ] Two players can open `/game` page independently (or in separate browsers)
- [ ] Both connect and are matched (one gets "Waiting...", other joins and sees "Game Started")
- [ ] Player 1 moves piece → Player 2 sees it instantly
- [ ] Player 2 moves piece → Player 1 sees it
- [ ] Invalid moves are rejected with error message
- [ ] Game correctly detects checkmate/stalemate
- [ ] Player can refresh page and rejoin game (temporary, will improve with auth)

---

### **PHASE 2: Authentication & Session Management (Days 5-7)**

Goal: Players log in with email/password, sessions persist across refreshes.

**2.1** Create auth backend endpoints

- New file: `backend/src/Routes/authRoutes.ts`
- Endpoints: `POST /api/auth/register`, `POST /api/auth/login`
- Hashing (bcrypt) + JWT token generation
- Response: `{ token, playerId, playerName }`
- Error handling for duplicate email, invalid credentials
- _Dependency_: None (runs in parallel)

**2.2** Create User model for in-memory player tracking

- New file: `backend/src/Models/User.ts`
- Fields: `id`, `email`, `passwordHash`, `name`, `createdAt`
- In-memory store: `Map<email, User>` in a new UserService
- _Parallel with 2.1_

**2.3** Wire auth endpoints to Express app

- File: `backend/src/index.ts`
- Add `app.use('/api/auth', authRoutes)`
- Mount routes BEFORE listening on port 3000
- _Depends on 2.1_

**2.4** Enhance backend WebSocket to validate JWT on connection

- File: `backend/src/Service/GameManager.ts`
- Extract JWT from WebSocket handshake query/headers
- Validate token, extract playerId + email
- Reject connection if token invalid
- Store authenticated player metadata in GameManager instance
- _Depends on 2.1_

**2.5** Create React Login/Signup UI components

- Files: `wizard-chess/src/Components/UserSessionManagement/Login.tsx`, `wizard-chess/src/Components/UserSessionManagement/Signup.tsx`
- Forms with validation (email format, password strength)
- Call auth endpoints, store JWT in localStorage
- Redirect to `/game` on success
- Show error messages
- _Parallel with 2.1_

**2.6** Create Auth context for React app

- New file: `wizard-chess/src/context/AuthContext.tsx`
- Provider wraps App, exposes: `isLoggedIn`, `playerId`, `token`, `login()`, `logout()`
- Wrap App in AuthProvider in main entry
- _Depends on 2.5_

**2.7** Protect `/game` route with auth guard

- File: `wizard-chess/src/App.tsx`
- Redirect unauthenticated users to `/login`
- Pass token to GameComponent for WebSocket connection
- _Depends on 2.6_

**2.8** Update GameComponent to use auth context

- File: `wizard-chess/src/Components/GameComponent.tsx`
- Extract token from context, pass to WebSocket connection
- On disconnect: offer re-login or return to homepage
- _Depends on 2.6_

**Verification for Phase 2**:

- [ ] Can sign up with new email/password
- [ ] Email validation prevents duplicates
- [ ] Can log in with correct credentials
- [ ] JWT stored in localStorage
- [ ] Unauthenticated user redirected to `/login`
- [ ] Two authenticated players can connect and play
- [ ] Refresh during game: player reconnects with same token
- [ ] Logout clears token and redirects to home

---

### **PHASE 3: Advanced Chess Rules & Game Features (Days 8-10)**

Goal: Proper chess rule handling + game settings + visual polish.

**3.1** Implement castling validation

- Files: `backend/src/Models/Game.ts` (validation), `wizard-chess/src/scenes/GameScene.ts` (UI)
- chess.js already supports castling; ensure no bugs
- Frontend: highlight legal castling moves when king/rook selected
- Backend: validate castling rules (king/rook unmoved, no pieces between, not in check)
- _Dependency_: Phase 1 complete

**3.2** Implement en passant

- Files: `backend/src/Models/Game.ts`, `wizard-chess/src/scenes/GameScene.ts`
- chess.js supports this; add validation in OnMove()
- Frontend: show en passant captures when pawn is in position
- _Parallel with 3.1_

**3.3** Implement pawn promotion UI

- Files: `wizard-chess/src/scenes/GameScene.ts`, new file `Components/PromotionDialog.tsx`
- When pawn reaches last row: show modal with Q/R/B/N choice
- Send promotion choice to backend with move
- Update board after promotion
- _Depends on Phase 1_

**3.4** Add visual indicators for check/checkmate/stalemate

- File: `wizard-chess/src/scenes/GameScene.ts`
- Highlight king in red if in check
- Display "Checkmate!" or "Stalemate!" modal when game ends
- _Parallel with 3.3_

**3.5** Create game settings UI (time controls, variant rules)

- New file: `wizard-chess/src/Components/GameSettings.tsx`
- Options: Classic (standard rules), Blitz (5 min), Rapid (10 min), Bullet (1 min)
- Store in game instance; broadcast to both players
- _Parallel with 3.1-3.4_

**3.6** Add timer/clock display on board

- File: `wizard-chess/src/scenes/GameScene.ts`
- Display remaining time for each player
- Decrement on update loop
- Auto-lose if time expires
- Backend validates time expiry
- _Depends on 3.5_

**Verification for Phase 3**:

- [ ] Castling: king + rook can castle if conditions met
- [ ] En passant: pawn can capture en passant if opponent just moved 2 squares
- [ ] Promotion: pawn reaching last rank shows choice dialog
- [ ] Check: king highlighted when in check
- [ ] Checkmate: game ends, winner announced
- [ ] Stalemate: game ends with draw
- [ ] Game settings apply: timers count down, time loss ends game
- [ ] Advanced rules work across network (both players see same state)

---

### **PHASE 4: Spectator Mode & Real-Time Chat (Days 11-14)**

Goal: Multiple spectators can watch + players can message.

**4.1** Add spectator join endpoint

- File: `backend/src/Service/GameService.ts`
- New method: `joinAsSpectator(playerId, gameId): boolean`
- Add spectator to game's spectators list
- Send full current board state to spectator
- _Dependency_: Phase 2 (auth)

**4.2** Broadcast game updates to spectators

- File: `backend/src/Service/GameManager.ts`
- Modify move broadcast to include spectators
- Spectators receive same game state as players (read-only)
- _Depends on 4.1_

**4.3** Create spectator view UI

- New file: `wizard-chess/src/Pages/SpectatorPage.tsx`
- URL: `/game/:gameId/spectate`
- Display board (read-only), player names, timer, move list
- Connect to WebSocket as spectator
- _Depends on 4.1 & 4.2_

**4.4** Add chat message type to protocol

- File: `backend/src/messages.ts`
- New message type: `CHAT_MESSAGE`
- Structure: `{ type: CHAT_MESSAGE, playerId, playerName, text, timestamp }`
- _Parallel with 4.1_

**4.5** Implement chat backend (store + broadcast)

- File: `backend/src/Service/GameManager.ts`
- Listen for CHAT_MESSAGE events
- Validate (no spam, sanitize text)
- Broadcast to all players + spectators in that game
- _Depends on 4.4_

**4.6** Create chat UI component

- New file: `wizard-chess/src/Components/ChatBox.tsx`
- Input field + message list
- Show player name + message + timestamp
- Auto-scroll to latest message
- _Depends on 4.5_

**4.7** Integrate chat into GameComponent

- File: `wizard-chess/src/Components/GameComponent.tsx`
- Add ChatBox next to board
- Pass WebSocket + gameId to ChatBox
- _Depends on 4.6_

**Verification for Phase 4**:

- [ ] Spectator can join active game via `/game/:gameId/spectate`
- [ ] Spectator sees board + piece updates in real-time
- [ ] Player 1 sends chat message → Player 2 + Spectators see it
- [ ] Chat displays player name, message, timestamp
- [ ] Spectator view is read-only (no piece dragging)
- [ ] Multiple spectators can watch same game

---

### **PHASE 5: Move History & Polish (Days 15-16)**

Goal: Players can review moves + UI refinements.

**5.1** Store move history in Game model

- File: `backend/src/Models/Game.ts`
- Already has `moves` array; ensure it captures: `from`, `to`, `piece`, `color`, `timestamp`
- Format moves as PGN notation (e.g., "e2e4", "Nf3")
- _Dependency_: Phase 1

**5.2** Create move history UI component

- New file: `wizard-chess/src/Components/MoveHistory.tsx`
- Display list of moves in two columns (white/black)
- Click move to highlight it on board
- Show move count + captured pieces
- _Depends on 5.1_

**5.3** Implement move replay (step through moves)

- File: `wizard-chess/src/scenes/GameScene.ts`
- New methods: `replayMove(moveIndex)`, `nextMove()`, `prevMove()`
- Recreate board state at each move
- Animate piece movement for each step
- _Depends on 5.2_

**5.4** Add replay UI controls (prev/next/goto)

- File: `wizard-chess/src/Components/MoveHistory.tsx`
- Buttons: Previous, Next, Go to move #N
- Slider to jump to any move
- Pause replay option
- _Depends on 5.3_

**5.5** UI Polish: Player info panel

- File: `wizard-chess/src/Components/GameComponent.tsx` or new component
- Display: Player names, ratings (placeholder), time remaining
- Show whose turn it is with visual emphasis
- Show captured pieces for each player
- _Parallel with 5.1-5.4_

**5.6** UI Polish: Game end screen

- New file: `wizard-chess/src/Components/GameEndModal.tsx`
- Display: Winner/Loser, reason (checkmate/resignation/timeout)
- Buttons: Analyze game, Play again, Return to lobby
- Show game statistics (moves, duration, etc.)
- _Parallel with 5.5_

**5.7** Refactor GameScene styling (Phaser board colors, piece clarity)

- File: `wizard-chess/src/scenes/GameScene.ts`
- Use better color scheme (match theme.ts dark purple/teal)
- Improve piece visibility (shadows, borders)
- Add board highlights for selected piece + valid moves
- _Parallel with 5.5-5.6_

**Verification for Phase 5**:

- [ ] Move history shows all moves in PGN notation
- [ ] Clicking a move highlights it and shows board state at that point
- [ ] Replay controls work: prev/next/slider/goto move
- [ ] Game end screen shows winner + reason
- [ ] Player info panel shows names, timers, captured pieces
- [ ] Board styling matches theme, pieces are clear

---

### **PHASE 6: Testing & Deployment (Days 17-18)**

Goal: Bug fixes, end-to-end testing, deployment.

**6.1** Backend integration tests

- New file: `backend/tests/gameService.test.ts`
- Test: Game creation, player matching, move validation, game-over detection
- Use Jest + ts-jest
- _Dependency_: All phases complete

**6.2** Frontend integration tests

- New file: `wizard-chess/src/tests/GameScene.test.ts`
- Test: WebSocket message handling, board rendering, drag-drop
- Use React Testing Library + Vitest
- _Parallel with 6.1_

**6.3** End-to-end test (manual + automation)

- Document: Full game flow from login → play → game end → spectate → chat
- Test on multiple browsers (Chrome, Firefox, Safari)
- Test on mobile (if scope allows)
- _Depends on 6.1 & 6.2_

**6.4** Performance testing

- Load test: 10+ concurrent games
- Measure: WebSocket latency, board update speed, memory usage
- Optimize if needed: reduce message payload, batch updates
- _Parallel with 6.3_

**6.5** Create deployment documentation

- New file: `DEPLOY.md`
- Steps to build & run locally
- Environment variables (.env template)
- Docker instructions (if deploying to container)
- Production checklist
- _Parallel with 6.1-6.4_

**6.6** Fix discovered bugs

- Based on test findings, fix issues
- Prioritize: game-breaking > UX > cosmetic
- _Depends on 6.3 & 6.4_

**6.7** Final polishing pass

- Code cleanup: remove console.logs, fix TypeScript warnings
- UI: Ensure consistency across pages
- Accessibility: Keyboard navigation, ARIA labels
- _Parallel with 6.6_

**Verification for Phase 6**:

- [ ] All tests pass (unit + integration + E2E)
- [ ] No console errors in browser
- [ ] Game playable with 2+ concurrent players
- [ ] Performance acceptable (< 100ms move sync latency)
- [ ] Deployment docs complete
- [ ] Can deploy to production (or staging server)

---

## Decisions & Assumptions

1. **JWT stored in localStorage** — Simple for MVP; consider httpOnly cookies for production
2. **In-memory game storage** — Games reset on server restart; acceptable for MVP per your choice
3. **No database for users yet** — Auth users stored in memory; persist to MongoDB in Phase 2+ if needed
4. **Castling/En Passant via chess.js** — Trust library; no custom validation needed
5. **Spectators broadcast same game state** — Simplifies architecture; no lag for spectators
6. **Chat includes spectators** — Allows discussion; mute option can be added later
7. **Move replay reconstructs board** — No separate board-state history; efficient for MVP

---

## Further Considerations

1. **Database decision**: Should we persist completed games + player stats to MongoDB in Phase 2? Or keep fully in-memory for MVP?
   - **Recommendation**: Keep in-memory for Phase 1-5; add MongoDB in Phase 6+ if desired.

2. **Reconnection logic**: If player disconnects mid-game, should they auto-reconnect with same game?
   - **Recommendation**: Yes, use JWT playerId + gameId to re-identify; pending in Phase 2.

3. **Rate limiting**: Should we limit chat messages or move frequency?
   - **Recommendation**: Add basic rate limiting in Phase 5 (1 message/sec, moves validated by turn).
