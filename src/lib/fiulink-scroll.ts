/** Landing page section anchors (must match element ids in FIUlinkLandingPage). */
export const FIULINK_SECTIONS = {
  overview: "top",
  platform: "platform",
  compliance: "compliance",
  faq: "faqs",
} as const;

export type FiulinkSectionKey = keyof typeof FIULINK_SECTIONS;

export function scrollToFiulinkSection(
  sectionId: string,
  behavior: ScrollBehavior = "smooth",
): boolean {
  const section = document.getElementById(sectionId);
  if (!section) {
    return false;
  }
  section.scrollIntoView({ behavior, block: "start" });
  return true;
}

export function fiulinkSectionHref(sectionId: string): string {
  return `/#${sectionId}`;
}
