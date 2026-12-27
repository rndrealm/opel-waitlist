import type { DetailKey } from "./waitlist-api";

/** Both the invite code and the phone number are 9 digits in the design. */
export const DIGITS = 9;

/** Bottom copy, one string per line. */
export const COPY = {
  landingTitle: ["claim", "your dime"],
  landing: ["dime is available by invitation only.", "bring your number, or ask for one to join the waitlist."],
  ask: ["dime is invitation only for now,", "request your access to get in the line."],
  phone: ["enter your phone number", "to join the waitlist."],
  inviteDone: ["invitation confirmed.", "enter your details to complete", "your registration."],
  requestDone: ["we’ve got your number.", "if a spot opens up, we’ll give you a buzz."],
  detailsInvite: ["you are now on the list.", "leave us your phone and we’ll", "let you know when your dime is ready."],
  detailsRequest: ["you are now on the list.", "leave us your name and email and", "we’ll let you know when your dime is ready."],
  sent: ["you’re all set.", "we’ll be in touch", "when your dime is ready."],
};

export const ERRORS = {
  invite: { incomplete: `Enter all ${DIGITS} digits of your invite code.`, invalid: "That invite code isn’t valid." },
  request: { incomplete: `Enter all ${DIGITS} digits of your phone number.`, invalid: "We couldn’t add that number." },
  send: "We couldn’t save your details. Try again.",
};

/* Details sentence */

export type Part = {
  placeholder: string;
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
    layout: [{ placeholder: "name", min: 2, autoComplete: "name" }],
    type: "text",
    error: "Add your name.",
  },
  email: {
    key: "email",
    before: "write to me at",
    label: "Your email",
    layout: [
      { placeholder: "jon", label: "Email, before the @", min: 1, autoComplete: "email" },
      "@",
      { placeholder: "email", label: "Email domain", min: 1 },
      ".",
      { placeholder: "com", label: "Email ending, like com", min: 2 },
    ],
    type: "email",
    error: "That email doesn’t look right.",
  },
  phone: {
    key: "phone",
    before: "or call",
    label: "Your phone number",
    layout: [
      "(",
      { placeholder: "123", label: "Area code", min: 3, autoComplete: "tel-national" },
      ") ",
      { placeholder: "000", label: "Phone, first 3 digits", min: 3 },
      "-",
      { placeholder: "000", label: "Phone, last 3 digits", min: 3 },
    ],
    type: "tel",
    error: "Add all 9 digits of your phone number.",
  },
};
