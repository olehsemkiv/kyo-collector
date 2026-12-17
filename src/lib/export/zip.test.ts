import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync, type UnzipFileInfo } from "fflate";
import { createZip } from "./zip";

describe("createZip", () => {
  it("архів розпаковується назад: імена й вміст збігаються", async () => {
    const photo = new Uint8Array([1, 2, 3, 4, 5]);
    const zip = await createZip(
      { "data/catalog.json": '{"назва":"예지"}', "README.txt": "Привіт" },
      { "photos/cards/ITZY/Інше/예지 - x.webp": photo },
    );
    const out = unzipSync(zip);
    expect(Object.keys(out).sort()).toEqual(["README.txt", "data/catalog.json", "photos/cards/ITZY/Інше/예지 - x.webp"]);
    expect(strFromU8(out["data/catalog.json"]!)).toBe('{"назва":"예지"}');
    expect(strFromU8(out["README.txt"]!)).toBe("Привіт");
    expect(Array.from(out["photos/cards/ITZY/Інше/예지 - x.webp"]!)).toEqual([1, 2, 3, 4, 5]);
  });

  it("фото зберігаються без стиснення (level 0), текст стискається", async () => {
    const zip = await createZip({ "a.txt": "a".repeat(5000) }, { "p.webp": new Uint8Array(5000).fill(7) });
    const methods: Record<string, number> = {};
    unzipSync(zip, {
      filter: (f: UnzipFileInfo) => {
        methods[f.name] = f.compression;
        return true;
      },
    });
    expect(methods["p.webp"]).toBe(0);
    expect(methods["a.txt"]).toBe(8);
  });
});
