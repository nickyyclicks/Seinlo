// The contract every data source implements. A new source (OpenStreetMap, TenderNed, GLEIF, ...) is
// one new adapter; validation, placing, deduplication and history are shared, and the rest of Seinlo
// never needs to know which source supplied a company.
import type { IdentifierKind } from "./facts";

// One company a source found while searching, before its details are read.
export type SourceRef = {
  // Stable id within the source (OpenStreetMap object, tender id, LEI, ...).
  externalId: string;
  // Identifiers known already, used to skip companies that were read recently.
  identifiers: { kind: IdentifierKind; value: string }[];
  label: string;
};

// What a source returns for one company: the raw record (kept as history) and the facts.
export type SourceRecord = {
  sourceUrl: string;
  raw: unknown;
  facts: unknown; // validated by the ingestion step, not trusted
};

export type SnapshotKind = "website" | "osm" | "pdok" | "gleif" | "tender" | "jobs" | "news";

export interface DataSource<Query> {
  id: string; // matches data_sources.id
  snapshotKind: SnapshotKind;
  // True when the data is fictional (a test environment). It is stored, but hidden from users.
  isTest: boolean;
  // Searches the source. Searching should be cheap; details are read per company.
  discover(query: Query, limit: number): Promise<{ refs: SourceRef[]; searched: number }>;
  // Reads one company. Returns null when the source has nothing usable for this reference.
  fetch(ref: SourceRef): Promise<SourceRecord | null>;
  // Euro cost of one fetch, for the run report (0 when free).
  costPerFetch: number;
}
