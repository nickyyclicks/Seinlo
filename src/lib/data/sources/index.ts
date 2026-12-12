import "server-only";
import { z } from "zod";
import { findMunicipality } from "../pdok";
import type { DataSource } from "../source";
import { SECTORS } from "../../scoring/dictionaries";
import { osmSource } from "./osm";

// The discovery sources Seinlo can run, with the query each one accepts. Adding a source (TenderNed,
// GLEIF) means adding an entry here; the import job and the rest of Seinlo stay the same.

const sectorIds = SECTORS.map((s) => s.id) as [string, ...string[]];

export const DISCOVERY_SOURCES = {
  osm: {
    query: z.object({
      gemeente: z.string().trim().min(2).max(80),
      sectors: z.array(z.enum(sectorIds)).max(40).optional(),
    }),
    create: (): DataSource<{ gemeente: string; sectors?: string[] }> =>
      osmSource({ findMunicipality: (name) => findMunicipality(name), overpassUrl: process.env.OVERPASS_URL || undefined }),
  },
} as const;

export type DiscoverySourceId = keyof typeof DISCOVERY_SOURCES;
export const isDiscoverySource = (id: string): id is DiscoverySourceId => Object.hasOwn(DISCOVERY_SOURCES, id);
