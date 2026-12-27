"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "@/lib/localized-link";

type TournamentSummary = {
  id: string;
  name: string;
  description: string;
  status: "registration" | "running" | "completed" | "cancelled";
  capacity: number;
  entrantCount: number;
  startsAt: string | null;
  endedAt: string | null;
};
type Entrant = {
  userId: string;
  seed: number | null;
  playerName: string;
  joinedAt: string;
};
type TournamentGame = {
  id: string;
  roomId: string | null;
  matchId: string | null;
  roundNumber: number;
  matchNumber: number;
  playerOneUserId: string | null;
  playerTwoUserId: string | null;
  winnerUserId: string | null;
  status: "pending" | "completed";
  playerOneName: string | null;
  playerTwoName: string | null;
  winnerName: string | null;
};
type Detail = {
  tournament: TournamentSummary;
  entrants: Entrant[];
  games: TournamentGame[];
};

export default function TournamentClient() {
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [canRecord, setCanRecord] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [capacity, setCapacity] = useState("8");
  const [winners, setWinners] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Turnuvalar yükleniyor...");

  const refreshCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [listResponse, adminResponse, sessionResponse] = await Promise.all([
        fetch("/api/tournaments", { cache: "no-store" }),
        fetch("/api/admin/overview", { cache: "no-store" }),
        fetch("/api/auth/me", { cache: "no-store" }),
      ]);
      const listData = await listResponse.json().catch(() => null);
      if (!listResponse.ok)
        throw new Error(listData?.error ?? "Turnuvalar alınamadı.");
      setTournaments(listData.tournaments ?? []);
      if (sessionResponse.ok) {
        const sessionData = await sessionResponse.json().catch(() => null);
        setCurrentUserId(sessionData?.user?.id ?? null);
      } else {
        setCurrentUserId(null);
      }
      if (adminResponse.ok) {
        const adminData = await adminResponse.json().catch(() => null);
        const roles: string[] = adminData?.roles ?? [];
        setCanManage(
          roles.includes("owner") || roles.includes("administrator"),
        );
        setCanRecord(
          roles.some((role) =>
            ["owner", "administrator", "moderator"].includes(role),
          ),
        );
      } else {
        setCanManage(false);
        setCanRecord(false);
      }
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Turnuvalar yüklenemedi.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshDetail = useCallback(async (id: string) => {
    const response = await fetch(`/api/tournaments/${id}`, {
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(data?.error ?? "Turnuva ayrıntısı alınamadı.");
    setSelected(data);
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  async function createTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, capacity: Number(capacity) }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Turnuva oluşturulamadı.");
      setName("");
      setDescription("");
      setMessage("Turnuva oluşturuldu ve kayıtlar açıldı.");
      await refreshCatalog();
      await refreshDetail(data.tournament.id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Turnuva oluşturulamadı.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function joinTournament(id: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/tournaments/${id}/join`, {
        method: "POST",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Turnuvaya kayıt yapılamadı.");
      setMessage("Turnuva kaydın alındı.");
      await refreshCatalog();
      await refreshDetail(id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Turnuvaya kayıt yapılamadı.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function startTournament(id: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/tournaments/${id}/start`, {
        method: "POST",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Turnuva başlatılamadı.");
      setMessage(
        `Turnuva başladı: ${data.entrantCount} katılımcı, ${data.firstRoundMatches} ilk tur maçı.`,
      );
      await refreshCatalog();
      await refreshDetail(id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Turnuva başlatılamadı.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveWinner(game: TournamentGame) {
    const winnerUserId = winners[game.id];
    if (!winnerUserId) return;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/admin/tournaments/${selected?.tournament.id}/games/${game.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            winnerUserId,
            reason: "Yetkili tarafından turnuva maç sonucu kaydedildi.",
          }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error ?? "Maç sonucu kaydedilemedi.");
      setMessage(
        data.championUserId
          ? "Turnuva tamamlandı; şampiyon belirlendi."
          : data.advanced
            ? "Tur tamamlandı, sonraki tur oluşturuldu."
            : "Maç sonucu kaydedildi.",
      );
      await refreshCatalog();
      if (selected) await refreshDetail(selected.tournament.id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Maç sonucu kaydedilemedi.",
      );
    } finally {
      setBusy(false);
    }
  }

  const selectedId = selected?.tournament.id;
  const rounds = selected
    ? [...new Set(selected.games.map((game) => game.roundNumber))]
    : [];
  const statusText = (status: string) =>
    status === "registration"
      ? "Kayıt açık"
      : status === "running"
        ? "Devam ediyor"
        : status === "completed"
          ? "Tamamlandı"
          : "İptal edildi";

  return (
    <main className="records-shell">
      <header className="records-topbar">
        <Link href="/" className="market-brand">
          <span>A</span> AGARZ <small>TOURNAMENTS</small>
        </Link>
        <nav>
          <Link href="/">Arena</Link>
          <Link href="/bestplayers">Sıralama</Link>
          <Link href="/profile#clan-management">Teams</Link>
          <Link href="/replays">Replay</Link>
        </nav>
      </header>
      <section className="records-hero">
        <p className="market-kicker">COMPETE · CLIMB · WIN</p>
        <h1>Turnuvalar</h1>
        <p>Topluluğa katıl, tek eleme bracket'ında ilerle ve şampiyon ol.</p>
      </section>
      {message && (
        <p className="records-empty" role="status">
          {message}
        </p>
      )}
      {canManage && (
        <form className="tournament-create" onSubmit={createTournament}>
          <div>
            <h2>Yeni turnuva oluştur</h2>
            <p>Yalnızca Owner ve Administrator turnuva açabilir.</p>
          </div>
          <label>
            Turnuva adı
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={3}
              maxLength={80}
              required
            />
          </label>
          <label>
            Kontenjan
            <select
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
            >
              <option value="4">4 oyuncu</option>
              <option value="8">8 oyuncu</option>
              <option value="16">16 oyuncu</option>
              <option value="32">32 oyuncu</option>
              <option value="64">64 oyuncu</option>
            </select>
          </label>
          <label>
            Açıklama
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={1000}
              rows={2}
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Kaydediliyor..." : "Turnuva oluştur"}
          </button>
        </form>
      )}
      <section className="tournament-layout">
        <aside className="tournament-list">
          <div className="tournament-list-heading">
            <h2>Etkinlikler</h2>
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshCatalog()}
            >
              Yenile
            </button>
          </div>
          {tournaments.map((item) => (
            <button
              type="button"
              key={item.id}
              className={
                selectedId === item.id
                  ? "tournament-card active"
                  : "tournament-card"
              }
              onClick={() => void refreshDetail(item.id)}
            >
              <span>
                <strong>{item.name}</strong>
                <small>{statusText(item.status)}</small>
              </span>
              <b>
                {item.entrantCount}/{item.capacity}
              </b>
            </button>
          ))}
          {!loading && !tournaments.length && (
            <p className="records-empty">Henüz turnuva açılmamış.</p>
          )}
        </aside>
        <section className="tournament-detail">
          {selected ? (
            <>
              <div className="tournament-detail-heading">
                <div>
                  <small>
                    {statusText(selected.tournament.status)} ·{" "}
                    {selected.tournament.entrantCount}/
                    {selected.tournament.capacity} KATILIMCI
                  </small>
                  <h2>{selected.tournament.name}</h2>
                  <p>{selected.tournament.description}</p>
                </div>
                {selected.tournament.status === "registration" && (
                  <button
                    type="button"
                    onClick={() => void joinTournament(selected.tournament.id)}
                    disabled={
                      busy ||
                      selected.tournament.entrantCount >=
                        selected.tournament.capacity
                    }
                  >
                    Turnuvaya katıl
                  </button>
                )}
                {canManage && selected.tournament.status === "registration" && (
                  <button
                    type="button"
                    onClick={() => void startTournament(selected.tournament.id)}
                    disabled={busy}
                  >
                    Bracket oluştur ve başlat
                  </button>
                )}
              </div>
              <div className="tournament-columns">
                <div>
                  <h3>Katılımcılar</h3>
                  {selected.entrants.map((entrant) => (
                    <div className="tournament-entrant" key={entrant.userId}>
                      <b>{entrant.seed ?? "—"}</b>
                      <span>{entrant.playerName}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <h3>Eleme tablosu</h3>
                  {rounds.length ? (
                    rounds.map((round) => (
                      <section className="tournament-round" key={round}>
                        <h4>{round}. Tur</h4>
                        {selected.games
                          .filter((game) => game.roundNumber === round)
                          .map((game) => (
                            <article className="tournament-game" key={game.id}>
                              <div>
                                <span>{game.playerOneName ?? "Oyuncu 1"}</span>
                                <b>
                                  {game.winnerUserId === game.playerOneUserId
                                    ? "Kazandı"
                                    : ""}
                                </b>
                              </div>
                              <div>
                                <span>{game.playerTwoName ?? "Oyuncu 2"}</span>
                                <b>
                                  {game.winnerUserId === game.playerTwoUserId
                                    ? "Kazandı"
                                    : ""}
                                </b>
                              </div>
                              {game.status === "pending" &&
                                game.roomId &&
                                currentUserId &&
                                (game.playerOneUserId === currentUserId ||
                                  game.playerTwoUserId === currentUserId) && (
                                  <Link
                                    className="tournament-join-game"
                                    href={`/?room=ffa-1&tournamentGameId=${game.id}&mode=player`}
                                  >
                                    Enter your match ↗
                                  </Link>
                                )}
                              {game.status === "pending" &&
                                game.roomId &&
                                currentUserId &&
                                game.playerOneUserId !== currentUserId &&
                                game.playerTwoUserId !== currentUserId && (
                                  <Link
                                    className="tournament-observe-game"
                                    href={`/?room=ffa-1&tournamentGameId=${game.id}&mode=observer`}
                                  >
                                    Watch match ↗
                                  </Link>
                                )}
                              {game.status === "pending" && canRecord && (
                                <div className="tournament-result">
                                  <select
                                    aria-label="Maç kazananı"
                                    value={winners[game.id] ?? ""}
                                    onChange={(event) =>
                                      setWinners((current) => ({
                                        ...current,
                                        [game.id]: event.target.value,
                                      }))
                                    }
                                  >
                                    <option value="">Kazananı seç</option>
                                    {game.playerOneUserId && (
                                      <option value={game.playerOneUserId}>
                                        {game.playerOneName}
                                      </option>
                                    )}
                                    {game.playerTwoUserId && (
                                      <option value={game.playerTwoUserId}>
                                        {game.playerTwoName}
                                      </option>
                                    )}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => void saveWinner(game)}
                                    disabled={busy || !winners[game.id]}
                                  >
                                    Sonucu kaydet
                                  </button>
                                </div>
                              )}
                            </article>
                          ))}
                      </section>
                    ))
                  ) : (
                    <p className="records-empty">
                      Turnuva başlayınca eşleşmeler burada oluşur.
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="replay-empty">
              <span>♜</span>
              <h2>Bir turnuva seç</h2>
              <p>
                Soldaki listeden kayıtları, katılımcıları ve bracket tablosunu
                görüntüle.
              </p>
            </div>
          )}
        </section>
      </section>
      <footer className="market-footer">
        AGARZ REPLICA · Tek eleme turnuva sistemi · Katılımcı maçları özel
        odalarda oynanır; maç bitince oyun sunucusu kazananı belirler.
      </footer>
    </main>
  );
}
