export default function AdminUnavailablePage() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#080d16", color: "#edf4ff", fontFamily: "sans-serif", padding: 24 }}>
      <section style={{ maxWidth: 520, border: "1px solid #26364c", borderRadius: 16, padding: 28, background: "#101a2a" }}>
        <p style={{ color: "#78a6ff", fontSize: 12, letterSpacing: 2 }}>AGARZ REPLICA · ADMIN</p>
        <h1>Yönetim paneli henüz etkin değil</h1>
        <p style={{ color: "#91a0b7", lineHeight: 1.7 }}>Kimlik doğrulama, rol denetimi ve denetim kayıtları tamamlanmadan yönetim işlemleri açılmayacaktır.</p>
        <a href="/" style={{ color: "#78a6ff" }}>← Ana sayfaya dön</a>
      </section>
    </main>
  );
}
