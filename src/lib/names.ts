// How the platform writes people's names, and which classes are private.
// Shared by the class log PDF, the parent report and the log list endpoints
// so every board and every document speaks with the same voice.

// SPECIAL RULE (set by Mr. Ahmed Ali): the classes below are taught
// privately and have nothing to do with PCLICK, Inc. Anywhere such a class
// appears - a downloaded PDF, a board, a report - the center is presented
// under Mr. Ahmed Ali's own name only, never as "ESL Center at PCLICK, Inc."
export const PRIVATE_CLASS_CODES: ReadonlySet<string> = new Set(["LAPORTE1"]);

export function isPrivateClassCode(code: string): boolean {
  return PRIVATE_CLASS_CODES.has(code);
}

// True when the scope of a document or view touches a private class, so the
// caller can swap the center line for Mr. Ahmed Ali's own name.
export function scopeTouchesPrivateClass(codes: Iterable<string>): boolean {
  for (const c of codes) if (isPrivateClassCode(c)) return true;
  return false;
}

// Adults are addressed with their title in records that students read -
// never by surname alone.
const TITLES: Record<string, string> = {
  "Ahmed Ali": "Mr. Ahmed Ali",
};

export function respectfulName(name: string): string {
  return TITLES[name] ?? name;
}
