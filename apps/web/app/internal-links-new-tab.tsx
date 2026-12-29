"use client";

import { useEffect } from "react";

function enforceNewTab(anchor: HTMLAnchorElement) {
  if (anchor.hasAttribute("download")) return;

  const href = anchor.getAttribute("href")?.trim();
  if (!href || href.startsWith("#")) return;

  let destination: URL;
  try {
    destination = new URL(href, window.location.href);
  } catch {
    return;
  }

  // Only rewrite navigation inside this localhost/site origin.
  if (
    destination.origin !== window.location.origin ||
    (destination.protocol !== "http:" && destination.protocol !== "https:")
  ) {
    return;
  }

  // Keep same-page fragment navigation in the current tab.
  if (
    destination.pathname === window.location.pathname &&
    destination.search === window.location.search &&
    destination.hash
  ) {
    return;
  }

  anchor.target = "_blank";

  const rel = new Set(anchor.rel.split(/\s+/).filter(Boolean));
  rel.add("noopener");
  rel.add("noreferrer");
  anchor.rel = [...rel].join(" ");
}

function applyToNode(node: Node) {
  if (!(node instanceof Element)) return;

  if (node instanceof HTMLAnchorElement) {
    enforceNewTab(node);
  }

  node.querySelectorAll<HTMLAnchorElement>("a[href]").forEach(enforceNewTab);
}

/**
 * Enforces new-tab navigation for every same-origin page link, including
 * Next.js links rendered later during client-side navigation.
 */
export default function InternalLinksNewTab() {
  useEffect(() => {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.get("__agarz_auth_context") === "1") {
      try {
        window.sessionStorage.setItem("agarz-auth-explicit-choice", "1");
      } catch {
        // The page can still be used without session storage.
      }
      currentUrl.searchParams.delete("__agarz_auth_context");
      window.history.replaceState(
        window.history.state,
        "",
        currentUrl.pathname + currentUrl.search + currentUrl.hash,
      );
    }

    const preserveAuthChoice = (event: MouseEvent) => {
      try {
        if (
          window.sessionStorage.getItem("agarz-auth-explicit-choice") !== "1"
        ) {
          return;
        }
      } catch {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href")?.trim();
      if (!href || href.startsWith("#")) return;

      try {
        const destination = new URL(href, window.location.href);
        if (
          destination.origin !== window.location.origin ||
          (destination.protocol !== "http:" && destination.protocol !== "https:")
        ) {
          return;
        }

        // Keep same-page fragment navigation in the current tab.
        if (
          destination.pathname === window.location.pathname &&
          destination.search === window.location.search &&
          destination.hash
        ) {
          return;
        }

        destination.searchParams.set("__agarz_auth_context", "1");
        anchor.href = destination.toString();
      } catch {
        // Leave malformed or unsupported links unchanged.
      }
    };

    applyToNode(document.body);
    document.addEventListener("click", preserveAuthChoice, true);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          mutation.addedNodes.forEach(applyToNode);
        } else if (mutation.type === "attributes") {
          applyToNode(mutation.target);
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["href"],
    });

    return () => {
      observer.disconnect();
      document.removeEventListener("click", preserveAuthChoice, true);
    };
  }, []);

  return null;
}
