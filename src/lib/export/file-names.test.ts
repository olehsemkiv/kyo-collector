import { describe, expect, it } from "vitest";
import {
  exportFileName,
  exportZipName,
  extensionOf,
  PathRegistry,
  photoPathForAlbum,
  photoPathForAvatar,
  photoPathForCard,
  SEGMENT_MAX,
} from "./file-names";

describe("exportFileName", () => {
  it("замінює заборонені символи", () => {
    expect(exportFileName('a<b>c:d"e/f\\g|h?i*j')).toBe("a_b_c_d_e_f_g_h_i_j");
    expect(exportFileName("a\u0001b")).toBe("a_b");
  });

  it("прибирає крапки й пробіли на краях", () => {
    expect(exportFileName("  назва. . ")).toBe("назва");
    expect(exportFileName("...")).toBe("Без назви");
    expect(exportFileName("", "x")).toBe("x");
    expect(exportFileName(null)).toBe("Без назви");
  });

  it("захищає зарезервовані імена Windows", () => {
    expect(exportFileName("CON")).toBe("_CON");
    expect(exportFileName("nul.txt")).toBe("_nul.txt");
    expect(exportFileName("COM1")).toBe("_COM1");
    expect(exportFileName("Console")).toBe("Console");
  });

  it("обрізає до 60 символів, не розриваючи суррогатні пари", () => {
    const long = "😀".repeat(100);
    const out = exportFileName(long);
    expect(Array.from(out)).toHaveLength(SEGMENT_MAX);
    expect(out).toBe("😀".repeat(SEGMENT_MAX));
    expect(exportFileName("a".repeat(100))).toHaveLength(60);
  });

  it("лишає корейську й кириличні назви", () => {
    expect(exportFileName("예지 - Yeji")).toBe("예지 - Yeji");
    expect(exportFileName("Уся група")).toBe("Уся група");
  });
});

describe("шляхи фото", () => {
  const base = {
    groupName: "ITZY",
    albumTitle: "Cheshire",
    memberLabel: "Yeji",
    caption: "Photocard",
    imagePath: "u/c.webp",
  };

  it("різні картки з однаковою назвою → різні шляхи (id8)", () => {
    const a = photoPathForCard({ ...base, id: "aaaaaaaa-0000-0000-0000-000000000000" });
    const b = photoPathForCard({ ...base, id: "bbbbbbbb-0000-0000-0000-000000000000" });
    expect(a).not.toBe(b);
    expect(a).toBe("photos/cards/ITZY/Cheshire/Yeji - Photocard - aaaaaaaa.webp");
  });

  it("картка без альбому → папка «Інше»; уся група → «Уся група»", () => {
    const p = photoPathForCard({ ...base, id: "cccccccc-0", albumTitle: null, memberLabel: null });
    expect(p).toBe("photos/cards/ITZY/Інше/Уся група - Photocard - cccccccc.webp");
  });

  it("юніт зберігає підпис «Yeji, Yuna»", () => {
    const p = photoPathForCard({ ...base, id: "dddddddd-0", memberLabel: "Yeji, Yuna" });
    expect(p).toContain("/Yeji, Yuna - Photocard - dddddddd.webp");
  });

  it("розширення береться з шляху Storage", () => {
    expect(extensionOf("u/x.JPG")).toBe("jpg");
    expect(extensionOf("u/x")).toBe("webp");
    expect(photoPathForAlbum({ id: "eeeeeeee-0", groupName: "G", title: "T", coverPath: "a/b.jpg" })).toBe(
      "photos/catalog/albums/G/T - eeeeeeee.jpg",
    );
    expect(photoPathForAvatar({ username: "ann_1", avatarPath: "u/1.webp" })).toBe("photos/avatars/ann_1.webp");
  });
});

describe("PathRegistry", () => {
  it("робить шляхи унікальними без урахування регістру", () => {
    const r = new PathRegistry();
    expect(r.claim("photos/a.webp")).toBe("photos/a.webp");
    expect(r.claim("photos/A.webp")).toBe("photos/A (2).webp");
    expect(r.claim("photos/a.webp")).toBe("photos/a (3).webp");
  });
});

describe("exportZipName", () => {
  it("kyo-collector-export-YYYY-MM-DD.zip", () => {
    expect(exportZipName(new Date(2026, 11, 7))).toBe("kyo-collector-export-2026-12-07.zip");
  });
});

describe("ім'я файлу ≤ 255 байт", () => {
  it("60 емодзі в підписі: суфікс цілий, байтів ≤ 255, пар не розірвано", () => {
    const p = photoPathForCard({
      id: "abcdef12-0000-4000-8000-000000000000",
      groupName: "G",
      albumTitle: null,
      memberLabel: "😀".repeat(100),
      caption: "x",
      imagePath: "u/c.webp",
    });
    const name = p.split("/").pop()!;
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
    expect(name.endsWith(" - abcdef12.webp")).toBe(true);
    expect(name).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});
