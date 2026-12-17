import { describe, expect, it } from "vitest";
import {
  exportFileName,
  extensionOf,
  PathRegistry,
  photoPathForAvatar,
  photoPathForCard,
  photoPathForGroup,
  collectionCsvPath,
  SEGMENT_MAX,
} from "./file-names";

const ID = "abcdef12-0000-4000-8000-000000000000";
const card = (over: Partial<Parameters<typeof photoPathForCard>[0]> = {}) =>
  photoPathForCard({
    id: ID,
    groupName: "ITZY",
    albumTitle: "Cheshire",
    memberLabel: "Yeji",
    caption: "x",
    imagePath: "u/f.webp",
    ...over,
  });

describe("exportFileName (прогалини)", () => {
  it("'..', '.', '...' і порожнє → fallback, а не шлях нагору", () => {
    for (const s of ["..", ".", "...", "", "   ", null, undefined, " . . "]) {
      expect(exportFileName(s as string | null)).toBe("Без назви");
    }
    expect(exportFileName("..", "x")).toBe("x");
  });

  it("жодного слеша, бекслеша чи '..'-сегмента в результаті", () => {
    for (const s of ["../../etc/passwd", "..\\..\\Windows", "a/b\\c", "/abs", "C:\\x", "a/../b", "\\\\server\\share"]) {
      const r = exportFileName(s);
      expect(r, s).not.toMatch(/[\\/]/);
      expect(r.split(/[\\/]/)).not.toContain("..");
      expect(r, s).not.toMatch(/^\.+$/);
    }
  });

  it("керівні символи, NUL і DEL замінюються", () => {
    expect(exportFileName("a\u0000b\u0007c\u007fd\te\nf")).toBe("a_b_c_d_e_f");
  });

  it("усі Windows-зарезервовані імена (будь-який регістр, з розширенням)", () => {
    const names = ["CON", "prn", "Aux", "NUL", "COM1", "com9", "LPT1", "lpt9", "CON.txt", "nul.webp", "aux.tar.gz", "con.", "NUL "];
    for (const n of names) {
      const r = exportFileName(n);
      expect(r, n).toMatch(/^_/);
    }
    // схожі, але не зарезервовані
    expect(exportFileName("CONSOLE")).toBe("CONSOLE");
    expect(exportFileName("COM10")).toBe("COM10");
    expect(exportFileName("Nulla")).toBe("Nulla");
  });

  it("результат після префікса '_' не перевищує ліміт", () => {
    expect(Array.from(exportFileName("NUL." + "x".repeat(200))).length).toBeLessThanOrEqual(SEGMENT_MAX);
  });

  it("дуже довга назва: не довше 60 символів, без крапки/пробілу в кінці", () => {
    const r = exportFileName("а".repeat(500) + ". ");
    expect(Array.from(r).length).toBe(SEGMENT_MAX);
    expect(r).not.toMatch(/[.\s]$/);
    const r2 = exportFileName("a".repeat(59) + "." + "b".repeat(50));
    expect(Array.from(r2).length).toBeLessThanOrEqual(SEGMENT_MAX);
    expect(r2).not.toMatch(/[.\s]$/);
  });

  it("емодзі (суррогатні пари й ZWJ) не розриваються на межі", () => {
    const r = exportFileName("😀".repeat(100));
    expect(Array.from(r).length).toBe(SEGMENT_MAX);
    expect(r).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/);
    expect(exportFileName("💜 Yeji ✨")).toBe("💜 Yeji ✨");
    expect(() => encodeURIComponent(exportFileName("😀".repeat(61)))).not.toThrow();
  });

  it("NFC-нормалізація: розкладена кирилиця/хангиль складається", () => {
    const decomposed = "й".normalize("NFD") + "예지".normalize("NFD");
    expect(exportFileName(decomposed)).toBe("й예지".normalize("NFC"));
  });

  it("групи пробілів стискаються в один", () => {
    expect(exportFileName("a    b")).toBe("a b");
    // таб і переніс — керівні символи, тож стають "_" (а не пробілом)
    expect(exportFileName("a\tb\nc")).toBe("a_b_c");
  });
});

describe("шляхи фото (прогалини)", () => {
  it("небезпечні назви групи/альбому/підпису не виходять із photos/cards/<група>/<альбом>/", () => {
    const p = card({ groupName: "../..", albumTitle: "a/../../b", caption: "..\\..\\x/y", memberLabel: "CON" });
    const segs = p.split("/");
    expect(segs).toHaveLength(5);
    expect(segs.slice(0, 2)).toEqual(["photos", "cards"]);
    expect(segs).not.toContain("..");
    expect(segs[2]).not.toMatch(/^\.+$/);
  });

  it("кожен шлях закінчується на ' - <id8>.<ext>' навіть при дуже довгому підписі й емодзі", () => {
    for (const caption of ["x".repeat(1000), "😀".repeat(100), "CON", "=cmd|' /C calc'!A0"]) {
      const p = card({ caption });
      expect(p, caption).toMatch(/ - abcdef12\.webp$/);
      expect(Array.from(p.split("/").pop()!).length).toBeLessThanOrEqual(SEGMENT_MAX + " - abcdef12.webp".length);
    }
  });

  it("однакові підписи, різні id → різні шляхи; той самий id8 + регістр → унікалізує реєстр", () => {
    const a = card({ id: "11111111-a", caption: "same" });
    const b = card({ id: "22222222-b", caption: "same" });
    expect(a).not.toBe(b);
    const reg = new PathRegistry();
    const x = reg.claim(card({ id: "11111111-a", caption: "same" }));
    const y = reg.claim(card({ id: "11111111-b", caption: "same" }));
    const z = reg.claim(card({ id: "11111111-c", caption: "SAME" }));
    expect(new Set([x, y, z].map((s) => s.toLowerCase())).size).toBe(3);
    expect(y).toMatch(/ \(2\)\.webp$/);
    expect(z).toMatch(/ \(3\)\.webp$/);
  });

  it("PathRegistry: ім'я без розширення, крапка в папці, багато колізій", () => {
    const reg = new PathRegistry();
    expect(reg.claim("a.b/file")).toBe("a.b/file");
    expect(reg.claim("a.b/file")).toBe("a.b/file (2)");
    expect(reg.claim("a.b/file")).toBe("a.b/file (3)");
    const got = new Set<string>();
    for (let i = 0; i < 50; i++) got.add(reg.claim("d/x.webp").toLowerCase());
    expect(got.size).toBe(50);
  });

  it("PathRegistry: «(2)», що вже зайнято природним шляхом, пропускається", () => {
    const reg = new PathRegistry();
    reg.claim("d/x (2).webp");
    reg.claim("d/x.webp");
    expect(reg.claim("d/x.webp")).toBe("d/x (3).webp");
  });

  it("extensionOf: нестандартні/відсутні/великі розширення", () => {
    expect(extensionOf("u/a.JPG")).toBe("jpg");
    expect(extensionOf("u/a")).toBe("webp");
    expect(extensionOf("u/a.verylongext")).toBe("webp");
    expect(extensionOf("u.dir/a")).toBe("webp");
  });

  it("група/аватар/csv: безпечні імена; аватар за username з небезпечними символами", () => {
    expect(photoPathForGroup({ id: ID, name: "../x", photoPath: "u/a.png" })).toBe("photos/catalog/groups/_x - abcdef12.png");
    const av = photoPathForAvatar({ username: "../../evil", avatarPath: "u/1.webp" });
    expect(av.split("/")).toHaveLength(3);
    expect(av.startsWith("photos/avatars/")).toBe(true);
    const csv = collectionCsvPath("a/b\\c");
    expect(csv.split("/")).toHaveLength(2);
    expect(collectionCsvPath("")).toBe("csv/collection-user.csv");
  });

  it("ім'я файлу в UTF-8 не довше 255 байт (NAME_MAX ext4/APFS) навіть із 60 емодзі", () => {
    const leafOf = (p: string) => p.split("/").pop()!;
    const p = card({ memberLabel: "😀".repeat(100), caption: "x" });
    expect(Buffer.byteLength(leafOf(p), "utf8")).toBeLessThanOrEqual(255);
  });

  it("повний шлях у ZIP у найгіршому випадку (3 сегменти по 60 символів) не перевищує 260 символів", () => {
    const long = "a".repeat(200);
    const p = card({ groupName: long, albumTitle: long, memberLabel: null, caption: long });
    expect(p.length).toBeLessThanOrEqual(260);
  });
});
