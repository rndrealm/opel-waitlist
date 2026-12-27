"use client";

import { useCallback, useReducer, useRef } from "react";
import {
  DETAIL_VALID,
  DIGITS,
  redeemInvite,
  requestInvite,
  submitDetails,
  type DetailKey,
  type Details,
} from "@/lib/waitlist-api";

/** invite – user has a code. request – user asks for one with their phone number. */
export type Mode = "invite" | "request";

/**
 * entering   – typing digits
 * switching  – animating between the invite and request fields
 * checking   – waiting on the server
 * revealing  – accepted; digits animating into the result
 * done       – settled on the result
 * details    – filling in name / email (/ phone) as a sentence
 * sending    – details sent, waiting on the server
 * sent       – all done
 */
export type Stage = "entering" | "switching" | "checking" | "revealing" | "done" | "details" | "sending" | "sent";

type State = {
  mode: Mode;
  stage: Stage;
  value: string;
  /** Value of the previous mode's field, kept for the switch animation. */
  previousValue: string;
  position: number | null;
  /** Increments on every rejection — drives the shake and refocus. */
  errorCount: number;
  error: string;
  details: Details;
};

type Action =
  | { type: "input"; value: string }
  | { type: "switch"; mode: Mode }
  | { type: "switched" }
  | { type: "submit" }
  | { type: "reject"; error: string }
  | { type: "accept"; position: number }
  | { type: "revealed" }
  | { type: "toDetails" }
  | { type: "detail"; key: DetailKey; value: string }
  | { type: "send" }
  | { type: "sent" }
  | { type: "sendFailed"; error: string }
  | { type: "reset" };

const initialState: State = {
  mode: "invite",
  stage: "entering",
  value: "",
  previousValue: "",
  position: null,
  errorCount: 0,
  error: "",
  details: { name: "", email: "", phone: "" },
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "input": {
      if (state.stage !== "entering") return state;
      const value = action.value.replace(/\D/g, "").slice(0, DIGITS);
      return { ...state, value, error: "" };
    }
    case "switch":
      if (state.stage !== "entering" || state.mode === action.mode) return state;
      return {
        ...state,
        mode: action.mode,
        stage: "switching",
        previousValue: state.value,
        value: "",
        error: "",
      };
    case "switched":
      return state.stage === "switching" ? { ...state, stage: "entering" } : state;
    case "submit":
      return { ...state, stage: "checking" };
    case "reject":
      return { ...state, stage: "entering", error: action.error, errorCount: state.errorCount + 1 };
    case "accept":
      return { ...state, stage: "revealing", position: action.position };
    case "revealed":
      return state.stage === "revealing" ? { ...state, stage: "done" } : state;
    case "toDetails":
      if (state.stage !== "done") return state;
      // The request path already gave us their phone number.
      return {
        ...state,
        stage: "details",
        details: { ...state.details, phone: state.mode === "request" ? state.value : state.details.phone },
      };
    case "detail": {
      if (state.stage !== "details") return state;
      const value = action.key === "phone" ? action.value.replace(/\D/g, "").slice(0, DIGITS) : action.value;
      return { ...state, error: "", details: { ...state.details, [action.key]: value } };
    }
    case "send":
      return { ...state, stage: "sending" };
    case "sent":
      return state.stage === "sending" ? { ...state, stage: "sent" } : state;
    case "sendFailed":
      return { ...state, stage: "details", error: action.error, errorCount: state.errorCount + 1 };
    case "reset":
      return initialState;
  }
}

/**
 * How long the invite step shows its loading spinner, at minimum (a slower server extends it).
 * Set to 0 to remove the loading state: no spinner and no added wait.
 */
const INVITE_LOADING_MS: number = 1500;

const API = { invite: redeemInvite, request: requestInvite };
const ERRORS = {
  invite: { incomplete: `Enter all ${DIGITS} digits of your invite code.`, invalid: "That invite code isn’t valid." },
  request: { incomplete: `Enter all ${DIGITS} digits of your phone number.`, invalid: "We couldn’t add that number." },
};

export function useWaitlistFlow() {
  const [state, dispatch] = useReducer(reducer, initialState);
  // Ignores responses that arrive after a reset or a newer submit.
  const requestId = useRef(0);

  const submit = useCallback(async () => {
    if (state.stage !== "entering") return;
    const errors = ERRORS[state.mode];
    if (state.value.length < DIGITS) {
      dispatch({ type: "reject", error: errors.incomplete });
      return;
    }

    dispatch({ type: "submit" });
    const id = ++requestId.current;
    const minLoading = state.mode === "invite" ? INVITE_LOADING_MS : 0;
    const [result] = await Promise.all([
      API[state.mode](state.value),
      new Promise((resolve) => setTimeout(resolve, minLoading)),
    ]);
    if (id !== requestId.current) return;

    dispatch(result.ok ? { type: "accept", position: result.position } : { type: "reject", error: errors.invalid });
  }, [state.stage, state.mode, state.value]);

  /** Fields the details sentence asks for — the request path already has the phone. */
  const detailKeys: DetailKey[] = state.mode === "request" ? ["name", "email"] : ["name", "email", "phone"];
  const invalidDetail = detailKeys.find((key) => !DETAIL_VALID[key](state.details[key])) ?? null;

  const sendDetails = useCallback(async () => {
    if (state.stage !== "details" || invalidDetail) return;
    dispatch({ type: "send" });
    const id = ++requestId.current;
    const result = await submitDetails(state.details);
    if (id !== requestId.current) return;
    dispatch(result.ok ? { type: "sent" } : { type: "sendFailed", error: "We couldn’t save your details. Try again." });
  }, [state.stage, state.details, invalidDetail]);

  const setValue = useCallback((value: string) => dispatch({ type: "input", value }), []);
  const switchMode = useCallback((mode: Mode) => dispatch({ type: "switch", mode }), []);
  const switched = useCallback(() => dispatch({ type: "switched" }), []);
  const revealed = useCallback(() => dispatch({ type: "revealed" }), []);
  const toDetails = useCallback(() => dispatch({ type: "toDetails" }), []);
  const setDetail = useCallback((key: DetailKey, value: string) => dispatch({ type: "detail", key, value }), []);
  const reset = useCallback(() => {
    requestId.current++;
    dispatch({ type: "reset" });
  }, []);

  return {
    ...state,
    /** Show the spinner in place of the invite step's Continue button. */
    loading: INVITE_LOADING_MS > 0 && state.mode === "invite" && state.stage === "checking",
    complete: state.value.length === DIGITS,
    detailKeys,
    /** First detail that isn't valid yet, or null when the sentence is complete. */
    invalidDetail,
    setValue,
    submit,
    switchMode,
    switched,
    revealed,
    toDetails,
    setDetail,
    sendDetails,
    reset,
  };
}
