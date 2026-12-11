// The contract every data source implements. A new source (TenderNed, job listings, news, company
// websites) is one new adapter; ingestion, validation, deduplication and history are shared.
// One company a source found while searching, before its details are fetched.
export type SourceRef = {
  // Stable id within the source (KVK number, tender id, vacancy id, ...).
  externalId: string;
  // Identifiers known already, used to skip companies that were fetched recently.
  identifiers: { kind: "kvk" | "vestiging" | "domain" | "tenderned"; value: string }[];
  label: string;
};

// What a source returns for one company: the raw record (kept as history) and the facts.
export type SourceRecord = {
  sourceUrl: string;
  raw: unknown;
  facts: unknown; // validated by the ingestion step, not trusted
};

export interface DataSource<Query> {
  id: string; // matches data_sources.id
  snapshotKind: "kvk" | "website" | "jobs" | "tender" | "news";
  // True when the data is fictional (a test environment). It is stored, but hidden from users.
  isTest: boolean;
  // Searches the source. Searching should be cheap; details are fetched per company.
  discover(query: Query, limit: number): Promise<{ refs: SourceRef[]; searched: number }>;
  // Fetches one company. Returns null when the source has nothing for this reference.
  fetch(ref: SourceRef): Promise<SourceRecord | null>;
  // Euro cost of one fetch, for the run report (0 when free).
  costPerFetch: number;
}

