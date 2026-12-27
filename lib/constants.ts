import type { DetailKey } from "./waitlist-api";

/** Both the invite code and the phone number are 9 digits in the design. */
export const DIGITS = 9;

/** Bottom copy, one string per line. */

export const COPY = {
  ask: [
    "dime is invitation only for now,",
    "request your access to get in the line.",
  ],
  phone: ["enter your phone number", "to join the waitlist."],
  inviteDone: [
    "invitation confirmed.",
    "enter your details to complete",
    "your registration.",
  ],
  requestDone: [
    "we’ve got your number.",
    "if a spot opens up, we’ll give you a buzz.",
  ],
  detailsInvite: [
    "you are now on the list.",
    "leave us your phone and we’ll",
    "let you know when your dime is ready.",
  ],
  detailsRequest: [
    "you are now on the list.",
    "leave us your name and email and",
    "we’ll let you know when your dime is ready.",
  ],
};

/** Member card note, under the case. The name flies in above it. */
export const CARD = {
  lines: (number: string) => [
    "thank you for joining us early.",
    `you are ${number} on the list,`,
    "and we’ll be in touch",
    "when your dime is ready.",
  ],
  signoff: "with love, opal electronics",
};

export const ERRORS = {
  invite: {
    incomplete: `Enter all ${DIGITS} digits of your invite code.`,
    invalid: "That invite code isn’t valid.",
  },
  request: {
    incomplete: `Enter all ${DIGITS} digits of your phone number.`,
    invalid: "We couldn’t add that number.",
  },
  send: "We couldn’t save your details. Try again.",
};

/* Details sentence */

export type Blank = {
  key: DetailKey;
  before: string;
  /** Punctuation kept on the blank's line. */
  after?: string;
  placeholder: string;
  type: "text" | "email" | "tel";
  autoComplete: string;
  label: string;
  error: string;
};

export const BLANKS: Record<DetailKey, Blank> = {
  name: {
    key: "name",
    before: "i’m",
    after: ",",
    placeholder: "name",
    type: "text",
    autoComplete: "name",
    label: "Your name",
    error: "Add your name.",
  },
  email: {
    key: "email",
    before: "write to me at",
    placeholder: "jon@email.com",
    type: "email",
    autoComplete: "email",
    label: "Your email",
    error: "That email doesn’t look right.",
  },
  phone: {
    key: "phone",
    before: "or call",
    placeholder: "(123) 000-000",
    type: "tel",
    autoComplete: "tel-national",
    label: "Your phone number",
    error: "Add all 9 digits of your phone number.",
  },
};
