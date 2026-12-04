import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import {
  BRAND_ICON_FROM,
  BRAND_ICON_INK,
  BRAND_ICON_TO,
} from "@/components/theme/theme-colors";

/** Шрифт-підмножина Unbounded 700 (лише «kyo»), читається один раз на модуль. */
const fontData = readFile(join(process.cwd(), "assets/fonts/unbounded-700-kyo.ttf"));

export async function brandIcon({
  size,
  text,
  fontSize,
  radius,
}: {
  size: number;
  text: string;
  fontSize: number;
  radius: number;
}) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius,
          background: `linear-gradient(135deg, ${BRAND_ICON_FROM}, ${BRAND_ICON_TO})`,
          color: BRAND_ICON_INK,
          fontFamily: "Unbounded",
          fontWeight: 700,
          fontSize,
        }}
      >
        {text}
      </div>
    ),
    {
      width: size,
      height: size,
      fonts: [{ name: "Unbounded", data: await fontData, weight: 700, style: "normal" }],
    },
  );
}
