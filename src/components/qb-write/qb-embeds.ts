import { qbFigureDecode, qbFigureEncode, type QbFigure } from "@/lib/qb-figure";
import { qbMathDecode, qbMathEncode, qbMathToMathML, type QbMathRow } from "@/lib/qb-math";

// Q-03 ঘরের ভেতরে বসানো সমীকরণ আর ছবি (Q3-4, Q3-5): browser-এ DOM বানানো আর server-ফেরত খালি span ভরা।
// Editor (`qb-rich-field.tsx`) আর শিক্ষার্থীর preview (`qb-rich-view.tsx`, Q3-6) দুই জায়গাতেই একই পথ, তাই আলাদা file।
// শুধু browser থেকে ডাকা হয় (effect / event handler); "use client" লাগে না, কারণ এখান থেকে কোনো component যায় না।

/** ঘরের ভেতরে সমীকরণের span: গঠন থেকে MathML, চাপা যায় কিন্তু ভেতরে লেখা যায় না */
export function equationNode(row: QbMathRow) {
  const span = document.createElement("span");
  span.dataset.eq = qbMathEncode(row);
  span.contentEditable = "false";
  span.className = "qb-eq";
  span.innerHTML = qbMathToMathML(row);
  return span;
}

/**
 * ঘরের ভেতরে ছবি: ছবি আসা পর্যন্ত (বা না এলে) "ছবি না এলে শিক্ষার্থী যা দেখবে" লেখা, এলে শুধু ছবি
 * (`data-state` loading → ok / broken, CSS `globals.css`-এর `.qb-fig`)। `fallback`: লেখা খালি থাকলে যা দেখায়।
 */
export function figureNode(figure: QbFigure, fallback: string) {
  const span = document.createElement("span");
  span.dataset.fig = qbFigureEncode(figure);
  span.dataset.state = "loading";
  span.contentEditable = "false";
  span.className = "qb-fig";
  span.setAttribute("role", "img");
  span.setAttribute("aria-label", figure.alt || fallback);
  // DOM-এ বানানো (JSX না), browser-এর নিজের ছবি; screen reader পড়ে বাইরের span-এর aria-label
  const image = document.createElement("img");
  image.alt = "";
  image.decoding = "async";
  image.addEventListener("load", () => (span.dataset.state = "ok"));
  image.addEventListener("error", () => (span.dataset.state = "broken"));
  image.src = figure.src;
  const text = document.createElement("span");
  text.className = "qb-fig-alt";
  text.textContent = figure.alt || fallback;
  span.append(image, text);
  return span;
}

/**
 * Editor-এর ভেতরে বসানো সমীকরণ/ছবি keyboard-এ পৌঁছানো যায় (Tab), Enter/Space-এ খোলে (`qb-rich-field.tsx`)।
 * শিক্ষার্থীর preview-তে (`qb-rich-view.tsx`) ডাকা হয় না, তাই সেখানে Tab-এ থামে না।
 */
export function markEmbeds(element: HTMLElement) {
  element.querySelectorAll<HTMLElement>("span[data-eq], span[data-fig]").forEach((span) => {
    span.tabIndex = 0;
  });
}

/** server থেকে আসা খালি `data-eq` / `data-fig` span ভরা (ভুল গঠন হলে বাদ) */
export function fillEmbeds(element: HTMLElement, fallback: string) {
  element.querySelectorAll<HTMLElement>("span[data-eq]").forEach((span) => {
    if (span.querySelector("math")) return;
    const row = qbMathDecode(span.dataset.eq ?? "");
    if (row) span.replaceWith(equationNode(row));
    else span.remove();
  });
  element.querySelectorAll<HTMLElement>("span[data-fig]").forEach((span) => {
    if (span.querySelector("img")) return;
    const figure = qbFigureDecode(span.dataset.fig ?? "");
    if (figure) span.replaceWith(figureNode(figure, fallback));
    else span.remove();
  });
}
