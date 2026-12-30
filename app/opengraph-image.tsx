import { ImageResponse } from "next/og";

export const alt = "CS Path — Know what to study today.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAF7F2",
          color: "#14213D",
          padding: "72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              backgroundColor: "#3D3BF3",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#FFFFFF",
              fontSize: "26px",
              fontWeight: 700,
            }}
          >
            CS
          </div>
          <div style={{ fontSize: "34px", fontWeight: 700 }}>CS Path</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "74px",
              fontWeight: 700,
              lineHeight: 1.05,
              letterSpacing: "-0.03em",
              maxWidth: "900px",
            }}
          >
            Know what to study today.
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#4B576D",
              maxWidth: "820px",
              lineHeight: 1.35,
            }}
          >
            A calm study planner preview for CSEET, Executive, and Professional
            students.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "22px",
            color: "#4B576D",
          }}
        >
          <span>Independent student project · Not affiliated with ICSI</span>
          <span
            style={{
              padding: "10px 22px",
              borderRadius: "999px",
              backgroundColor: "#FFF4D6",
              color: "#8C5C00",
              fontWeight: 600,
            }}
          >
            Public Preview
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
