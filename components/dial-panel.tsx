"use client";

import { DialRoot } from "dialkit";
import "dialkit/styles.css";

/** Panel for tuning the animations while the page runs. Development only. */
export function DialPanel() {
  return <DialRoot position="top-left" theme="light" />;
}
