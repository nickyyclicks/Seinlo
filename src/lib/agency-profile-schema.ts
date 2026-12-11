import { z } from "zod";
import { PROVINCES, SIZE_IDS, type ProfileInput } from "./agency-profile";

// Server-side check of what the review form sends, before anything is saved.
const text = (max: number) => z.string().trim().max(max, `Maximaal ${max} tekens.`);
const list = (maxItems: number, maxLen: number) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems, `Maximaal ${maxItems}.`);

export const ProfileSchema: z.ZodType<ProfileInput> = z
  .object({
    website: text(300),
    services: list(20, 80).min(1, "Vul minstens één dienst in."),
    target_audience: text(2000).min(1, "Beschrijf voor wie je werkt."),
    positioning: text(2000),
    tone: text(500),
    default_formality: z.enum(["je", "u"]),
    ideal_clients: text(2000),
    ideal_sectors: list(20, 60),
    ideal_sizes: z.array(z.enum(SIZE_IDS)).max(SIZE_IDS.length),
    provinces: z.array(z.enum(PROVINCES)).max(PROVINCES.length),
    whole_country: z.boolean(),
    analysis_id: z.uuid().nullable(),
  })
  .refine((p) => p.whole_country || p.provinces.length > 0, {
    message: "Kies minstens één provincie, of heel Nederland.",
    path: ["provinces"],
  });

