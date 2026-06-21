import pool from "./db";

export async function getUserIdByUsername(username: string | null | undefined): Promise<number | null> {
  if (!username || username === "Anonymous") return null;
  try {
    const res = await pool.query("SELECT id FROM users WHERE username = $1", [username]);
    if (res.rows.length > 0) {
      return res.rows[0].id;
    }
  } catch (error) {
    console.error(`Error fetching user ID for username ${username}:`, error);
  }
  return null;
}

export async function createGameInDb(
  player1Username: string | null,
  player2Username: string | null,
  mode: string,
  state: string = "active"
): Promise<number | null> {
  try {
    const player1Id = await getUserIdByUsername(player1Username);
    const player2Id = await getUserIdByUsername(player2Username);

    const res = await pool.query(
      `INSERT INTO games (player1_id, player2_id, mode, state)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [player1Id, player2Id, mode, state]
    );

    if (res.rows.length > 0) {
      return res.rows[0].id;
    }
  } catch (error) {
    console.error("Error creating game record in DB:", error);
  }
  return null;
}

export async function finishGameInDb(dbGameId: number | null, state: string) {
  if (!dbGameId) return;
  try {
    await pool.query(
      "UPDATE games SET state = $1, finished_at = NOW() WHERE id = $2",
      [state, dbGameId]
    );
  } catch (error) {
    console.error(`Error finishing game ${dbGameId} in DB:`, error);
  }
}

export async function updateRatings(player1Username: string | null, player2Username: string | null, state: string) {
  try {
    if (state === "player1_won") {
      if (player1Username && player1Username !== "Anonymous") {
        await pool.query("UPDATE users SET rating = rating + 15 WHERE username = $1", [player1Username]);
      }
      if (player2Username && player2Username !== "Anonymous") {
        await pool.query("UPDATE users SET rating = GREATEST(0, rating - 10) WHERE username = $1", [player2Username]);
      }
    } else if (state === "player2_won") {
      if (player2Username && player2Username !== "Anonymous") {
        await pool.query("UPDATE users SET rating = rating + 15 WHERE username = $1", [player2Username]);
      }
      if (player1Username && player1Username !== "Anonymous") {
        await pool.query("UPDATE users SET rating = GREATEST(0, rating - 10) WHERE username = $1", [player1Username]);
      }
    }
  } catch (error) {
    console.error("Error updating player ratings:", error);
  }
}
