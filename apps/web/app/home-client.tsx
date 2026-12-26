"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function HomePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [room, setRoom] = useState("ffa-1");
  const [mode, setMode] = useState<"player" | "observer">("player");
  const [teamCode, setTeamCode] = useState("");

  function launch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams({ room, mode });
    if (name.trim()) params.set("name", name.trim().slice(0, 24));
    if (teamCode.trim()) params.set("team", teamCode.trim().toUpperCase());
    router.push("/play?" + params.toString());
  }

  return (
    <main className="agarz-home">
      <header className="agarz-home-header">
        <Link href="/" className="agarz-logo">
          <span>A</span>
          <strong>AGARZ</strong>
          <small>REPLICA</small>
        </Link>
        <nav>
          <Link href="/leaderboard">Hall of Fame</Link>
          <Link href="/clans">Best Clans</Link>
          <Link href="/teams">Teams</Link>
          <Link href="/market">Gold / Skins</Link>
          <Link href="/tournaments">Tournaments</Link>
          <Link href="/replays">Replay</Link>
          <Link href="/profile">Profile</Link>
        </nav>
        <Link className="agarz-home-login" href="/account">
          LOGIN / REGISTER
        </Link>
      </header>

      <section className="agarz-home-hero">
        <p className="agarz-home-kicker">REAL-TIME MULTIPLAYER CELL ARENA</p>
        <h1>Grow. Split. Survive.</h1>
        <p>
          Enter the arena, team up with your friends and climb the global
          rankings.
        </p>
        <form className="agarz-home-play" onSubmit={launch}>
          <div className="agarz-home-form-head">
            <strong>PLAY AGARZ</strong>
            <span>SELECT YOUR ROOM</span>
          </div>
          <label htmlFor="home-player-name">Player name</label>
          <input
            id="home-player-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={24}
            placeholder="Enter your nickname"
          />
          <label>Game room</label>
          <div className="agarz-room-grid">
            {["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"].map(
              (value, index) => (
                <button
                  key={value}
                  type="button"
                  className={room === value ? "selected" : ""}
                  onClick={() => setRoom(value)}
                >
                  <strong>{index + 1}</strong>
                  <span>{value.toUpperCase()}</span>
                </button>
              ),
            )}
          </div>
          <label>Game mode</label>
          <div className="agarz-home-mode">
            <button
              type="button"
              className={mode === "player" ? "active" : ""}
              onClick={() => setMode("player")}
            >
              PLAY
            </button>
            <button
              type="button"
              className={mode === "observer" ? "active" : ""}
              onClick={() => setMode("observer")}
            >
              OBSERVER
            </button>
            <Link href="/replays">REPLAY</Link>
          </div>
          <label htmlFor="home-team-code">
            Team code <small>(optional)</small>
          </label>
          <input
            id="home-team-code"
            value={teamCode}
            onChange={(event) =>
              setTeamCode(
                event.target.value
                  .toUpperCase()
                  .replace(/[^A-HJ-NP-Z2-9]/g, "")
                  .slice(0, 6),
              )
            }
            placeholder="6 CHARACTER CODE"
            maxLength={6}
          />
          <button className="agarz-home-play-button" type="submit">
            {mode === "player" ? "PLAY NOW" : "WATCH ARENA"}
          </button>
          <p className="agarz-home-note">
            A signed-in account is required for Teams, Gold, and player history.
          </p>
        </form>
      </section>

      <section className="agarz-home-features">
        <Link href="/leaderboard">
          <small>HALL OF FAME</small>
          <strong>Best Players</strong>
          <span>Global rankings and records ↗</span>
        </Link>
        <Link href="/clans">
          <small>COMMUNITY</small>
          <strong>Best Clans</strong>
          <span>Find your clan and team up ↗</span>
        </Link>
        <Link href="/market">
          <small>GOLD ECONOMY</small>
          <strong>Skin Market</strong>
          <span>Buy, sell and equip skins ↗</span>
        </Link>
        <Link href="/tournaments">
          <small>COMPETITION</small>
          <strong>Tournaments</strong>
          <span>Join a single-elimination event ↗</span>
        </Link>
      </section>

      <section className="agarz-home-help">
        <div>
          <small>HOW TO PLAY</small>
          <h2>Simple controls. Strategic moves.</h2>
          <p>
            Move with your mouse, split to catch opponents and eject mass to
            interact with the arena.
          </p>
        </div>
        <div className="agarz-home-controls">
          <span>
            <kbd>SPACE</kbd> Split cells
          </span>
          <span>
            <kbd>W</kbd> Eject once
          </span>
          <span>
            <kbd>E</kbd> Continuous eject
          </span>
          <span>
            <kbd>R</kbd> Rapid eject
          </span>
          <span>
            <kbd>A / S</kbd> Spend Gold for mass
          </span>
          <span>
            <kbd>1 / Q / 2</kbd> Observer targets
          </span>
        </div>
      </section>
      <footer className="agarz-home-footer">
        <span>© 2026 AGARZ REPLICA</span>
        <span>
          Independent multiplayer project · Not affiliated with AgarZ.com
        </span>
        <Link href="/account">Player account</Link>
      </footer>
    </main>
  );
}
