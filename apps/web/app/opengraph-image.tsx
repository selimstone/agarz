import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "AGARZ — Çok Oyunculu Hücre Arenası";
export const size = { width: 1_200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background:
            "radial-gradient(circle at 83% 20%, #263f67 0, transparent 34%), linear-gradient(135deg, #07111f 0%, #0d1c31 58%, #12243a 100%)",
          color: "#f5f8ff",
          fontFamily: "Arial, sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            color: "#9eb8e5",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.28em",
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 999,
              background: "#78e0b0",
              boxShadow: "0 0 24px #78e0b0",
            }}
          />
          REAL-TIME MULTIPLAYER
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div
            style={{
              fontSize: 112,
              fontWeight: 900,
              letterSpacing: "-0.07em",
              lineHeight: 0.95,
            }}
          >
            AGARZ
          </div>
          <div
            style={{
              maxWidth: 820,
              color: "#d7e3f5",
              fontSize: 34,
              lineHeight: 1.35,
            }}
          >
            Çok oyunculu hücre arenasına katıl. Arkadaşlarınla oyna, klanını kur,
            rekabete gir.
          </div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #ffffff2c",
            paddingTop: 22,
            color: "#9eb0c8",
            fontSize: 18,
            letterSpacing: "0.08em",
          }}
        >
          <span>FFA · FRIENDS · CLANS · TOURNAMENTS</span>
          <span>agarz</span>
        </div>
        <div
          style={{
            position: "absolute",
            right: 85,
            top: 185,
            width: 210,
            height: 210,
            borderRadius: 999,
            background: "linear-gradient(145deg, #8b9ffb, #526cbe)",
            boxShadow: "0 0 90px #6586d477",
            opacity: 0.22,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 270,
            top: 285,
            width: 92,
            height: 92,
            borderRadius: 999,
            background: "linear-gradient(145deg, #8ce4b6, #479c7b)",
            boxShadow: "0 0 55px #78e0b0aa",
            opacity: 0.65,
          }}
        />
      </div>
    ),
    { ...size },
  );
}
