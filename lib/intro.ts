/**
 * Entry animation, tracked as `data-intro` on <html> so CSS can hide the page before
 * the first paint and React never has to re-render for it:
 *
 *   wait    page hidden, coin still loading
 *   play    coin filling the screen and flying to the header
 *   reveal  page animating in
 *   (none)  no intro, or finished
 */
/** false: plays on every load. true: once per browser tab, so a refresh goes straight to the form. */
const ONCE_PER_SESSION = false;
const KEY = "dime-intro";
const REVEAL_EVENT = "intro:reveal";

/** Longest the page may stay hidden while the coin loads; after that the intro is skipped. */
const MAX_WAIT_MS = 3000;
/** Covers the longest reveal animation in globals.css. */
const REVEAL_MS = 1500;

/**
 * Runs inline in <head>. Owns the deadline and the skip, so the page always appears
 * even if the rest of the JavaScript is slow or fails. Add ?intro to the URL to
 * always play it, however long the coin takes to load.
 */
export const INTRO_SCRIPT = `(function(){try{
var d=document.documentElement,force=new URLSearchParams(location.search).has("intro");
if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
if(${ONCE_PER_SESSION}&&!force&&sessionStorage.getItem("${KEY}"))return;
d.dataset.intro="wait";
var events=["${REVEAL_EVENT}","keydown","pointerdown"];
function reveal(){
events.forEach(function(e){document.removeEventListener(e,reveal,true)});
d.dataset.intro="reveal";
setTimeout(function(){delete d.dataset.intro},${REVEAL_MS})}
events.forEach(function(e){document.addEventListener(e,reveal,true)});
setTimeout(function(){if(d.dataset.intro==="wait")reveal()},force?10000:${MAX_WAIT_MS})
}catch(e){}})()`;

/** Call when the coin is ready to draw. Returns whether the intro should play. */
export function startIntro(maxMs: number) {
  const { dataset } = document.documentElement;
  if (dataset.intro !== "wait") return false;
  dataset.intro = "play";
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {}
  // Safety net in case drawing stalls partway.
  setTimeout(revealPage, maxMs);
  return true;
}

export const introPlaying = () =>
  document.documentElement.dataset.intro === "play";

export function revealPage() {
  if (introPlaying()) document.dispatchEvent(new Event(REVEAL_EVENT));
}
