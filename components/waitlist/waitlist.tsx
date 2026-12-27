"use client";

import { useEffect, useRef } from "react";
import { TextButton } from "@/components/ui/text-button";
import { TextMorph } from "@/components/ui/text-morph";
import { useWaitlistFlow, type Mode } from "@/hooks/use-waitlist-flow";
import { COPY } from "@/lib/constants";
import { Coin } from "./coin";
import { DigitField, fieldGlyphs, INVITE_FORMAT, PHONE_FORMAT } from "./digit-field";
import { HeroSwap } from "./hero-swap";
import { Landing } from "./landing";
import { SentenceForm } from "./sentence-form";
import { SiteNav } from "./site-nav";
import { StepCopy } from "./step-copy";

const FORMATS = { invite: INVITE_FORMAT, request: PHONE_FORMAT };
const OTHER: Record<Mode, Mode> = { invite: "request", request: "invite" };

/** What the digits turn into once accepted. */
const RESULT: Record<Mode, (position: number) => string> = {
  invite: (n) => `no. ${String(n).padStart(2, "0")}`,
  request: (n) => String(n),
};

export function Waitlist() {
  const flow = useWaitlistFlow();
  const { mode, stage } = flow;
  const format = FORMATS[mode];
  const landing = stage === "landing";
  const entering = stage === "entering" || stage === "checking";
  const done = stage === "done";
  const onDetails = stage === "details" || stage === "sending" || stage === "sent";
  const resolved = stage === "revealing" || done || onDetails;
  const codeError = entering && flow.error ? flow.error : "";

  const coinSlot = useRef<HTMLDivElement>(null);

  // When a result settles, the field that had focus is gone: move focus to the next action
  // so keyboard and screen reader users aren't dropped back at the top of the page.
  const continueInvite = useRef<HTMLButtonElement>(null);
  const continueRequest = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!done) return;
    (mode === "invite" ? continueInvite : continueRequest).current?.focus({ preventScroll: true });
  }, [done, mode]);

  // After Send the form goes inert and the button disables: hand focus to the sent message.
  const sent = stage === "sent";
  useEffect(() => {
    if (sent) document.getElementById("details-copy")?.focus({ preventScroll: true });
  }, [sent]);

  // Screen-reader status per stage; falls back to the current error.
  const announcement =
    {
      checking: mode === "invite" ? "Checking your invite…" : "Adding you to the line…",
      done:
        mode === "invite"
          ? `Invitation confirmed. You are number ${flow.position} on the list.`
          : `We’ve got your number. You are number ${flow.position} in line.`,
      sending: "Sending your details…",
      sent: "You’re all set. We’ll be in touch when your dime is ready.",
    }[stage as string] ??
    // A trailing nbsp on alternate errors makes a repeated message announce again.
    (flow.error && `${flow.error}${flow.errorCount % 2 ? "\u00a0" : ""}`);

  return (
    // font-display here as well as on <body>: browser extensions that restyle body would otherwise win.
    <main className="group/page font-display font-semibold relative flex min-h-dvh flex-1 flex-col items-center justify-center overflow-hidden bg-white">
      <h1 className="sr-only">Dime waitlist</h1>
      <SiteNav visible={!landing} onLogoClick={flow.reset} />
      <Coin
        digits={flow.value.length}
        rewarded={resolved || (flow.complete && !flow.error)}
        packed={stage === "sent"}
        landing={landing}
        landingSlot={coinSlot}
      />
      <Landing visible={landing} onEnter={flow.enter} coinSlot={coinSlot} />

      {/* Hero: the digit field, a swap animation between states, or the details sentence. */}
      {!landing && (
        <div className="intro-digits relative grid animate-[fade-in_600ms_ease-out_250ms_both] place-items-center">
          {stage === "switching" ? (
            <HeroSwap
              from={fieldGlyphs(FORMATS[OTHER[mode]], flow.previousValue)}
              to={fieldGlyphs(format, "")}
              onDone={flow.switched}
            />
          ) : entering ? (
            <form
              id="waitlist"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                flow.submit();
              }}
            >
              <DigitField
                key={mode}
                format={format}
                value={flow.value}
                onChange={flow.setValue}
                busy={stage === "checking"}
                errorCount={flow.errorCount}
                errorId={codeError ? "code-error" : undefined}
                describedBy="ask-copy"
              />
            </form>
          ) : (
            // Stays mounted under the sentence so it can fade out in place.
            <div
              aria-hidden={onDetails}
              className={`col-start-1 row-start-1 transition duration-500 ease-out ${onDetails ? "scale-95 opacity-0 blur-md" : ""}`}
            >
              <HeroSwap
                from={fieldGlyphs(format, flow.value)}
                to={RESULT[mode](flow.position!)}
                onDone={flow.revealed}
              />
            </div>
          )}

          {onDetails && (
            <div className="col-start-1 row-start-1 animate-[fade-in_600ms_ease-out_250ms_both]">
              {/* Clears the middle of the page for the case. */}
              <div
                inert={stage === "sent"}
                className={`transition duration-500 ease-out ${stage === "sent" ? "scale-95 opacity-0 blur-md" : ""}`}
              >
                <SentenceForm
                  keys={flow.detailKeys}
                  values={flow.details}
                  onChange={flow.setDetail}
                  onSend={flow.sendDetails}
                  invalid={flow.invalidDetail}
                  locked={stage !== "details"}
                />
              </div>
            </div>
          )}

          {/* Line under the hero: "Continue" once complete (morphs to "Continuing"), errors, then the "number in line" label. */}
          <div className="absolute top-full left-1/2 mt-[min(16px,1.5svh)] flex -translate-x-1/2 flex-col items-center gap-3 whitespace-nowrap">
            {((stage === "entering" && flow.complete) || stage === "checking" || stage === "revealing") && (
              <div className="animate-fade-in">
                {/* Stays mounted while the result is revealed so it can fade out. */}
                <TextButton
                  type="submit"
                  form="waitlist"
                  disabled={stage !== "entering"}
                  className={`transition duration-300 ease-out ${stage === "revealing" ? "opacity-0 blur-[3px]" : ""}`}
                >
                  <TextMorph text={stage === "entering" ? "Continue" : "Continuing"} />
                </TextButton>
              </div>
            )}
            {/* Visible error text (the status region announces it). */}
            {codeError && (
              <p id="code-error" className="animate-fade-in text-body-2 text-neutral-950 lowercase">
                {codeError}
              </p>
            )}
            {mode === "request" && done && (
              <p className="animate-fade-in text-body-2 text-neutral-950">number in line</p>
            )}
          </div>
        </div>
      )}

      <p role="status" className="sr-only">
        {announcement}
      </p>

      <div className="intro-fade [--intro-delay:350ms] absolute inset-x-0 bottom-[min(40px,6svh)] grid justify-items-center px-6 text-center">
        {/* One block for both entry modes: the copy cross-fades, the button label morphs. */}
        <StepCopy
          id="ask-copy"
          lines={{ invite: COPY.ask, request: COPY.phone }}
          active={mode}
          visible={!landing && !resolved}
          action={
            <TextButton onClick={() => flow.switchMode(OTHER[mode])}>
              <TextMorph text={mode === "invite" ? "Request" : "I have an invitation number"} />
            </TextButton>
          }
        />
        <StepCopy
          lines={COPY.inviteDone}
          visible={done && mode === "invite"}
          action={
            <TextButton ref={continueInvite} onClick={flow.toDetails}>
              Continue
            </TextButton>
          }
        />
        <StepCopy
          lines={COPY.requestDone}
          visible={done && mode === "request"}
          action={
            <TextButton ref={continueRequest} onClick={flow.toDetails}>
              Continue
            </TextButton>
          }
        />
        {/* Details: copy cross-fades to the sent message; the button morphs Send → Sending → Sent. */}
        <StepCopy
          id="details-copy"
          lines={{ details: mode === "invite" ? COPY.detailsInvite : COPY.detailsRequest, sent: COPY.sent }}
          active={stage === "sent" ? "sent" : "details"}
          visible={onDetails}
          action={
            <TextButton
              type="submit"
              form="details"
              disabled={stage !== "details"}
              aria-disabled={flow.invalidDetail !== null}
              className={`transition-opacity duration-300 ${flow.invalidDetail && stage === "details" ? "opacity-40" : ""}`}
            >
              <TextMorph text={stage === "sending" ? "Sending" : stage === "sent" ? "Sent" : "Send"} />
            </TextButton>
          }
        />
      </div>
    </main>
  );
}
