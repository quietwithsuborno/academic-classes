// P-17 যোগাযোগের form যাচাই: client-এ সাথে সাথে, server action-এ আবার (একই নিয়ম)।

import type { ContactTopic } from "./types";
import { isValidMobile, normalizeMobile } from "./profile-validation";

export const CONTACT_TOPICS: ContactTopic[] = ["course", "payment", "login", "refund", "other"];

export type ContactField = "name" | "mobile" | "topic" | "message";
export type ContactInput = { name: string; mobile: string; topic: string; message: string };
export type ContactErrors = Partial<Record<ContactField, true>>;

export function isContactTopic(value: unknown): value is ContactTopic {
  return typeof value === "string" && (CONTACT_TOPICS as string[]).includes(value);
}

/** ভুল ঘরগুলো (ফাঁকা object = সব ঠিক) */
export function validateContact(input: ContactInput): ContactErrors {
  const errors: ContactErrors = {};
  if (!input.name.trim()) errors.name = true;
  if (!isValidMobile(input.mobile)) errors.mobile = true;
  if (!isContactTopic(input.topic)) errors.topic = true;
  if (!input.message.trim()) errors.message = true;
  return errors;
}

export { normalizeMobile };
