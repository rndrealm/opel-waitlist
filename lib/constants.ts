import type { DetailKey } from "./waitlist-api";

/** Both the invite code and the phone number are 9 digits in the design. */
export const DIGITS = 9;

/** Copy at the bottom of a step: a bold title, then a grey line. */
export const COPY = {
  invite: { title: "Claim your Dime", line: "By invitation, or join the waitlist." },
  request: { title: "Join the waitlist", line: "Enter your phone number." },
  sent: { title: "You’re all set", line: "We’ll be in touch when your Dime is ready." },
};

/** The place in line, as the details sentence says it: "number 08 on the list." */
export const POSITION = {
  invite: { before: "number", after: "on the list." },
  request: { before: "number", after: "in line." },
};

export const ERRORS = {
  invite: { incomplete: `Enter all ${DIGITS} digits of your invite code.`, invalid: "That invite code isn’t valid." },
  request: { incomplete: `Enter all ${DIGITS} digits of your phone number.`, invalid: "We couldn’t add that number." },
  send: "We couldn’t save your details. Try again.",
};

/* Details sentence */

export type Part = {
  /** Filled in by the space bar. */
  completion?: string;
  /** Defaults to the blank's label. */
  label?: string;
  /** Length below which Send focuses this part. */
  min: number;
  autoComplete?: string;
};

export type Blank = {
  key: DetailKey;
  before: string;
  /** Punctuation kept on the blank's line. */
  after?: string;
  label: string;
  /** Shown while the whole blank is empty; the first digit or letter opens it into its parts. */
  placeholder: string;
  /** Inputs and the fixed characters between them. */
  layout: (Part | string)[];
  type: "text" | "email" | "tel";
  error: string;
};

export const BLANKS: Record<DetailKey, Blank> = {
  name: {
    key: "name",
    before: "I’m",
    after: ",",
    label: "Your name",
    placeholder: "name",
    layout: [{ min: 2, autoComplete: "name" }],
    type: "text",
    error: "Add your name.",
  },
  email: {
    key: "email",
    before: "Write to me at",
    label: "Your email",
    placeholder: "email address",
    layout: [
      { label: "Email, before the @", min: 1, autoComplete: "email" },
      "@",
      { label: "Email domain", min: 1 },
      ".",
      { completion: "com", label: "Email ending, like com", min: 2 },
    ],
    type: "email",
    error: "That email doesn’t look right.",
  },
  phone: {
    key: "phone",
    before: "or call",
    label: "Your phone number",
    placeholder: "phone number",
    layout: [
      "(",
      { label: "Area code", min: 3, autoComplete: "tel-national" },
      ") ",
      { label: "Phone, first 3 digits", min: 3 },
      "-",
      { label: "Phone, last 3 digits", min: 3 },
    ],
    type: "tel",
    error: "Add all 9 digits of your phone number.",
  },
};
