import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

const MAUVE = "#8f4e56";
const GOLD = "#c4a35a";
const GOLD_SOFT = "#ead7a5";
const BLUSH = "#f4d4d4";
const PAPER = "#fbf3f0";

const fontFile = (name: string) => readFile(join(process.cwd(), "public/fonts", name));
let fontsPromise: Promise<Buffer[]> | null = null;

async function loadFonts() {
  fontsPromise ??= Promise.all([
    fontFile("GreatVibes-Regular.ttf"),
    fontFile("PlayfairDisplay-SemiBold.ttf"),
    fontFile("Outfit-Medium.ttf"),
  ]);
  const [script, playfair, outfit] = await fontsPromise;
  return [
    { name: "Script", data: script, weight: 400 as const, style: "normal" as const },
    { name: "Playfair", data: playfair, weight: 600 as const, style: "normal" as const },
    { name: "Outfit", data: outfit, weight: 500 as const, style: "normal" as const },
  ];
}

async function toPng(element: React.ReactElement, width: number, height: number) {
  const response = new ImageResponse(element, { width, height, fonts: await loadFonts() });
  return Buffer.from(await response.arrayBuffer());
}

function Heart({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path
        d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 6.9 4.5c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.5 0 5.5 3.5 4.2 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"
        fill={color}
      />
    </svg>
  );
}

function Gift({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6}>
      <rect x="3.5" y="9" width="17" height="11.5" rx="1.5" />
      <rect x="2.5" y="6" width="19" height="3.5" rx="1" />
      <path d="M12 6v14.5" />
      <path d="M12 6c-1.5-3-5-3.5-5-1.3C7 6 9.5 6 12 6zm0 0c1.5-3 5-3.5 5-1.3C17 6 14.5 6 12 6z" />
    </svg>
  );
}

function IconArt({ size }: { size: number }) {
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
        background: MAUVE,
        color: GOLD_SOFT,
        fontFamily: "Playfair",
        fontSize: size * 0.42,
        letterSpacing: -1,
      }}
    >
      DT
    </div>
  );
}

function LogoArt({ scale }: { scale: number }) {
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        alignItems: "center",
        color: GOLD_SOFT,
        fontFamily: "Script",
        fontSize: 36 * scale,
      }}
    >
      Desy Nails
    </div>
  );
}

function StripArt({ stamps, goal, scale }: { stamps: number; goal: number; scale: number }) {
  const perRow = goal <= 6 ? goal : Math.ceil(goal / 2);
  const rows: number[][] = [];
  for (let start = 0; start < goal; start += perRow) {
    rows.push(Array.from({ length: Math.min(perRow, goal - start) }, (_, i) => start + i));
  }
  const dot = Math.min(44, Math.floor(300 / perRow)) * scale;
  const filled = Math.min(stamps, goal);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
        gap: 10 * scale,
        background: `linear-gradient(135deg, ${PAPER} 0%, ${BLUSH} 100%)`,
      }}
    >
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} style={{ display: "flex", gap: 12 * scale }}>
          {row.map((index) => {
            const isFilled = index < filled;
            const isReward = index === goal - 1;
            return (
              <div
                key={index}
                style={{
                  display: "flex",
                  width: dot,
                  height: dot,
                  borderRadius: dot,
                  alignItems: "center",
                  justifyContent: "center",
                  background: isFilled ? MAUVE : "rgba(255,255,255,0.6)",
                  border: `${2 * scale}px solid ${isFilled ? MAUVE : GOLD}`,
                }}
              >
                {isReward ? (
                  <Gift size={dot * 0.55} color={isFilled ? GOLD_SOFT : GOLD} />
                ) : isFilled ? (
                  <Heart size={dot * 0.5} color={GOLD_SOFT} />
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Immagini del pass: icona, logo e strip con i timbri (1x e 3x). */
export async function renderPassImages(stamps: number, goal: number) {
  const [icon, icon2x, icon3x, logo, logo3x, strip, strip3x] = await Promise.all([
    toPng(<IconArt size={29} />, 29, 29),
    toPng(<IconArt size={58} />, 58, 58),
    toPng(<IconArt size={87} />, 87, 87),
    toPng(<LogoArt scale={1} />, 160, 50),
    toPng(<LogoArt scale={3} />, 480, 150),
    toPng(<StripArt stamps={stamps} goal={goal} scale={1} />, 375, 144),
    toPng(<StripArt stamps={stamps} goal={goal} scale={3} />, 1125, 432),
  ]);
  return {
    "icon.png": icon,
    "icon@2x.png": icon2x,
    "icon@3x.png": icon3x,
    "logo.png": logo,
    "logo@3x.png": logo3x,
    "strip.png": strip,
    "strip@3x.png": strip3x,
  };
}
