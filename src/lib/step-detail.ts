/** The pipeline's three counting messages end with the engine that did the work: "28 segments via faster-whisper:base". */
const WITH_ENGINE = /^(\d+ (?:segments|scene\(s\)|suggested moment\(s\)))(?: via | · )(.+)$/;

/** A step message without the engine name. Any other message (a failure, a skip reason) is returned as it is. */
export function plainStepDetail(detail: string): string {
  return WITH_ENGINE.exec(detail)?.[1] ?? detail;
}

/** The engine named at the end of a step message, or null. */
export function stepEngine(detail: string | undefined): string | null {
  return WITH_ENGINE.exec(detail ?? "")?.[2] ?? null;
}
