"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LabelSwap } from "@/components/ui/label-swap";
import { TextButton } from "@/components/ui/text-button";
import { useNumberDials } from "@/hooks/use-number-dials";
import { useWaitlistFlow, type Mode } from "@/hooks/use-waitlist-flow";
import { COPY, POSITION } from "@/lib/constants";
import { Coin } from "./coin";
import { DigitField, fieldGlyphs, INVITE_FORMAT, PHONE_FORMAT } from "./digit-field";
import { HeroSwap } from "./hero-swap";
import { ResultNumber } from "./result-number";
import { SentenceForm } from "./sentence-form";
import { SiteNav } from "./site-nav";
import { StepCopy } from "./step-copy";

const FORMATS = { invite: INVITE_FORMAT, request: PHONE_FORMAT };
const OTHER: Record<Mode, Mode> = { invite: "request", request: "invite" };

/** What the digits turn into once accepted. */
const RESULT: Record<Mode, (position: number) => string> = {
  invite: (n) => String(n).padStart(2, "0"),
  request: (n) => String(n),
};

export function Waitlist() {
  const flow = useWaitlistFlow();
  const { mode, stage } = flow;
  const format = FORMATS[mode];
  const landing = stage === "landing";
  const entering = landing || stage === "entering" || stage === "checking";
  const onDetails = stage === "details" || stage === "sending" || stage === "sent";
  const resolved = stage === "revealing" || onDetails;
  /** All digits are in: Continue takes the place of the invite/phone switch, and stays while the step fades out. */
  const ready = (entering && flow.complete) || resolved;
  const codeError = entering && flow.error ? flow.error : "";

  // Development only: buttons in the DialKit panel that replay the number animations.
  const [shakes, setShakes] = useState(0);
  const typing = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(typing.current), []);
  const dials = useNumberDials({
    typeCode: () => {
      clearInterval(typing.current);
      flow.setValue("");
      let typed = 0;
      typing.current = setInterval(() => {
        flow.setValue("123456789".slice(0, ++typed));
        if (typed === 9) clearInterval(typing.current);
      }, 160);
    },
    clear: () => {
      clearInterval(typing.current);
      flow.setValue("");
    },
    shake: () => setShakes((n) => n + 1),
    swap: () => flow.switchMode(OTHER[mode]),
  });
  const numberVars = {
    "--digit-ms": `${dials.digit.duration}ms`,
    "--digit-rise": `${dials.digit.rise}em`,
    "--digit-blur": `${dials.digit.blur}em`,
    "--digit-scale": dials.digit.scale,
    "--caret-ms": `${dials.caret.blink}ms`,
    "--glide-ms": `${dials.caret.glide}ms`,
    "--shake-ms": `${dials.error.duration}ms`,
    "--shake-px": `${dials.error.distance}px`,
    "--change-blur": `${dials.change.blur}em`,
  } as CSSProperties;

  /** The number's place in the details sentence. */
  const positionSlot = useRef<HTMLSpanElement>(null);

  // Back to the start via the logo, which then hides: put focus in the invite field.
  useEffect(() => {
    if (landing) document.getElementById("code")?.focus({ preventScroll: true });
  }, [landing]);

  // After Send the form goes inert and the button disables: hand focus to the sent message.
  const sent = stage === "sent";
  useEffect(() => {
    if (sent) document.getElementById("details-copy")?.focus({ preventScroll: true });
  }, [sent]);

  // Screen-reader status per stage; an error comes first.
  const announcement =
    // A trailing nbsp on alternate errors makes a repeated message announce again.
    (flow.error && `${flow.error}${flow.errorCount % 2 ? "\u00a0" : ""}`) ||
    {
      checking: mode === "invite" ? "Checking your invite…" : "Adding you to the line…",
      details:
        mode === "invite"
          ? `Invitation confirmed. You are number ${flow.position} on the list.`
          : `We’ve got your number. You are number ${flow.position} in line.`,
      sending: "Sending your details…",
      sent: "You’re all set. We’ll be in touch when your dime is ready.",
    }[stage as string];

  return (
    // font-display here as well as on <body>: browser extensions that restyle body would otherwise win.
    <main
      style={numberVars}
      className="group/page font-display relative flex min-h-dvh flex-1 flex-col items-center justify-center overflow-hidden bg-white"
    >
      <h1 className="sr-only">Dime waitlist</h1>
      <SiteNav visible={!landing} onLogoClick={flow.reset} />
      <Coin
        digits={flow.value.length}
        rewarded={resolved || (flow.complete && !flow.error)}
        packed={stage === "sent"}
        turn={dials.bud}
      />

      {/* Hero: the digit field, a swap animation between states, or the details sentence. */}
      <div className="intro-fade relative grid place-items-center">
        {stage === "switching" ? (
          <HeroSwap
            from={fieldGlyphs(FORMATS[OTHER[mode]], flow.previousValue)}
            to={fieldGlyphs(format, "")}
            timing={dials.change}
            onDone={flow.switched}
          />
        ) : entering ? (
          <form
            id="waitlist"
            className={flow.restarted ? "animate-enter [--enter-delay:500ms]" : undefined}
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
              errorCount={flow.errorCount + shakes}
              errorId={codeError ? "code-error" : undefined}
              describedBy="ask-copy"
            />
          </form>
        ) : (
          // The result lands in place of the digits, then flies into the details sentence. Both clear the page for the case.
          <div inert={stage === "sent"} className={`relative transition ease-out ${stage === "sent" ? "leave" : ""}`}>
            <ResultNumber
              from={fieldGlyphs(format, flow.value)}
              to={RESULT[mode](flow.position!)}
              timing={dials.change}
              docked={onDetails}
              slot={positionSlot}
              onDone={flow.revealed}
            />
            {onDetails && (
              // Fades without moving, so the number knows where to land.
              <div style={{ animation: "hero-blur-in 500ms var(--ease-out) 380ms both" }}>
                <SentenceForm
                  keys={flow.detailKeys}
                  values={flow.details}
                  onChange={flow.setDetail}
                  onSend={flow.sendDetails}
                  invalid={flow.invalidDetail}
                  locked={stage !== "details"}
                  position={{ ...POSITION[mode], value: RESULT[mode](flow.position!) }}
                  positionRef={positionSlot}
                />
              </div>
            )}
          </div>
        )}

        {/* Line under the hero: for errors. */}
        <div className="absolute top-full left-1/2 mt-[min(16px,1.5svh)] flex -translate-x-1/2 flex-col items-center gap-3 whitespace-nowrap">
          {/* Visible error text (the status region announces it). */}
          {codeError && (
            <p id="code-error" className="animate-enter text-body text-ink">
              {codeError}
            </p>
          )}
        </div>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      <div className="intro-fade [--enter-delay:120ms] absolute inset-x-0 bottom-[min(96px,13svh)] grid [@media(min-height:481px)_and_(max-height:600px)]:bottom-12 [@media(max-height:480px)]:bottom-6 justify-items-center px-6 text-center">
        {/* One block for both entry modes: the copy cross-fades, the button turns into Continue. */}
        <StepCopy
          id="ask-copy"
          copy={{ invite: COPY.invite, request: COPY.request }}
          active={mode}
          visible={!resolved}
          action={
            // One button throughout, so the container never blinks: it switches fields until the digits are in, then submits.
            <TextButton
              contained
              type={ready ? "submit" : "button"}
              form="waitlist"
              disabled={ready && stage !== "entering"}
              onClick={ready ? undefined : () => flow.switchMode(OTHER[mode])}
            >
              <LabelSwap
                active={ready ? 1 : 0}
                busy={stage === "checking" || resolved}
                labels={[mode === "invite" ? "Request invitation" : "I have an invitation number", "Continue"]}
              />
            </TextButton>
          }
        />
        {/* Details: only the button, as the sentence speaks for itself. It goes Send → spinner, then the sent message takes its place. */}
        <StepCopy
          id="details-copy"
          copy={{ sent: COPY.sent }}
          active={stage}
          visible={onDetails}
          final={stage === "sent"}
          action={
            <TextButton
              contained
              type="submit"
              form="details"
              disabled={stage !== "details"}
              aria-disabled={flow.invalidDetail !== null}
              className={`${flow.invalidDetail && stage === "details" ? "opacity-40" : ""}`}
            >
              <LabelSwap active={0} busy={stage === "sending" || stage === "sent"} labels={["Send"]} />
            </TextButton>
          }
        />
      </div>
    </main>
  );
}
