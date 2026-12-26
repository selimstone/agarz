"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Team = {
  teamId: string;
  code: string;
  expiresAt: string;
  memberCount: number;
  isLeader: boolean;
  createdByUserId: string;
  members: { userId: string; publicName: string; joinedAt: string }[];
};

export default function TeamsClient() {
  const [team, setTeam] = useState<Team | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Team bilgisi yükleniyor...");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/teams", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Team bilgisi alınamadı.");
      setTeam(data.team ?? null);
      setMessage(data.team ? "" : "Henüz bir Team üyesi değilsin.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Team bilgisi alınamadı.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function mutate(url: string, payload?: unknown) {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        ...(payload === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Team işlemi başarısız.");
      await refresh();
      setMessage("Team işlemi tamamlandı.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Team işlemi başarısız.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate("/api/teams/join", { code });
    setCode("");
  }

  return (
    <main className="clan-shell">
      <header className="clan-topbar">
        <Link href="/" className="agarz-logo">
          <span>A</span>
          <strong>AGARZ</strong>
          <small>TEAMS</small>
        </Link>
        <nav>
          <Link href="/play">Arena</Link>
          <Link href="/clans">Clans</Link>
          <Link href="/leaderboard">Hall of Fame</Link>
          <Link href="/profile">Profile</Link>
        </nav>
      </header>
      <section className="clan-hero">
        <p className="market-kicker">TEMPORARY SQUAD · 12 HOUR CODE</p>
        <h1>Team up</h1>
        <p>
          Create a temporary team or join your friends with a six-character
          code.
        </p>
      </section>
      {message && (
        <p className="clan-message" role="status">
          {message}
          {message.includes("giriş") && (
            <Link href="/account">Giriş yap →</Link>
          )}
        </p>
      )}
      <section className="team-page-panel">
        {team ? (
          <>
            <div className="team-page-code">
              <small>YOUR TEAM CODE</small>
              <strong>{team.code}</strong>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(team.code);
                  setMessage("Team code copied.");
                }}
              >
                COPY CODE
              </button>
            </div>
            <div className="team-page-meta">
              <span>{team.memberCount}/8 members</span>
              <span>
                Expires {new Date(team.expiresAt).toLocaleString("tr-TR")}
              </span>
            </div>
            <h2>Team members</h2>
            <div className="team-page-members">
              {team.members?.map((member) => (
                <article key={member.userId}>
                  <span className="team-member-dot" />
                  <strong>{member.publicName}</strong>
                  <small>
                    {member.userId === team.createdByUserId
                      ? "Leader"
                      : "Member"}
                  </small>
                </article>
              ))}
            </div>
            <p className="team-page-note">
              Team members appear yellow in the arena minimap and cell outlines.
              Clan friends appear dark blue.
            </p>
            <div className="team-page-actions">
              <Link href="/play">Enter arena</Link>
              <button
                type="button"
                onClick={() => void mutate("/api/teams/leave")}
                disabled={busy}
              >
                Leave team
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="team-page-actions team-page-create">
              <button
                type="button"
                onClick={() => void mutate("/api/teams", {})}
                disabled={busy}
              >
                {busy ? "Creating..." : "CREATE A TEAM"}
              </button>
            </div>
            <div className="team-page-or">OR JOIN AN EXISTING TEAM</div>
            <form className="team-page-join" onSubmit={join}>
              <label htmlFor="team-code">Team code</label>
              <input
                id="team-code"
                value={code}
                onChange={(event) =>
                  setCode(
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-HJ-NP-Z2-9]/g, "")
                      .slice(0, 6),
                  )
                }
                placeholder="ABC234"
                maxLength={6}
              />
              <button type="submit" disabled={busy || code.length !== 6}>
                JOIN TEAM
              </button>
            </form>
            <p className="team-page-note">
              A Team code remains valid for 12 hours and supports up to 8
              players. A player can belong to only one active Team at a time.
            </p>
          </>
        )}
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Independent temporary Team system
      </footer>
    </main>
  );
}
