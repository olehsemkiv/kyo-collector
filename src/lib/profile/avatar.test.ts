import { describe, expect, it } from "vitest";
import {
  avatarObjectPath,
  isOwnAvatarUrl,
  storagePathFromPublicUrl,
} from "./avatar";

const SB = "https://abc.supabase.co";
const UID = "11111111-1111-1111-1111-111111111111";
const pub = (path: string, bucket = "avatars", base = SB) =>
  `${base}/storage/v1/object/public/${bucket}/${path}`;

describe("avatarObjectPath", () => {
  it("формат uid/ts.webp", () => expect(avatarObjectPath(UID, 123)).toBe(`${UID}/123.webp`));
});

describe("isOwnAvatarUrl", () => {
  it("свій URL", () => expect(isOwnAvatarUrl(pub(`${UID}/123.webp`), UID, SB)).toBe(true));
  it("чужий uid", () => expect(isOwnAvatarUrl(pub("other/123.webp"), UID, SB)).toBe(false));
  it("інший bucket", () => expect(isOwnAvatarUrl(pub(`${UID}/123.webp`, "cards"), UID, SB)).toBe(false));
  it("Google URL", () =>
    expect(isOwnAvatarUrl("https://lh3.googleusercontent.com/a/x", UID, SB)).toBe(false));
  it("інший домен", () =>
    expect(isOwnAvatarUrl(pub(`${UID}/123.webp`, "avatars", "https://evil.com"), UID, SB)).toBe(false));
  it("path traversal і вкладені шляхи", () => {
    expect(isOwnAvatarUrl(pub(`${UID}/../other/1.webp`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/a/1.webp`), UID, SB)).toBe(false);
  });
  it("сміття замість URL", () => expect(isOwnAvatarUrl("nope", UID, SB)).toBe(false));
});

describe("storagePathFromPublicUrl", () => {
  it("витягує шлях", () => expect(storagePathFromPublicUrl(pub(`${UID}/123.webp`))).toBe(`${UID}/123.webp`));
  it("null для Google URL і null", () => {
    expect(storagePathFromPublicUrl("https://lh3.googleusercontent.com/a/x")).toBeNull();
    expect(storagePathFromPublicUrl(null)).toBeNull();
  });
});

describe("isOwnAvatarUrl: додаткові крайні випадки", () => {
  const OTHER = "22222222-2222-2222-2222-222222222222";

  it("чужий uid, що містить свій як префікс/суфікс", () => {
    expect(isOwnAvatarUrl(pub(`${UID}x/1.webp`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`x${UID}/1.webp`), UID, SB)).toBe(false);
  });
  it("інший повний uid", () => expect(isOwnAvatarUrl(pub(`${OTHER}/1.webp`), UID, SB)).toBe(false));
  it("uid у іншому регістрі не збігається (uuid у нижньому регістрі)", () =>
    {
      const lower = "abcdefab-1111-2222-3333-444444444444";
      expect(isOwnAvatarUrl(pub(`${lower.toUpperCase()}/1.webp`), lower, SB)).toBe(false);
    });
  it("file в корені bucket без папки", () => {
    expect(isOwnAvatarUrl(pub("1.webp"), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(""), UID, SB)).toBe(false);
  });
  it("розширення й ім'я файлу: лише <digits>.webp", () => {
    expect(isOwnAvatarUrl(pub(`${UID}/abc.webp`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/1.png`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp.exe`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/.webp`), UID, SB)).toBe(false);
  });
  it("закодований traversal не дає вийти в чужу папку", () => {
    expect(isOwnAvatarUrl(pub(`${UID}/%2e%2e/${OTHER}/1.webp`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}%2F..%2F${OTHER}%2F1.webp`), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${OTHER}/../${UID}/../${OTHER}/1.webp`), UID, SB)).toBe(false);
  });
  it("traversal у префіксі шляху не виводить з bucket", () => {
    expect(
      isOwnAvatarUrl(`${SB}/storage/v1/object/public/cards/../avatars/${OTHER}/1.webp`, UID, SB),
    ).toBe(false);
  });
  it("інша схема, порт, піддомен, userinfo-трюк", () => {
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`, "avatars", "http://abc.supabase.co"), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`, "avatars", "https://abc.supabase.co:8443"), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`, "avatars", "https://x.abc.supabase.co"), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`, "avatars", "https://abc.supabase.co@evil.com"), UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`, "avatars", "https://abc.supabase.co.evil.com"), UID, SB)).toBe(false);
  });
  it("не public-шлях (sign/authenticated) відхиляється", () => {
    expect(isOwnAvatarUrl(`${SB}/storage/v1/object/sign/avatars/${UID}/1.webp`, UID, SB)).toBe(false);
    expect(isOwnAvatarUrl(`${SB}/storage/v1/object/authenticated/avatars/${UID}/1.webp`, UID, SB)).toBe(false);
  });
  it("невалідний supabaseUrl або порожній url -> false", () => {
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`), UID, "")).toBe(false);
    expect(isOwnAvatarUrl("", UID, SB)).toBe(false);
  });
  it("порожній userId не збігається з порожньою папкою", () => {
    expect(isOwnAvatarUrl(pub("/1.webp"), "", SB)).toBe(false);
  });
  it("query/hash не ламають розбір свого URL", () => {
    expect(isOwnAvatarUrl(pub(`${UID}/1.webp`) + "?t=1", UID, SB)).toBe(true);
  });
  it("некоректне відсоткове кодування не кидає виняток, а дає false", () => {
    expect(() => isOwnAvatarUrl(pub(`${UID}/%E0%A4%A.webp`), UID, SB)).not.toThrow();
    expect(isOwnAvatarUrl(pub(`${UID}/%E0%A4%A.webp`), UID, SB)).toBe(false);
  });
});

describe("avatarObjectPath / storagePathFromPublicUrl: додатково", () => {
  it("avatarObjectPath і storagePathFromPublicUrl взаємно сумісні", () => {
    const p = avatarObjectPath(UID, 1700000000000);
    expect(storagePathFromPublicUrl(pub(p))).toBe(p);
    expect(isOwnAvatarUrl(pub(p), UID, SB)).toBe(true);
  });
  it("storagePathFromPublicUrl: інший bucket, порожній шлях, undefined, сміття", () => {
    expect(storagePathFromPublicUrl(pub(`${UID}/1.webp`, "cards"))).toBeNull();
    expect(storagePathFromPublicUrl(pub(""))).toBeNull();
    expect(storagePathFromPublicUrl(undefined)).toBeNull();
    expect(storagePathFromPublicUrl("")).toBeNull();
    expect(storagePathFromPublicUrl("not a url")).toBeNull();
  });
  it("storagePathFromPublicUrl відкидає query/hash", () => {
    expect(storagePathFromPublicUrl(pub(`${UID}/1.webp`) + "?t=1#x")).toBe(`${UID}/1.webp`);
  });
  it("storagePathFromPublicUrl не кидає на битому кодуванні", () => {
    expect(() => storagePathFromPublicUrl(pub("%E0%A4%A"))).not.toThrow();
  });
});

import { avatarSrcForSize, AVATAR_COMPRESSION_OPTIONS } from "./avatar";

describe("avatarSrcForSize", () => {
  const g = "https://lh3.googleusercontent.com/a/ACg8ocXYZ";
  it("=s96-c -> =s640-c", () => expect(avatarSrcForSize(`${g}=s96-c`, 640)).toBe(`${g}=s640-c`));
  it("=s96 без -c", () => expect(avatarSrcForSize(`${g}=s96`, 640)).toBe(`${g}=s640-c`));
  it("без суфікса дописує", () => expect(avatarSrcForSize(g, 640)).toBe(`${g}=s640-c`));
  it("Supabase URL без змін", () => {
    const u = `${SB}/storage/v1/object/public/avatars/x/1.webp`;
    expect(avatarSrcForSize(u, 640)).toBe(u);
  });
  it("http і сміття без змін", () => {
    expect(avatarSrcForSize("http://lh3.googleusercontent.com/a/x=s96-c", 640)).toBe(
      "http://lh3.googleusercontent.com/a/x=s96-c",
    );
    expect(avatarSrcForSize("nope", 640)).toBe("nope");
  });
});

describe("AVATAR_COMPRESSION_OPTIONS", () => {
  it("640px, до 0.2 МБ", () => {
    expect(AVATAR_COMPRESSION_OPTIONS.maxWidthOrHeight).toBe(640);
    expect(AVATAR_COMPRESSION_OPTIONS.maxSizeMB).toBe(0.2);
  });
});
