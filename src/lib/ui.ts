// Shared UI helpers: roles, status labels and theme-aware status colours.
export type Role = "candidate" | "employer" | "recruiter";

export const ROLE_LABEL: Record<Role, string> = {
  candidate: "Candidate",
  employer: "Employer",
  recruiter: "Recruitment firm",
};

const STATUS_LABEL: Record<string, string> = {
  open: "Open", closed: "Closed", applied: "Applied", shortlisted: "Shortlisted", offered: "Offer sent",
  rejected: "Not selected", withdrawn: "Withdrawn", sent: "Awaiting reply", accepted: "Accepted",
  declined: "Declined", joined: "Joined", no_show: "Didn't join", revoked: "Withdrawn",
  pending: "Pending", confirmed: "Confirmed", disputed: "Disputed", active: "Active",
  left_without_notice: "Left w/o notice", fired_without_notice: "Fired w/o notice",
  voice: "Voice", text: "Text", upload: "Upload", whatsapp: "WhatsApp",
};

// Status colours carry meaning: red = something went wrong, amber = waiting on
// someone, blue = in progress, green = good, violet = made by AI / a channel.
const TONE: Record<string, string> = {
  green: "tone-good",
  blue: "tone-info",
  amber: "tone-warn",
  red: "tone-urgent",
  violet: "tone-ai",
  gray: "bg-surface-2 text-muted",
};

const STATUS_TONE: Record<string, keyof typeof TONE> = {
  open: "green", active: "green", accepted: "green", joined: "green", shortlisted: "green", confirmed: "red",
  applied: "blue", offered: "blue", sent: "amber", pending: "amber", disputed: "violet",
  declined: "gray", closed: "gray", rejected: "gray", withdrawn: "gray",
  no_show: "red", revoked: "red", left_without_notice: "red", fired_without_notice: "red",
  voice: "violet", text: "violet", upload: "violet", whatsapp: "green",
};

export function statusLabel(s: string) {
  return STATUS_LABEL[s] ?? s.replace(/_/g, " ");
}

export function statusClass(s: string) {
  const score = /^score (\d+)/.exec(s);
  if (score) return TONE[Number(score[1]) >= 95 ? "green" : Number(score[1]) >= 85 ? "amber" : "red"];
  return TONE[STATUS_TONE[s] ?? "gray"];
}

/** Colour for a trust score: green from 95, amber from 85, red below. */
export function scoreBand(score: number | null | undefined): "good" | "warn" | "urgent" | "none" {
  if (score === null || score === undefined) return "none";
  return score >= 95 ? "good" : score >= 85 ? "warn" : "urgent";
}

export function scoreTone(score: number | null | undefined) {
  if (score === null || score === undefined) return "text-fg";
  if (score >= 95) return "text-good";
  if (score >= 85) return "text-warn";
  return "text-urgent";
}

export function initials(name?: string | null) {
  return (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
